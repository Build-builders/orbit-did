export type StellarNetwork = "public" | "testnet" | "futurenet";

/**
 * Decoded on-chain record for a did:stellar identifier. Mirrors `DidRecord`
 * in contracts/did-stellar-registry/src/types.rs. Verification methods /
 * services are not yet part of the on-chain schema (v0.1) — see
 * docs/internal/empty-fields.md.
 */
export interface DidRecord {
  controller: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  deactivated: boolean;
}

export interface DidStellarResolutionResult {
  didDocument: Record<string, unknown> | null;
  didDocumentMetadata: Record<string, unknown>;
  didResolutionMetadata: Record<string, unknown>;
}

export interface ResolveDidStellarOptions {
  rpcUrl?: string;
  registryContractId?: string;
}

/** Shared by every prepare-* transaction builder in transactions.ts. */
export interface PrepareTransactionOptions {
  rpcUrl?: string;
  registryContractId?: string;
  /** Base fee in stroops for the outer transaction, before Soroban resource fees. Defaults to BASE_FEE. */
  fee?: string;
}

export interface PreparedTransaction {
  /** Unsigned transaction envelope, base64 XDR, ready for a client to sign. */
  xdr: string;
  network: StellarNetwork;
}

export interface RegisterDidStellarOptions extends PrepareTransactionOptions {
  network: StellarNetwork;
  controller: string;
  fragment: string;
}

export interface UpdateDidStellarOptions extends PrepareTransactionOptions {
  did: string;
  record: Pick<DidRecord, "controller" | "version" | "createdAt" | "updatedAt" | "deactivated">;
}

export interface TransferControllerOptions extends PrepareTransactionOptions {
  did: string;
  newController: string;
}

export interface DeactivateDidStellarOptions extends PrepareTransactionOptions {
  did: string;
}

export interface SubmitTransactionOptions {
  signedXdr: string;
  network: StellarNetwork;
  rpcUrl?: string;
}

export interface SubmitTransactionResult {
  status: string;
  hash: string;
  latestLedger: number;
}
