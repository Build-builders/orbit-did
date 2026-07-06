import {
  Account,
  Contract,
  Keypair,
  rpc as SorobanRpc,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  BASE_FEE,
} from "@stellar/stellar-sdk";
import type { DidRecord, StellarNetwork } from "./types.js";
import { DidErrorCode, DidStellarError, mapContractErrorMessage } from "./errors.js";
import { getNetworkPassphrase, resolveRegistryContractId, resolveRpcUrl } from "./network.js";

/**
 * Soroban simulation is read-only and doesn't require a real, funded,
 * sequenced source account — only a syntactically valid one. A fresh random
 * keypair is the standard pattern for building simulation-only transactions.
 */
function buildSimulationSourceAccount(): Account {
  return new Account(Keypair.random().publicKey(), "0");
}

export interface GetDidRecordResult {
  record: DidRecord | null;
}

/** Encodes a did:stellar fragment as the `Bytes` argument the registry contract expects. */
export function fragmentToScVal(fragment: string) {
  return nativeToScVal(Buffer.from(fragment, "utf-8"), { type: "bytes" });
}

/**
 * Calls the registry contract's read-only `get(fragment)` function via
 * transaction simulation and decodes the result.
 *
 * Returns `{ record: null }` when the contract reports the fragment doesn't
 * exist (DidRegistryError::NotFound). Throws `DidStellarError` for any other
 * failure (network error, malformed response, other contract error).
 */
export async function getDidRecord(
  fragment: string,
  network: StellarNetwork,
  options: { rpcUrl?: string; registryContractId?: string } = {}
): Promise<GetDidRecordResult> {
  // TODO(remaining-work): no read caching, retry/backoff, or connection
  // pooling — every call opens a fresh Server and simulates from scratch.
  const server = new SorobanRpc.Server(resolveRpcUrl(network, options.rpcUrl));
  const contract = new Contract(resolveRegistryContractId(network, options.registryContractId));

  const tx = new TransactionBuilder(buildSimulationSourceAccount(), {
    fee: BASE_FEE,
    networkPassphrase: getNetworkPassphrase(network),
  })
    .addOperation(contract.call("get", fragmentToScVal(fragment)))
    .setTimeout(30)
    .build();

  let simulation;
  try {
    simulation = await server.simulateTransaction(tx);
  } catch (err) {
    throw new DidStellarError(
      DidErrorCode.INTERNAL_ERROR,
      `Failed to reach Stellar RPC at ${resolveRpcUrl(network, options.rpcUrl)}: ${(err as Error).message}`,
      err
    );
  }

  if (SorobanRpc.Api.isSimulationError(simulation)) {
    const code = mapContractErrorMessage(simulation.error);
    if (code === DidErrorCode.NOT_FOUND) {
      return { record: null };
    }
    throw new DidStellarError(
      code ?? DidErrorCode.INTERNAL_ERROR,
      `Simulation failed for did:stellar:${network}:${fragment}: ${simulation.error}`
    );
  }

  if (!simulation.result) {
    throw new DidStellarError(
      DidErrorCode.INTERNAL_ERROR,
      `Simulation for did:stellar:${network}:${fragment} returned no result`
    );
  }

  return { record: decodeDidRecord(simulation.result.retval) };
}

/**
 * Decodes the ScVal returned by the registry contract's `get`/`register`/etc.
 * into a `DidRecord`. Soroban encodes `#[contracttype] struct` fields as an
 * ScMap keyed by field name (in Rust source, not necessarily sorted), so
 * `scValToNative` gives us a plain object we can read by key directly.
 */
export function decodeDidRecord(retval: unknown): DidRecord {
  const native = scValToNative(retval as never) as Record<string, unknown>;

  if (
    typeof native?.controller !== "string" ||
    typeof native?.version !== "number" ||
    typeof native?.deactivated !== "boolean"
  ) {
    throw new DidStellarError(DidErrorCode.INTERNAL_ERROR, "Malformed DidRecord returned by contract simulation");
  }

  return {
    controller: native.controller,
    version: native.version,
    createdAt: Number(native.created_at as bigint | number),
    updatedAt: Number(native.updated_at as bigint | number),
    deactivated: native.deactivated,
  };
}
