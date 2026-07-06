# Internal: Remaining Work

What this pass deliberately left out, per the implementation brief. Each
item has a `// TODO` (or equivalent doc note) at the relevant call site.

## Proof-of-control protocol

No signature challenge/response flow exists. Today, "control" is only
enforced at the Stellar transaction level (the controller must sign the
`register`/`update`/`transfer_controller`/`deactivate` transaction itself).
There's no way for a third party to ask "prove you control
`did:stellar:testnet:...`" out-of-band (e.g. for login flows). Deserves its
own design pass — likely a nonce-signing scheme keyed off the DID's
verification method.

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
