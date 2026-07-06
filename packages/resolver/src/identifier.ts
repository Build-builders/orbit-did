import type { StellarNetwork } from "./types.js";
import { DidErrorCode, DidStellarError } from "./errors.js";
import { isStellarNetwork } from "./network.js";

/**
 * Fragment charset/length, per docs/method/did-stellar-method.md: lowercase
 * RFC 4648 base32 (a-z2-7), 16-64 characters. This is the on-chain lookup
 * key used as the `Bytes` argument to the registry contract.
 */
const FRAGMENT_PATTERN = /^[a-z2-7]{16,64}$/;

/**
 * Builds a did:stellar identifier string for the given network and
 * on-chain identifier fragment.
 *
 * See docs/method/did-stellar-method.md for identifier generation rules.
 */
export function buildDidStellar(network: StellarNetwork, fragment: string): string {
  assertValidNetwork(network);
  assertValidFragment(fragment);
  return `did:stellar:${network}:${fragment}`;
}

export function parseDidStellar(did: string): { network: StellarNetwork; fragment: string } {
  if (typeof did !== "string" || did.length === 0) {
    throw new DidStellarError(DidErrorCode.INVALID_DID, "did:stellar identifier must be a non-empty string");
  }

  const parts = did.split(":");
  if (parts.length !== 4 || parts[0] !== "did" || parts[1] !== "stellar") {
    throw new DidStellarError(DidErrorCode.INVALID_DID, `Invalid did:stellar identifier: ${did}`);
  }

  const [, , network, fragment] = parts;
  assertValidNetwork(network, did);
  assertValidFragment(fragment, did);

  return { network: network as StellarNetwork, fragment };
}

function assertValidNetwork(network: string, did?: string): asserts network is StellarNetwork {
  if (!isStellarNetwork(network)) {
    throw new DidStellarError(
      DidErrorCode.INVALID_DID,
      `Invalid did:stellar network "${network}"${did ? ` in ${did}` : ""} — must be one of public, testnet, futurenet`
    );
  }
}

function assertValidFragment(fragment: string, did?: string): void {
  if (!FRAGMENT_PATTERN.test(fragment)) {
    throw new DidStellarError(
      DidErrorCode.INVALID_DID,
      `Invalid did:stellar fragment "${fragment}"${did ? ` in ${did}` : ""} — must be 16-64 lowercase base32 characters (a-z2-7)`
    );
  }
}
