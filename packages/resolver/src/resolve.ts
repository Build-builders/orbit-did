import type { DidStellarResolutionResult, ResolveDidStellarOptions } from "./types.js";
import { parseDidStellar } from "./identifier.js";
import { getDidRecord } from "./contract-client.js";
import { buildDidDocument, buildDidDocumentMetadata } from "./did-document.js";

/**
 * Resolves a did:stellar identifier by reading the registry contract
 * directly from Stellar RPC. No dependency on any hosted ACTA service.
 *
 * See docs/reference/sdk-reference.md for full behavior and error modes.
 *
 * Throws `DidStellarError` for a malformed identifier (fails fast, before
 * any RPC call) and for any RPC/contract failure other than not-found. A
 * not-found DID is reported via `didResolutionMetadata.error = 'notFound'`
 * rather than thrown, matching DIF resolver conventions. The `getResolver()`
 * driver in resolver.ts is responsible for catching thrown errors and
 * converting them to `didResolutionMetadata.error` passthrough, since DIF
 * resolvers must never throw.
 */
export async function resolveDidStellar(
  did: string,
  options: ResolveDidStellarOptions = {}
): Promise<DidStellarResolutionResult> {
  const { network, fragment } = parseDidStellar(did);

  const { record } = await getDidRecord(fragment, network, {
    rpcUrl: options.rpcUrl,
    registryContractId: options.registryContractId,
  });

  if (!record) {
    return {
      didDocument: null,
      didDocumentMetadata: {},
      didResolutionMetadata: { error: "notFound" },
    };
  }

  const { didDocument, didDocumentMetadata } = buildDidDocument(did, network, record);

  return {
    didDocument,
    didDocumentMetadata,
    didResolutionMetadata: { contentType: "application/did+json" },
  };
}

/**
 * Lightweight variant of `resolveDidStellar` that skips DID Document
 * assembly (no verification methods) and returns only
 * `didDocumentMetadata`. Backs `GET /1.0/identifiers/:did/metadata` in the
 * HTTP API. Same error/not-found conventions as `resolveDidStellar`.
 */
export async function resolveDidStellarMetadata(
  did: string,
  options: ResolveDidStellarOptions = {}
): Promise<Pick<DidStellarResolutionResult, "didDocumentMetadata" | "didResolutionMetadata">> {
  const { network, fragment } = parseDidStellar(did);

  const { record } = await getDidRecord(fragment, network, {
    rpcUrl: options.rpcUrl,
    registryContractId: options.registryContractId,
  });

  if (!record) {
    return {
      didDocumentMetadata: {},
      didResolutionMetadata: { error: "notFound" },
    };
  }

  return {
    didDocumentMetadata: buildDidDocumentMetadata(record),
    didResolutionMetadata: { contentType: "application/json" },
  };
}
