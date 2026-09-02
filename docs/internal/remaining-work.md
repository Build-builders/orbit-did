# Internal: Remaining Work

What this pass deliberately left out, per the implementation brief. Each
item has a `// TODO` (or equivalent doc note) at the relevant call site.

## Proof-of-control protocol

Implemented: `createAuthenticationChallenge` / `verifyAuthenticationResponse`
in `packages/resolver/src/proof-of-control.ts`, exposed over HTTP as
`POST /1.0/auth/challenge` and `POST /1.0/auth/verify` — see
`docs/method/did-stellar-method.md` §5. A nonce-signing challenge/response
keyed off the DID's `blockchainAccountId`, as originally scoped here.

Still open:
- **No nonce-replay tracking.** Both the SDK and the HTTP API are
  stateless — a signed challenge is valid (and replayable) until
  `expiresAt`. A relying party that needs single-use guarantees must track
  consumed `(did, nonce)` pairs itself.
- **Raw-message signing only.** The signed payload is an arbitrary
  domain-tagged byte string (`encodeChallenge`), not a Stellar
  transaction. Wallets that only support signing real transactions (no
  "sign this message" flow) can't participate — a SEP-10-style
  transaction-shaped challenge would be the fallback for those, and isn't
  implemented.
- **G-address controllers only, in practice.** Verification calls
  `Keypair.fromPublicKey(controller).verify(...)`, which only makes sense
  for an Ed25519 account controller. A `C...`-controlled DID (a contract
  as controller) has no single keypair to check a signature against, and
  isn't handled by this flow.

## Production hardening

None of the following exist yet, anywhere in `packages/api` or
`packages/resolver`:
- Caching layer for RPC reads (every resolution simulates a fresh
  transaction).
- Rate limiting on the HTTP API.
- Request retries/backoff for transient RPC failures (`getDidRecord`,
  `buildPreparedTransaction`, and `submitTransaction` all fail fast on the
  first RPC error).
- Connection pooling — a new `SorobanRpc.Server` is constructed per call.

## DIF Universal Resolver conformance

`getResolver()` matches the `did-resolver` package's `DIDResolver` type and
is covered by unit tests (`packages/resolver/src/resolver.test.ts`), but
has not been run against the official DIF conformance test harness.

## Mainnet deployment

`public` network has no default RPC URL or registry contract ID (see
`docs/reference/configuration.md`) — callers must supply both explicitly,
and there is no confirmed mainnet contract deployment. No Railway/Docker
config, secrets management, or env-specific setup exists for
`orbit.acta.build` beyond the single `PORT` variable.

## Error code coverage

Only 9 of the originally-specified 35 `DidErrorCode` values are
implemented (see `docs/reference/error-codes.md`) — the ones reachable
from the current 5-variant contract error enum plus SDK-level validation.
No fuzzing of malformed inputs has been done beyond the identifier/address/
XDR checks already in place.

## Creation-path / empty-field edge cases

`docs/internal/creation-paths.md` and `docs/internal/empty-fields.md`
describe the current (uniform) behavior, but don't yet enumerate or
special-case every combination of "how a DID was created" vs. "which
fields end up populated" — there's currently only one shape for an active
DID and one for a deactivated one, which covers today's schema but may not
once verification methods/services are added on-chain.

## Verification method richness

`verificationMethod` uses `blockchainAccountId` uniformly, even for
`G...`-controlled DIDs where a real `Ed25519VerificationKey2020` (with
`publicKeyMultibase` derived from the raw key) would be more useful to
verifiers. Deliberately not implemented this pass to avoid adding a
hand-rolled base58/multibase encoder — see `docs/internal/empty-fields.md`.
