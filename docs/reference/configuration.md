# Configuration

## HTTP API (`packages/api`)

| Variable | Default | Description |
|---|---|---|
| `PORT` | `8080` | Port the Express server listens on. |

Per-request network selection (`testnet`/`public`/`futurenet`) and RPC/
contract overrides are **not** environment variables — they're passed
explicitly in each request body (lifecycle endpoints) or embedded in the
`did:stellar:<network>:...` identifier itself (resolution endpoints). This
API is stateless: no per-deployment "default network" config exists yet.
Mainnet-specific deployment config (secrets, Railway/Docker env) is out of
scope for this pass — see `docs/internal/remaining-work.md`.

## SDK network defaults (`packages/resolver/src/network.ts`)

Every `ResolveDidStellarOptions` / `PrepareTransactionOptions` accepts
`rpcUrl?` and `registryContractId?` overrides. Without an override, these
per-network defaults apply:

| Network | RPC URL default | Registry contract ID default |
|---|---|---|
| `testnet` | `https://soroban-testnet.stellar.org` | `CBUNQ3GX3ZQ4MF64H7JCYZMXLGOS47VPIQQS7NCR6V3KX6YP7O72L5QF` (from `bedrock-contracts/docs/deployments/testnet.md`) |
| `futurenet` | `https://rpc-futurenet.stellar.org` | none — must be passed explicitly |
| `public` | none — must be passed explicitly | none — must be passed explicitly |

Calling any RPC-touching function for `public`, or for `futurenet` without
a `registryContractId`, throws `DidStellarError(internalError)` immediately
rather than silently using a guessed endpoint or contract ID. This is
intentional: there is no confirmed mainnet deployment yet.
