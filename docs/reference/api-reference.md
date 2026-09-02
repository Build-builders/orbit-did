# orbit.acta.build API Reference

Standalone Express HTTP resolver for `did:stellar`. No auth, trust-minimized:
lifecycle endpoints use a prepare/submit XDR pattern — this service never
holds keys, it only builds and submits transactions on the caller's behalf.

Interactive docs: `GET /docs` (Swagger UI). Raw spec: `GET /openapi.json`.
Source of truth for the spec is `packages/api/src/openapi.ts`.

All error responses share one shape:

```json
{ "code": "notFound", "message": "..." }
```

`code` is a `DidErrorCode` value (see `docs/reference/error-codes.md`);
`message` is a human-readable, non-normative description.

## `GET /1.0/identifiers/:did`

DIF Universal Resolver endpoint. Returns the full `DIDResolutionResult`.

- **200** — resolution succeeded. `didDocument` is non-null unless the DID
  is deactivated, in which case it's an empty tombstone document (still
  200 — see the method spec's tombstone rule).
- **404** — no DID record exists (`didResolutionMetadata.error: "notFound"`).
- **400** — malformed `did:stellar:...` identifier.
- **406** — `Accept` header doesn't include `application/json`,
  `application/did+json`, or `*/*` (`representationNotSupported`).
- **500** — RPC unreachable or an unrecognized contract/simulation failure.

```bash
curl https://orbit.acta.build/1.0/identifiers/did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi
```

## `GET /1.0/identifiers/:did/metadata`

Lightweight read: `{ didDocumentMetadata, didResolutionMetadata }` only,
skipping DID Document assembly. Same status codes as above (minus 406).

## `POST /1.0/register`

Prepares an unsigned `register(controller, fragment)` transaction.

```jsonc
// request
{ "controller": "GABC...", "network": "testnet", "fragment": "znfxngsh46vkyqu6inrx4omphi" }
// response (200)
{ "xdr": "AAAAAgAAAAA...", "network": "testnet" }
```

Note: `fragment` is required here even though it isn't listed in the
original README sketch — the on-chain `register` call needs it, and
someone has to choose it before a DID exists. Caller-supplied (not
server-generated), since this API never manages identity material.

- **400** — missing/malformed field.
- **409** — a DID already exists at this fragment (`alreadyExists`).

## `POST /1.0/update`

```jsonc
// request
{
  "did": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi",
  "record": { "controller": "GABC...", "version": 2, "createdAt": 1700000000, "updatedAt": 1700000500, "deactivated": false }
}
// response (200)
{ "xdr": "...", "network": "testnet" }
```

Sourced from — and must be signed by — the DID's *current* controller
(looked up server-side before building the transaction).

- **400** — missing/malformed field.
- **403** — signer is not the current controller (`notController`).
- **404** — DID does not exist.
- **409** — version conflict.

## `POST /1.0/transfer-controller`

```jsonc
// request
{ "did": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi", "newController": "GXYZ..." }
// response (200)
{ "xdr": "...", "network": "testnet" }
```

Signed by the *current* controller; `newController` does not need to
co-sign in this version.

## `POST /1.0/deactivate`

```jsonc
// request
{ "did": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi" }
// response (200)
{ "xdr": "...", "network": "testnet" }
```

- **410** — already deactivated (`alreadyDeactivated`).

## `POST /1.0/submit`

Submits a signed transaction (from any of the four `prepare` endpoints
above, once the caller has signed it) to the network.

```jsonc
// request
{ "signedXdr": "AAAAAgAAAAA...", "network": "testnet" }
// response (200)
{ "status": "PENDING", "hash": "...", "latestLedger": 123456 }
```

- **400** — malformed transaction XDR.
- **500** — network rejected the transaction or the RPC call failed.

## `POST /1.0/auth/challenge`

Issues a proof-of-control challenge for a `did:stellar` identifier — see
`docs/method/did-stellar-method.md` §5 for the full protocol. Doesn't touch
the network; the DID doesn't need to exist yet.

```jsonc
// request
{ "did": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi", "domain": "example.com", "ttlSeconds": 300 }
// response (200)
{
  "did": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi",
  "nonce": "base64url...",
  "issuedAt": 1700000000,
  "expiresAt": 1700000300,
  "domain": "example.com"
}
```

`domain` and `ttlSeconds` (defaults to 300) are both optional.

- **400** — missing/malformed field.

## `POST /1.0/auth/verify`

Verifies a signed challenge (from the endpoint above) against the DID's
*current* on-chain controller. The caller has the controller sign
`encodeChallenge(challenge)` (not the raw JSON) with their Stellar secret
key and posts the challenge fields back alongside the signature.

```jsonc
// request
{
  "did": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi",
  "nonce": "base64url...",
  "issuedAt": 1700000000,
  "expiresAt": 1700000300,
  "domain": "example.com",
  "signature": "base64 Ed25519 signature"
}
// response (200)
{ "verified": true, "did": "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi", "controller": "GABC...XYZ" }
```

- **400** — missing/malformed field.
- **401** — challenge expired/not-yet-valid (`challengeExpired`), or the
  signature doesn't match the DID's controller (`invalidSignature`).
- **404** — DID does not exist.
- **410** — DID is deactivated (`alreadyDeactivated`).

This endpoint is stateless like the rest of the API: it doesn't track
consumed nonces, so a valid signature is replayable until `expiresAt`. A
caller that needs single-use guarantees must track `(did, nonce)` pairs
itself.

## Content negotiation

Only `GET /1.0/identifiers/:did` negotiates `Accept`; everything else is
`application/json` in and out. Rate limiting is not implemented in this
pass — see `docs/internal/remaining-work.md`.
