# Error Codes

`DidErrorCode` values thrown as `DidStellarError` by `@acta-team/orbit-did`,
surfaced by the HTTP API as `{ code, message }`, and (for the first four)
passed through `didResolutionMetadata.error` by the DIF resolver driver.

This pass implements the 11 codes actually reachable by the current
contract surface and resolution/lifecycle/proof-of-control flows. The
original spec called for 35 values; the rest are unassigned edge cases
(footprint/resource-limit errors, representation edge cases, etc.) not yet
distinguishable from the contract or RPC layer we have — see
`docs/internal/remaining-work.md`.

| `DidErrorCode` | HTTP status | Contract error # | Description |
|---|---|---|---|
| `invalidDid` | 400 | — | Malformed `did:stellar:...` identifier, or a malformed Stellar address/XDR passed to a lifecycle endpoint. Raised before any RPC call. |
| `notFound` | 404 | 2 (`NotFound`) | No `DidRecord` exists for this fragment. Resolution returns this via `didResolutionMetadata.error`, not a throw. |
| `tombstoned` | 410 | — | Reserved for lifecycle attempts against an already-deactivated DID where the contract's own `AlreadyDeactivated` (below) doesn't apply. Not currently thrown directly — see `alreadyDeactivated`. |
| `representationNotSupported` | 406 | — | `Accept` header on `GET /1.0/identifiers/:did` doesn't include a representation this resolver produces. |
| `internalError` | 500 | — | RPC unreachable, malformed contract response, transaction submission failure, or any contract error not in this table. |
| `alreadyExists` | 409 | 1 (`AlreadyExists`) | `register` called for a fragment that already has a `DidRecord`. |
| `notController` | 403 | 3 (`NotController`) | The transaction signer is not the DID's current controller. |
| `alreadyDeactivated` | 410 | 4 (`AlreadyDeactivated`) | `deactivate`/`update`/`transfer_controller` called on an already-tombstoned DID — also thrown by `verifyAuthenticationResponse` when the DID has been tombstoned. |
| `versionConflict` | 409 | 5 (`VersionConflict`) | `update` supplied a `record.version` that doesn't match the expected next version (optimistic concurrency). |
| `challengeExpired` | 401 | — | `verifyAuthenticationResponse` was given a challenge whose `expiresAt` has passed, or whose `issuedAt` is further in the future than the allowed clock skew. Not a contract error — raised entirely SDK-side. |
| `invalidSignature` | 401 | — | The signature passed to `verifyAuthenticationResponse` doesn't verify against the DID's current controller's public key. |

## How contract errors are mapped

Soroban simulation failures for operations that panic (rather than return
`Result<T, E>`) surface as a diagnostic string containing
`Error(Contract, #<n>)`. `mapContractErrorMessage()` in
`packages/resolver/src/errors.ts` extracts `<n>` and maps it via the table
above (mirroring `DidRegistryError` in
`bedrock-contracts/contracts/did-stellar-registry/src/errors.rs`). Any
contract error number outside 1-5, or any non-contract RPC failure, maps to
`internalError`.

## Known gaps

- The full 35-value table from the original spec isn't implemented — most
  of the missing values are unreachable with the current contract (which
  only defines 5 error variants) or describe representation/footprint
  edge cases out of scope for this pass.
- `tombstoned` is defined but not currently the primary code path for any
  lifecycle failure (`alreadyDeactivated` covers that case against the
  actual contract error enum); it's kept as a DIF-adjacent alias in case a
  future contract version distinguishes the two.
