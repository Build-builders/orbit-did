# @acta-team/orbit-did SDK Reference

TypeScript SDK for `did:stellar`. Everything reads/writes the
`did-stellar-registry` Soroban contract directly over RPC — no ACTA
service dependency. See `docs/method/did-stellar-method.md` for the
underlying method spec.

```ts
import { resolveDidStellar } from "@acta-team/orbit-did";
import { getResolver } from "@acta-team/orbit-did/resolver";
```

## Identifiers

### `buildDidStellar(network, fragment): string`

Builds and validates a `did:stellar:<network>:<fragment>` string. Throws
`DidStellarError(invalidDid)` for an unknown network or a fragment outside
the 16-64 char lowercase base32 (`a-z2-7`) charset.

### `parseDidStellar(did): { network, fragment }`

Inverse of `buildDidStellar`, with the same validation.

```ts
const did = buildDidStellar("testnet", "znfxngsh46vkyqu6inrx4omphi");
const { network, fragment } = parseDidStellar(did);
```

## Resolution

### `resolveDidStellar(did, options?): Promise<DidStellarResolutionResult>`

```ts
const { didDocument, didDocumentMetadata, didResolutionMetadata } =
  await resolveDidStellar("did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi");
```

`options`:
- `rpcUrl?: string` — override the default per-network Soroban RPC endpoint.
- `registryContractId?: string` — override the default per-network registry
  contract ID.

Behavior:
- **Not found** — returns `{ didDocument: null, didResolutionMetadata: { error: "notFound" } }`. Does not throw.
- **Deactivated** — returns an empty tombstone document with `didDocumentMetadata.deactivated: true`. Does not throw.
- **Malformed DID** — throws `DidStellarError(invalidDid)` immediately, before any RPC call.
- **Any other failure** (RPC unreachable, unrecognized contract error, malformed contract response) — throws `DidStellarError` with the most specific `DidErrorCode` available.

### `resolveDidStellarMetadata(did, options?)`

Same behavior and options as `resolveDidStellar`, but skips DID Document
assembly (no verification methods) and returns only
`{ didDocumentMetadata, didResolutionMetadata }`. Used by the HTTP API's
`GET /1.0/identifiers/:did/metadata`.

### `getResolver(): Record<string, DIDResolver>`

DIF `did-resolver`-compatible driver. Unlike `resolveDidStellar`, this
**never throws** — it catches any `DidStellarError` (or other error) from
`resolveDidStellar` and converts it into `didResolutionMetadata.error`,
per DIF resolver conventions.

```ts
import { Resolver } from "did-resolver";
import { getResolver } from "@acta-team/orbit-did/resolver";

const resolver = new Resolver({ ...getResolver() });
const result = await resolver.resolve("did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi");
```

## Lifecycle transactions (prepare/submit XDR)

This SDK never holds keys. Each `prepare*` function builds, simulates, and
returns an **unsigned** transaction (base64 XDR) that the caller signs
themselves; `submitTransaction` then sends the signed XDR to the network.

All four mutating operations source the transaction from the Stellar
account that must authorize the call (see method spec §3): `controller`
for `register`, and the DID's *current* controller for
`update`/`transfer_controller`/`deactivate` (looked up via a `get` call
before building the transaction).

### `prepareRegisterTransaction(options): Promise<PreparedTransaction>`

```ts
const { xdr, network } = await prepareRegisterTransaction({
  network: "testnet",
  controller: "GABC...", // signs the transaction
  fragment: "znfxngsh46vkyqu6inrx4omphi",
});
```

### `prepareUpdateTransaction(options): Promise<PreparedTransaction>`

```ts
await prepareUpdateTransaction({
  did: "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi",
  record: { controller, version, createdAt, updatedAt, deactivated },
});
```

### `prepareTransferControllerTransaction(options): Promise<PreparedTransaction>`

```ts
await prepareTransferControllerTransaction({ did, newController: "GXYZ..." });
```

### `prepareDeactivateTransaction(options): Promise<PreparedTransaction>`

```ts
await prepareDeactivateTransaction({ did });
```

### `submitTransaction(options): Promise<SubmitTransactionResult>`

```ts
const { status, hash, latestLedger } = await submitTransaction({
  signedXdr, // signed by the caller, off this SDK
  network: "testnet",
});
```

All `prepare*`/`submitTransaction` options additionally accept `rpcUrl?`,
`registryContractId?`, and (prepare-only) `fee?` (base fee in stroops,
before Soroban resource fees; defaults to `BASE_FEE`).

## Errors

### `DidStellarError`

```ts
class DidStellarError extends Error {
  readonly code: DidErrorCode;
  readonly cause?: unknown;
  get httpStatus(): number; // used by the HTTP API's error middleware
}
```

See `docs/reference/error-codes.md` for the full `DidErrorCode` table.

## Types

- `StellarNetwork = "public" | "testnet" | "futurenet"`
- `DidRecord` — decoded on-chain record: `{ controller, version, createdAt, updatedAt, deactivated }`
- `DidStellarResolutionResult` — `{ didDocument, didDocumentMetadata, didResolutionMetadata }`
- `ResolveDidStellarOptions` — `{ rpcUrl?, registryContractId? }`
- `PreparedTransaction` — `{ xdr, network }`
- `SubmitTransactionResult` — `{ status, hash, latestLedger }`

## Network defaults

See `docs/reference/configuration.md` for per-network RPC URL and registry
contract ID defaults (and where you must supply your own).
