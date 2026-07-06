# Internal: Creation Paths

A `did:stellar` can come into existence three ways, and `resolveDidStellar`
treats all three as equally valid — there's nothing in the `DidRecord`
that says which path was used:

1. **Direct contract call.** Someone calls `register(controller, fragment)`
   on `did-stellar-registry` themselves (e.g. from another Soroban
   contract, or `soroban contract invoke`), bypassing this SDK/API
   entirely.
2. **SDK-prepared, self-submitted.** `prepareRegisterTransaction()` builds
   the unsigned XDR, the caller signs it with their own tooling, and
   submits it directly to RPC (not through `orbit-did-api`'s `/1.0/submit`).
3. **Full API round-trip.** `POST /1.0/register` → sign → `POST /1.0/submit`.

Because `fragment` is caller-chosen (not derived from the controller key or
any ACTA-side identity), none of these paths lets you infer anything about
*how* a given DID was created just by resolving it — the resulting
`DidRecord`, and therefore the DID Document, is identical either way.

This is why `resolveDidStellarMetadata` / `resolveDidStellar` never need to
special-case "was this registered via the API" — there's no such thing as
an API-registered DID versus a contract-registered one once it's on chain.

## Not yet special-cased

Choosing a good `fragment` (collision-resistant, ideally derived from a
public key or content hash rather than a human-chosen string) is currently
entirely the caller's responsibility. A future pass may want to recommend
or enforce a derivation scheme; v0.1 only validates charset/length (see
`docs/method/did-stellar-method.md` §1).
