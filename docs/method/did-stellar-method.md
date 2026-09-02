# did:stellar v0.1 Method Specification

This is the specification implemented by `contracts/did-stellar-registry`
(in the `bedrock-contracts` repo) and consumed by `@acta-team/orbit-did`.
It reflects what v0.1 actually builds; see `docs/internal/remaining-work.md`
for what's intentionally deferred.

## 1. DID syntax

```
did:stellar:<network>:<fragment>
```

- `network` — one of `public`, `testnet`, `futurenet`.
- `fragment` — the on-chain lookup key, 16-64 lowercase RFC 4648 base32
  characters (`a-z2-7`, no padding). This is the exact value passed as the
  `Bytes` argument to every registry contract function.

Example: `did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi`

Malformed identifiers (wrong scheme/method, unknown network, or a fragment
outside the charset/length above) are rejected by `parseDidStellar` /
`buildDidStellar` with `DidStellarError(invalidDid)` before any network
call is made.

## 2. On-chain data model (`DidRecord`)

```rust
pub struct DidRecord {
    pub controller: Address,  // the Stellar account (G...) or contract (C...) that controls this DID
    pub version: u32,          // incremented on every update() call
    pub created_at: u64,       // unix seconds
    pub updated_at: u64,       // unix seconds
    pub deactivated: bool,     // tombstone flag
}
```

v0.1 stores only `controller` plus bookkeeping fields — no verification
method key material, services, or key-agreement data. See
`docs/internal/empty-fields.md` for what that means for DID Document
assembly.

## 3. Contract operations

| Function | Description | Signer required |
|---|---|---|
| `register(controller, fragment)` | Create a new DID. Fails (`AlreadyExists`) if the fragment is taken. | `controller` |
| `update(fragment, record)` | Replace the full record (optimistic concurrency via `version`). | current `controller` |
| `transfer_controller(fragment, new_controller)` | Change who controls the DID. | current `controller` |
| `deactivate(fragment)` | Permanently tombstone the DID. | current `controller` |
| `get(fragment)` | Read-only: return the current `DidRecord`, or trap if none exists. | — |

Every mutating call requires `require_auth()` from the relevant controller.
The SDK's `prepare*Transaction` functions set that controller as the
transaction's *source account*, which satisfies Soroban's implicit
"source account" authorization — no separately signed auth entries are
needed for the common case where the signer and the tx source account are
the same address.

## 4. DID Document construction

`resolveDidStellar` maps a `DidRecord` to a DID Document as follows:

**Active DID** (`deactivated: false`):

```json
{
  "@context": "https://www.w3.org/ns/did/v1",
  "id": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi",
  "controller": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi",
  "verificationMethod": [
    {
      "id": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi#controller",
      "type": "StellarControllerAddress2024",
      "controller": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi",
      "blockchainAccountId": "stellar:testnet:GABC...XYZ"
    }
  ],
  "authentication": ["did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi#controller"],
  "assertionMethod": ["did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi#controller"]
}
```

`StellarControllerAddress2024` is an ACTA-defined verification method type
(not yet a registered DID spec type) that references the controller's raw
Stellar address via `blockchainAccountId` rather than key material — see
`docs/internal/empty-fields.md` for why. `keyAgreement` and `service` are
never populated in v0.1: the contract doesn't store that data yet.

### Tombstone rule

**Deactivated DID** (`deactivated: true`) resolves to an *empty* document,
not an error:

```json
{
  "@context": "https://www.w3.org/ns/did/v1",
  "id": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi"
}
```

with `didDocumentMetadata.deactivated: true`. This matches the DID Core
convention that a deactivated DID still resolves successfully (HTTP 200),
just with no usable verification material.

### `didDocumentMetadata`

| Field | Source |
|---|---|
| `versionId` | `String(record.version)` |
| `created` | ISO 8601, from `record.created_at` |
| `updated` | ISO 8601, from `record.updated_at` |
| `deactivated` | `true`, present only when the DID is tombstoned |

### `didResolutionMetadata`

- Success: `{ contentType: "application/did+json" }`
- Not found: `{ error: "notFound" }` (no throw — `didDocument: null`)
- Malformed DID / RPC or contract failure: thrown as `DidStellarError`
  by `resolveDidStellar`; the `getResolver()` DIF driver catches this and
  converts it to `{ error: <code>, message }`, since DIF drivers must never
  throw.

## 5. Proof of control protocol

Controller authorization for lifecycle *transactions* (register/update/
transfer/deactivate) is handled by the Stellar transaction signature
itself — no separate protocol is needed there. But a third party asking
"prove you control `did:stellar:...`" out-of-band (a login flow, for
example) needs something else, since there's no transaction to inspect.
`@acta-team/orbit-did` implements this as a nonce-signing
challenge/response, in `packages/resolver/src/proof-of-control.ts`:

1. The relying party calls `createAuthenticationChallenge(did, { domain?,
   ttlSeconds? })`, producing `{ did, nonce, issuedAt, expiresAt, domain? }`.
   `nonce` is 32 random bytes (base64url); `domain` is an optional
   relying-party identifier bound into the signed payload so a challenge
   issued for one verifier can't be replayed against a different one.
2. The relying party sends the challenge to whoever claims to control
   `did`. That party signs `encodeChallenge(challenge)` — a fixed,
   domain-separated byte encoding, *not* the JSON form — with the Ed25519
   key behind the DID's controller address, and returns the base64
   signature.
3. The relying party calls `verifyAuthenticationResponse(challenge,
   signature)`. This resolves `did` fresh (so it always checks the
   *current* controller, not a cached one), rejects an expired/
   not-yet-valid challenge, rejects a deactivated DID, and verifies the
   signature against the resolved `blockchainAccountId`. It throws
   `DidStellarError` for every failure mode — `challengeExpired`,
   `invalidSignature`, `notFound`, `alreadyDeactivated` — never a silent
   falsy result.

`signAuthenticationChallenge(challenge, secret)` is provided as a reference
signer for tests and example clients; a real wallet should sign through its
own key-custody flow rather than handing a secret key to this SDK, the same
way the lifecycle `prepare*`/`submit` functions never hold keys either.

**Statelessness caveat:** neither the SDK nor the HTTP API track which
nonces have been consumed — a signed challenge stays valid, and replayable,
until `expiresAt`. A relying party that needs single-use guarantees (e.g.
a login session) must record consumed `(did, nonce)` pairs in its own
storage; this library only proves *who signed*, not *whether this is the
first time*.

The HTTP API exposes this as `POST /1.0/auth/challenge` and
`POST /1.0/auth/verify` — see `docs/reference/api-reference.md`.

## 6. Normative test vectors

Not yet ported. `packages/resolver/src/*.test.ts` covers identifier
parsing/building, successful resolution, not-found, tombstoned, and
malformed-DID rejection against a mocked RPC client, but these aren't
cross-implementation test vectors.
