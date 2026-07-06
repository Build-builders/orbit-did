import {
  Address,
  BASE_FEE,
  Contract,
  rpc as SorobanRpc,
  StrKey,
  Transaction,
  TransactionBuilder,
  nativeToScVal,
  type xdr,
} from "@stellar/stellar-sdk";
import type {
  DeactivateDidStellarOptions,
  PreparedTransaction,
  RegisterDidStellarOptions,
  StellarNetwork,
  SubmitTransactionOptions,
  SubmitTransactionResult,
  TransferControllerOptions,
  UpdateDidStellarOptions,
} from "./types.js";
import { DidErrorCode, DidStellarError, mapContractErrorMessage } from "./errors.js";
import { getNetworkPassphrase, resolveRegistryContractId, resolveRpcUrl } from "./network.js";
import { parseDidStellar } from "./identifier.js";
import { fragmentToScVal, getDidRecord } from "./contract-client.js";

/**
 * Builds, simulates and prepares an unsigned Soroban invocation transaction.
 *
 * All four lifecycle operations (register/update/transfer_controller/
 * deactivate) require the acting Stellar account (the new controller on
 * register, the current controller otherwise) to authorize the call. We set
 * that account as the transaction's source account, which lets Soroban's
 * "source account" implicit-auth rule satisfy `require_auth()` with just the
 * outer transaction signature — no separate signed auth entries needed. The
 * caller signs the returned XDR themselves; this SDK never holds keys.
 */
async function buildPreparedTransaction(params: {
  network: StellarNetwork;
  rpcUrl?: string;
  fee?: string;
  sourceAccountId: string;
  operation: xdr.Operation;
}): Promise<PreparedTransaction> {
  const server = new SorobanRpc.Server(resolveRpcUrl(params.network, params.rpcUrl));

  let account;
  try {
    account = await server.getAccount(params.sourceAccountId);
  } catch (err) {
    throw new DidStellarError(
      DidErrorCode.INTERNAL_ERROR,
      `Failed to load Stellar account ${params.sourceAccountId}: ${(err as Error).message}`,
      err
    );
  }

  const tx = new TransactionBuilder(account, {
    fee: params.fee ?? BASE_FEE,
    networkPassphrase: getNetworkPassphrase(params.network),
  })
    .addOperation(params.operation)
    .setTimeout(30)
    .build();

  let prepared;
  try {
    prepared = await server.prepareTransaction(tx);
  } catch (err) {
    const message = (err as Error).message ?? String(err);
    const code = mapContractErrorMessage(message);
    throw new DidStellarError(code ?? DidErrorCode.INTERNAL_ERROR, `Failed to prepare transaction: ${message}`, err);
  }

  return { xdr: prepared.toXDR(), network: params.network };
}

/** Validates a Stellar account (G...) or contract (C...) address, failing fast rather than deep inside RPC/XDR encoding. */
function assertValidStellarAddress(address: string, label: string): void {
  if (!StrKey.isValidEd25519PublicKey(address) && !StrKey.isValidContract(address)) {
    throw new DidStellarError(DidErrorCode.INVALID_DID, `Invalid ${label} address: ${address}`);
  }
}

/** Prepares an unsigned `register(controller, fragment)` transaction. Signer: `controller`. */
export async function prepareRegisterTransaction(
  options: RegisterDidStellarOptions
): Promise<PreparedTransaction> {
  assertValidStellarAddress(options.controller, "controller");
  const contract = new Contract(resolveRegistryContractId(options.network, options.registryContractId));
  const operation = contract.call(
    "register",
    new Address(options.controller).toScVal(),
    fragmentToScVal(options.fragment)
  );

  return buildPreparedTransaction({
    network: options.network,
    rpcUrl: options.rpcUrl,
    fee: options.fee,
    sourceAccountId: options.controller,
    operation,
  });
}

