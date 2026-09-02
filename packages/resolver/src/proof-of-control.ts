import { Keypair } from "@stellar/stellar-sdk";
import type { ResolveDidStellarOptions } from "./types.js";
import { resolveDidStellar } from "./resolve.js";
import { DidErrorCode, DidStellarError } from "./errors.js";

/**
 * Domain-separation tag prefixed to every signed payload. Stellar's
 * `Keypair.sign`/`verify` are raw Ed25519 over arbitrary bytes — this tag
 * exists so a signed auth challenge can never be confused with anything
 * else a controller might sign (a Stellar transaction hash has a fixed
 * length and no such tag, so there's no collision risk there either).
 */
const CHALLENGE_DOMAIN_TAG = "did:stellar auth-challenge v1";

const DEFAULT_TTL_SECONDS = 300;
const DEFAULT_CLOCK_SKEW_SECONDS = 30;

/**
 * A nonce-signing proof-of-control challenge, per
 * docs/method/did-stellar-method.md §5. Self-contained (no server-side
 * state) — `issuedAt`/`expiresAt` are carried in the challenge itself and
 * re-checked at verification time.
 */
export interface AuthenticationChallenge {
  did: string;
  /** Random, base64url-encoded, unique per challenge. */
  nonce: string;
  /** Unix seconds. */
  issuedAt: number;
  /** Unix seconds. */
  expiresAt: number;
  /**
   * Optional relying-party identifier (e.g. a hostname) bound into the
   * signed payload, so a challenge issued for one verifier can't be replayed
   * against a different one.
   */
  domain?: string;
}

export interface CreateAuthenticationChallengeOptions {
  /** How long the challenge is valid for, in seconds. Defaults to 300 (5 minutes). */
  ttlSeconds?: number;
  domain?: string;
}

/**
 * Creates a fresh authentication challenge for a did:stellar identifier.
 * Does not touch the network — the DID doesn't need to exist yet to issue a
 * challenge for it (that's checked at `verifyAuthenticationResponse` time).
 *
 * The relying party sends the returned challenge to whoever claims to
 * control `did`; that party signs it (`signAuthenticationChallenge`, or
 * their own wallet's raw-message-signing flow) and returns the signature.
 */
export function createAuthenticationChallenge(
  did: string,
  options: CreateAuthenticationChallengeOptions = {}
): AuthenticationChallenge {
  const ttlSeconds = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
    throw new DidStellarError(DidErrorCode.INVALID_DID, "ttlSeconds must be a positive number");
  }

  const issuedAt = Math.floor(Date.now() / 1000);
  const challenge: AuthenticationChallenge = {
    did,
    nonce: randomNonce(),
    issuedAt,
    expiresAt: issuedAt + Math.floor(ttlSeconds),
  };
  if (options.domain) {
    challenge.domain = options.domain;
  }
  return challenge;
}

function randomNonce(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString("base64url");
}

/**
 * Canonical byte encoding of a challenge — this, not its JSON form, is what
 * gets signed. Field order and presence are fixed so the signer and
 * verifier always hash the same bytes for the same logical challenge.
 */
export function encodeChallenge(challenge: AuthenticationChallenge): Buffer {
  const lines = [
    CHALLENGE_DOMAIN_TAG,
    `did: ${challenge.did}`,
    `nonce: ${challenge.nonce}`,
    `issuedAt: ${challenge.issuedAt}`,
    `expiresAt: ${challenge.expiresAt}`,
    `domain: ${challenge.domain ?? ""}`,
  ];
  return Buffer.from(lines.join("\n"), "utf-8");
}

/**
 * Signs a challenge with a Stellar secret key (`S...`). This is a reference
 * implementation for tests and example clients — a real wallet should sign
 * through its own key-custody flow rather than handing a secret key to this
 * SDK, consistent with the rest of the package never holding keys.
 */
export function signAuthenticationChallenge(challenge: AuthenticationChallenge, secret: string): string {
  const keypair = Keypair.fromSecret(secret);
  return keypair.sign(encodeChallenge(challenge)).toString("base64");
}

