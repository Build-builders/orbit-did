/**
 * Full enumeration lives in docs/reference/error-codes.md.
 *
 * The first four values are the standard DIF DID resolution error strings
 * (https://w3c-ccg.github.io/did-resolution/#bindings-https) and are what
 * ends up in `didResolutionMetadata.error`. The rest surface contract-side
 * failures from the did-stellar-registry Soroban contract (see
 * bedrock-contracts/contracts/did-stellar-registry/src/errors.rs) for the
 * lifecycle (write) operations exposed by the HTTP API.
 */
export enum DidErrorCode {
  INVALID_DID = "invalidDid",
  NOT_FOUND = "notFound",
  TOMBSTONED = "tombstoned",
  REPRESENTATION_NOT_SUPPORTED = "representationNotSupported",
  INTERNAL_ERROR = "internalError",

  // Mirror of DidRegistryError in the on-chain contract, surfaced through
  // simulation/transaction failures on the lifecycle endpoints.
  ALREADY_EXISTS = "alreadyExists",
  NOT_CONTROLLER = "notController",
  ALREADY_DEACTIVATED = "alreadyDeactivated",
  VERSION_CONFLICT = "versionConflict",

  // Proof-of-control (see proof-of-control.ts) — not contract errors, these
  // are raised entirely SDK-side while checking a signed auth challenge.
  CHALLENGE_EXPIRED = "challengeExpired",
  INVALID_SIGNATURE = "invalidSignature",
}

/**
 * Maps the numeric `DidRegistryError` codes from the on-chain contract
 * (contracts/did-stellar-registry/src/errors.rs) to `DidErrorCode`.
 */
const CONTRACT_ERROR_CODE_MAP: Record<number, DidErrorCode> = {
  1: DidErrorCode.ALREADY_EXISTS,
  2: DidErrorCode.NOT_FOUND,
  3: DidErrorCode.NOT_CONTROLLER,
  4: DidErrorCode.ALREADY_DEACTIVATED,
  5: DidErrorCode.VERSION_CONFLICT,
};

/**
 * The HTTP status code the API should respond with for each error code.
 */
const HTTP_STATUS_MAP: Record<DidErrorCode, number> = {
  [DidErrorCode.INVALID_DID]: 400,
  [DidErrorCode.NOT_FOUND]: 404,
  [DidErrorCode.TOMBSTONED]: 410,
  [DidErrorCode.REPRESENTATION_NOT_SUPPORTED]: 406,
  [DidErrorCode.INTERNAL_ERROR]: 500,
  [DidErrorCode.ALREADY_EXISTS]: 409,
  [DidErrorCode.NOT_CONTROLLER]: 403,
  [DidErrorCode.ALREADY_DEACTIVATED]: 410,
  [DidErrorCode.VERSION_CONFLICT]: 409,
  [DidErrorCode.CHALLENGE_EXPIRED]: 401,
  [DidErrorCode.INVALID_SIGNATURE]: 401,
};

export class DidStellarError extends Error {
  constructor(
    public readonly code: DidErrorCode,
    message: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = "DidStellarError";
  }

  get httpStatus(): number {
    return HTTP_STATUS_MAP[this.code] ?? 500;
  }
}

/**
 * Extracts a Soroban contract error number (e.g. `Error(Contract, #2)`) from
 * a simulation/transaction failure message and maps it to a `DidErrorCode`.
 * Returns `undefined` if the message doesn't carry a recognizable contract
 * error (e.g. a network failure or an RPC-level error).
 */
export function mapContractErrorMessage(message: string): DidErrorCode | undefined {
  const match = /Error\(Contract,\s*#(\d+)\)/.exec(message);
  if (!match) {
    return undefined;
  }
  return CONTRACT_ERROR_CODE_MAP[Number(match[1])];
}