/** Prepares an unsigned `update(fragment, record)` transaction. Signer: the DID's current controller. */
export async function prepareUpdateTransaction(options: UpdateDidStellarOptions): Promise<PreparedTransaction> {
  assertValidStellarAddress(options.record.controller, "record.controller");
  const { network, fragment } = parseDidStellar(options.did);
  const currentController = await loadCurrentController(options.did, network, options.rpcUrl, options.registryContractId);

  const contract = new Contract(resolveRegistryContractId(network, options.registryContractId));
  const operation = contract.call(
    "update",
    fragmentToScVal(fragment),
    nativeToScVal({
      controller: new Address(options.record.controller).toScVal(),
      version: nativeToScVal(options.record.version, { type: "u32" }),
      created_at: nativeToScVal(options.record.createdAt, { type: "u64" }),
      updated_at: nativeToScVal(options.record.updatedAt, { type: "u64" }),
      deactivated: options.record.deactivated,
    })
  );

  return buildPreparedTransaction({
    network,
    rpcUrl: options.rpcUrl,
    fee: options.fee,
    sourceAccountId: currentController,
    operation,
  });
}

/** Prepares an unsigned `transfer_controller(fragment, new_controller)` transaction. Signer: the DID's current controller. */
export async function prepareTransferControllerTransaction(
  options: TransferControllerOptions
): Promise<PreparedTransaction> {
  assertValidStellarAddress(options.newController, "newController");
  const { network, fragment } = parseDidStellar(options.did);
  const currentController = await loadCurrentController(options.did, network, options.rpcUrl, options.registryContractId);

  const contract = new Contract(resolveRegistryContractId(network, options.registryContractId));
  const operation = contract.call(
    "transfer_controller",
    fragmentToScVal(fragment),
    new Address(options.newController).toScVal()
  );

  return buildPreparedTransaction({
    network,
    rpcUrl: options.rpcUrl,
    fee: options.fee,
    sourceAccountId: currentController,
    operation,
  });
}

/** Prepares an unsigned `deactivate(fragment)` transaction. Signer: the DID's current controller. */
export async function prepareDeactivateTransaction(
  options: DeactivateDidStellarOptions
): Promise<PreparedTransaction> {
  const { network, fragment } = parseDidStellar(options.did);
  const currentController = await loadCurrentController(options.did, network, options.rpcUrl, options.registryContractId);

  const contract = new Contract(resolveRegistryContractId(network, options.registryContractId));
  const operation = contract.call("deactivate", fragmentToScVal(fragment));

  return buildPreparedTransaction({
    network,
    rpcUrl: options.rpcUrl,
    fee: options.fee,
    sourceAccountId: currentController,
    operation,
  });
}

async function loadCurrentController(
  did: string,
  network: StellarNetwork,
  rpcUrl?: string,
  registryContractId?: string
): Promise<string> {
  const { fragment } = parseDidStellar(did);
  const { record } = await getDidRecord(fragment, network, { rpcUrl, registryContractId });
  if (!record) {
    throw new DidStellarError(DidErrorCode.NOT_FOUND, `No DID record found for ${did}`);
  }
  return record.controller;
}

/** Submits a signed transaction (base64 XDR) to the network and returns the send result. */
export async function submitTransaction(options: SubmitTransactionOptions): Promise<SubmitTransactionResult> {
  const server = new SorobanRpc.Server(resolveRpcUrl(options.network, options.rpcUrl));

  let tx;
  try {
    tx = TransactionBuilder.fromXDR(options.signedXdr, getNetworkPassphrase(options.network));
  } catch (err) {
    throw new DidStellarError(DidErrorCode.INVALID_DID, `Malformed transaction XDR: ${(err as Error).message}`, err);
  }

  let result;
  try {
    result = await server.sendTransaction(tx as Transaction);
  } catch (err) {
    throw new DidStellarError(
      DidErrorCode.INTERNAL_ERROR,
      `Failed to submit transaction: ${(err as Error).message}`,
      err
    );
  }

  if (result.status === "ERROR") {
    throw new DidStellarError(DidErrorCode.INTERNAL_ERROR, `Transaction rejected by network: ${result.hash}`);
  }

  return { status: result.status, hash: result.hash, latestLedger: result.latestLedger };
}
