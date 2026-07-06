import type { DIDDocument, DIDResolutionResult, DIDResolver, ParsedDID, Resolvable } from "did-resolver";
import { resolveDidStellar } from "./resolve.js";
import { DidErrorCode, DidStellarError } from "./errors.js";

/**
 * DIF-compatible resolver driver for use with the `did-resolver` package's
 * Resolver class: `new Resolver({ ...getResolver() })`.
 *
 * did-resolver drivers must never throw — resolution failures are reported
 * via `didResolutionMetadata.error`. `resolveDidStellar` throws
 * `DidStellarError` for everything except not-found, so this driver catches
 * it here and converts it to the expected passthrough shape.
 */
export function getResolver(): Record<string, DIDResolver> {
  const stellar: DIDResolver = async (
    did: string,
    _parsed: ParsedDID,
    _r: Resolvable
  ): Promise<DIDResolutionResult> => {
    try {
      const { didDocument, didDocumentMetadata, didResolutionMetadata } = await resolveDidStellar(did);

      return {
        didDocument: didDocument as DIDDocument | null,
        didDocumentMetadata,
        didResolutionMetadata,
      };
    } catch (err) {
      const code = err instanceof DidStellarError ? err.code : DidErrorCode.INTERNAL_ERROR;
      return {
        didDocument: null,
        didDocumentMetadata: {},
        didResolutionMetadata: {
          error: code,
          message: (err as Error).message,
        },
      };
    }
  };

  return { stellar };
}
