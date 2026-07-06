import { Networks } from "@stellar/stellar-sdk";
import type { StellarNetwork } from "./types.js";
import { DidErrorCode, DidStellarError } from "./errors.js";

interface NetworkDefaults {
  passphrase: string;
  /** Known-good public Soroban RPC endpoint. Undefined where no well-known default exists. */
  rpcUrl?: string;
  /** did-stellar-registry contract ID deployed on this network, if known. */
  registryContractId?: string;
}

/**
 * Per-network defaults. `public` intentionally has no default `rpcUrl` or
 * `registryContractId` — see docs/reference/configuration.md. Mainnet
 * deployment config is out of scope for this pass.
 */
const NETWORK_DEFAULTS: Record<StellarNetwork, NetworkDefaults> = {
  public: {
    passphrase: Networks.PUBLIC,
  },
  testnet: {
    passphrase: Networks.TESTNET,
    rpcUrl: "https://soroban-testnet.stellar.org",
    registryContractId: "CBUNQ3GX3ZQ4MF64H7JCYZMXLGOS47VPIQQS7NCR6V3KX6YP7O72L5QF",
  },
  futurenet: {
    passphrase: Networks.FUTURENET,
    rpcUrl: "https://rpc-futurenet.stellar.org",
  },
};

export function isStellarNetwork(value: string): value is StellarNetwork {
  return value === "public" || value === "testnet" || value === "futurenet";
}

export function getNetworkPassphrase(network: StellarNetwork): string {
  return NETWORK_DEFAULTS[network].passphrase;
}

export function resolveRpcUrl(network: StellarNetwork, override?: string): string {
  const rpcUrl = override ?? NETWORK_DEFAULTS[network].rpcUrl;
  if (!rpcUrl) {
    throw new DidStellarError(
      DidErrorCode.INTERNAL_ERROR,
      `No default RPC URL for network "${network}" — pass options.rpcUrl explicitly`
    );
  }
  return rpcUrl;
}

export function resolveRegistryContractId(network: StellarNetwork, override?: string): string {
  const contractId = override ?? NETWORK_DEFAULTS[network].registryContractId;
  if (!contractId) {
    throw new DidStellarError(
      DidErrorCode.INTERNAL_ERROR,
      `No default registry contract ID for network "${network}" — pass options.registryContractId explicitly`
    );
  }
  return contractId;
}