export interface VerifyAuthenticationResponseOptions extends ResolveDidStellarOptions {
  /** How far into the future `challenge.issuedAt` may be and still be accepted. Defaults to 30. */
  maxClockSkewSeconds?: number;
}

export interface AuthenticationVerificationResult {
  verified: true;
  did: string;
  /** The Stellar address (G...) whose signature was verified — the DID's current on-chain controller. */
  controller: string;
}

/**
 * Verifies a signed challenge against `challenge.did`'s current on-chain
 * controller. Throws `DidStellarError` for every failure mode (expired
 * challenge, unknown/deactivated DID, bad signature) — this never silently
 * returns a falsy "not verified" result, so callers can't accidentally
 * ignore a failure.
 *
 * Statelessness caveat: nothing here tracks which nonces have already been
 * consumed, so a signature stays replayable until `expiresAt`. Callers that
 * need single-use guarantees (e.g. login flows) must record consumed
 * `(did, nonce)` pairs themselves — see docs/method/did-stellar-method.md §5.
 */
export async function verifyAuthenticationResponse(
  challenge: AuthenticationChallenge,
  signatureBase64: string,
  options: VerifyAuthenticationResponseOptions = {}
): Promise<AuthenticationVerificationResult> {
  const now = Math.floor(Date.now() / 1000);
  const skew = options.maxClockSkewSeconds ?? DEFAULT_CLOCK_SKEW_SECONDS;

  if (challenge.issuedAt > now + skew) {
    throw new DidStellarError(DidErrorCode.CHALLENGE_EXPIRED, "Challenge issuedAt is too far in the future");
  }
  if (challenge.expiresAt <= now) {
    throw new DidStellarError(DidErrorCode.CHALLENGE_EXPIRED, "Challenge has expired");
  }

  const { didDocument, didDocumentMetadata, didResolutionMetadata } = await resolveDidStellar(challenge.did, options);

  if (didResolutionMetadata.error) {
    throw new DidStellarError(
      isDidErrorCode(didResolutionMetadata.error) ? didResolutionMetadata.error : DidErrorCode.INTERNAL_ERROR,
      `Cannot verify authentication for ${challenge.did}: ${String(didResolutionMetadata.error)}`
    );
  }
  if (didDocumentMetadata.deactivated) {
    throw new DidStellarError(DidErrorCode.ALREADY_DEACTIVATED, `${challenge.did} is deactivated`);
  }

  const controller = extractControllerAddress(didDocument, challenge.did);

  let verified = false;
  try {
    verified = Keypair.fromPublicKey(controller).verify(encodeChallenge(challenge), Buffer.from(signatureBase64, "base64"));
  } catch {
    // Malformed signature/base64 — falls through to the INVALID_SIGNATURE throw below.
  }

  if (!verified) {
    throw new DidStellarError(DidErrorCode.INVALID_SIGNATURE, `Signature does not match ${challenge.did}'s controller`);
  }

  return { verified: true, did: challenge.did, controller };
}

function isDidErrorCode(value: unknown): value is DidErrorCode {
  return typeof value === "string" && Object.values(DidErrorCode).includes(value as DidErrorCode);
}

function extractControllerAddress(didDocument: Record<string, unknown> | null, did: string): string {
  const verificationMethod = (
    didDocument as { verificationMethod?: Array<{ blockchainAccountId?: unknown }> } | null
  )?.verificationMethod?.[0];
  const blockchainAccountId = verificationMethod?.blockchainAccountId;

  if (typeof blockchainAccountId !== "string") {
    throw new DidStellarError(DidErrorCode.INTERNAL_ERROR, `${did} has no verification method to check against`);
  }

  // blockchainAccountId is "stellar:<network>:<address>" — see did-document.ts.
  const address = blockchainAccountId.split(":").at(-1);
  if (!address) {
    throw new DidStellarError(DidErrorCode.INTERNAL_ERROR, `Malformed blockchainAccountId: ${blockchainAccountId}`);
  }
  return address;
}
