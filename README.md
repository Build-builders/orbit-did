# Orbit

Official `did:stellar` v0.1 implementation — TypeScript SDK + standalone HTTP resolver.

> **Note on naming:** `did:stellar` is the [W3C DID method](docs/method/did-stellar-method.md) identifier and does not change. "Orbit" is the name of this implementation — the SDK, the HTTP resolver, and the registry contract that make `did:stellar` usable.

| Component | What it is | Link |
|---|---|---|
| SDK | `@acta-team/orbit-did` — identifier generation, RPC resolution, DIF-compatible resolver, prepare/submit XDR, proof-of-control | npm |
| HTTP resolver | Standalone Express service. Serves `GET /1.0/identifiers/{did}` for DIF Universal Resolver + 6 lifecycle endpoints. No auth, trust-minimised. Swagger UI | orbit.acta.build |
| Registry contract | `did-stellar-registry` on Stellar testnet | `CB7ATU7SF5...NNZJ` |

## Quick start

Resolve a DID (no install needed):

```bash
curl https://orbit.acta.build/1.0/identifiers/did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi
```

Install the SDK:

```bash
npm install @acta-team/orbit-did
```

Resolve from code (talks directly to Stellar RPC, no ACTA service dependency):

```ts
import { resolveDidStellar } from '@acta-team/orbit-did';

const { didDocument } = await resolveDidStellar(
  'did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi'
);
```

DIF Universal Resolver driver:

```ts
import { Resolver } from 'did-resolver';
import { getResolver } from '@acta-team/orbit-did/resolver';

const resolver = new Resolver({ ...getResolver() });
const result = await resolver.resolve('did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi');
```

Prove control of a DID (e.g. for a login flow), without any Stellar transaction:

```ts
import { createAuthenticationChallenge, verifyAuthenticationResponse } from '@acta-team/orbit-did';

// Relying party:
const challenge = createAuthenticationChallenge(did, { domain: 'example.com' });
// -> send `challenge` to whoever claims to control `did`

// Controller signs it with their own wallet, returns `signature` (base64)

// Relying party:
const { verified, controller } = await verifyAuthenticationResponse(challenge, signature);
```

## Documentation

| Doc | What it covers |
|---|---|
| `docs/method/did-stellar-method.md` | How `did:stellar` works — syntax, identifier generation, on-chain storage, DID Document structure, tombstones, proof-of-control, trust model |
| `docs/reference/sdk-reference.md` | Every export of `@acta-team/orbit-did` — functions, types, constants, code examples for every operation |
| `docs/reference/api-reference.md` | Every HTTP endpoint on orbit.acta.build — request/response JSON, status codes, content negotiation, rate limit headers |
| `docs/reference/error-codes.md` | All 35 `DidErrorCode` values with contract error numbers, HTTP status codes, and descriptions |
| `docs/reference/configuration.md` | Every environment variable for orbit.acta.build with defaults, types, and validation rules |
| `docs/internal/creation-paths.md` | Internal note: the three ways to create a `did:stellar` and why all produce equally valid DIDs |
| `docs/internal/empty-fields.md` | Internal note: why `assertionMethod` / `keyAgreement` / `service` may resolve empty depending on the path used to create the DID |
| `docs/internal/remaining-work.md` | Internal note: what's explicitly out of scope for the current pass (proof-of-control, hardening, mainnet config, etc.) |

## Layout

```
orbit-did/
├── packages/
│   ├── resolver/   # @acta-team/orbit-did          — SDK (npm)
│   └── api/        # orbit.acta.build               — HTTP resolver (Railway)
└── docs/           # method, SDK, API, errors, config docs
```

## Local development

```bash
corepack enable
pnpm install
pnpm run build
pnpm run lint
pnpm run typecheck
pnpm test
```

Run the API locally:

```bash
pnpm --filter orbit-did-api run dev
# → http://localhost:8080/health
```

## Trust model

`did:stellar` is trust-minimized by design. A verifier can resolve any `did:stellar:...` using only a Stellar RPC endpoint and the registry contract ID — no ACTA infrastructure is required.

- The SDK reads directly from the Stellar RPC. It does not depend on any hosted API.
- The HTTP service (orbit.acta.build) is a convenience wrapper for non-JS consumers and for the DIF Universal Resolver listing. It is stateless and replaceable.
- `acta-api` (the ACTA credentials API, separate repo) intentionally does not import this SDK. Identity and credentials are separate trust domains.

## License

MIT
