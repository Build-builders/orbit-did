import type { DidRecord, StellarNetwork } from "./types.js";

const DID_CONTEXT = "https://www.w3.org/ns/did/v1";

/**
 * Maps a decoded on-chain `DidRecord` to a DID Document + didDocumentMetadata
 * pair, per the tombstone rule in docs/method/did-stellar-method.md: a
 * deactivated DID resolves to an (almost) empty document with
 * `didDocumentMetadata.deactivated: true`, rather than an error.
 *
 * v0.1's on-chain schema only stores `controller` — no verification method
 * key material, services, or key-agreement data (see
 * docs/internal/empty-fields.md) — so the single verification method is
 * derived from the controller's Stellar address via `blockchainAccountId`
 * rather than a public key. `keyAgreement` and `service` are always absent
 * in this version.
 */
export function buildDidDocument(
  did: string,
  network: StellarNetwork,
  record: DidRecord
): { didDocument: Record<string, unknown>; didDocumentMetadata: Record<string, unknown> } {
  const didDocumentMetadata = buildDidDocumentMetadata(record);

  if (record.deactivated) {
    return {
      didDocument: {
        "@context": DID_CONTEXT,
        id: did,
      },
      didDocumentMetadata,
    };
  }

  const verificationMethodId = `${did}#controller`;

  return {
    didDocument: {
      "@context": DID_CONTEXT,
      id: did,
      controller: did,
      // TODO(remaining-work): no proof-of-control challenge/response protocol
      // exists yet; this verification method only identifies the controller
      // address, it isn't tied to a verifiable signing flow. Could also be
      // upgraded to a real Ed25519VerificationKey2020 (see empty-fields.md).
      verificationMethod: [
        {
          id: verificationMethodId,
          type: "StellarControllerAddress2024",
          controller: did,
          blockchainAccountId: `stellar:${network}:${record.controller}`,
        },
      ],
      authentication: [verificationMethodId],
      assertionMethod: [verificationMethodId],
    },
    didDocumentMetadata,
  };
}

export function buildDidDocumentMetadata(record: DidRecord): Record<string, unknown> {
  const metadata: Record<string, unknown> = {
    versionId: String(record.version),
    created: toIso(record.createdAt),
    updated: toIso(record.updatedAt),
  };
  if (record.deactivated) {
    metadata.deactivated = true;
  }
  return metadata;
}

function toIso(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toISOString();
}
