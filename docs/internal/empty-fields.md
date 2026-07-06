# Internal: Empty Fields

`assertionMethod`, `keyAgreement`, and `service` can look "empty" in a
resolved DID Document. Two different reasons, worth telling apart:

## `keyAgreement` and `service` are *always* absent (v0.1)

`DidRecord` (see `contracts/did-stellar-registry/src/types.rs`) only stores
`controller`, `version`, `created_at`, `updated_at`, `deactivated`. There is
no on-chain field for encryption keys or service endpoints, so
`buildDidDocument()` never emits `keyAgreement` or `service` — not because
of a per-DID choice, but because the schema doesn't have anywhere to put
that data yet. This is a schema limitation, not a resolution edge case, and
it affects every `did:stellar` DID equally until a future contract version
adds those fields.

## `verificationMethod`, `authentication`, `assertionMethod` are always present for an active DID

Since v0.1 derives the single verification method purely from
`record.controller` (via `blockchainAccountId`, not stored key material —
see the method spec §4), every *active* (non-deactivated) `DidRecord`
produces the same `verificationMethod` / `authentication` /
`assertionMethod` shape, regardless of which of the three creation paths
(see `creation-paths.md`) produced it. They're only absent for a
**deactivated** DID, where the tombstone rule returns an empty document by
design (not a gap).

## Not yet special-cased

A richer verification method (e.g. an actual `Ed25519VerificationKey2020`
with `publicKeyMultibase` derived from a `G...` address's raw key, for DIDs
controlled by an account rather than a contract) would let verifiers do
real signature verification against the DID instead of just identifying
the controlling address. That's a reasonable v0.2 improvement but adds a
multibase/base58 encoding dependency this pass deliberately avoided — see
`docs/internal/remaining-work.md`.
