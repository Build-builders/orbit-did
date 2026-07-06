import { describe, expect, it } from "vitest";
import { buildDidStellar, parseDidStellar } from "./identifier.js";
import { DidStellarError } from "./errors.js";

const VALID_FRAGMENT = "znfxngsh46vkyqu6inrx4omphi";

describe("buildDidStellar / parseDidStellar round-trip", () => {
  it("builds and parses a testnet DID", () => {
    const did = buildDidStellar("testnet", VALID_FRAGMENT);
    expect(did).toBe(`did:stellar:testnet:${VALID_FRAGMENT}`);
    expect(parseDidStellar(did)).toEqual({ network: "testnet", fragment: VALID_FRAGMENT });
  });

  it.each(["public", "testnet", "futurenet"] as const)("round-trips network %s", (network) => {
    const did = buildDidStellar(network, VALID_FRAGMENT);
    expect(parseDidStellar(did)).toEqual({ network, fragment: VALID_FRAGMENT });
  });
});

describe("malformed DID rejection", () => {
  it.each([
    ["missing parts", "did:stellar:testnet"],
    ["wrong scheme", `notdid:stellar:testnet:${VALID_FRAGMENT}`],
    ["wrong method", `did:other:testnet:${VALID_FRAGMENT}`],
    ["unknown network", `did:stellar:mainnet:${VALID_FRAGMENT}`],
    ["fragment too short", "did:stellar:testnet:short"],
    ["fragment invalid charset", "did:stellar:testnet:ZNFXNGSH46VKYQU6INRX4OMPHI"],
    ["fragment with digit 1", "did:stellar:testnet:znfxngsh46vkyqu6inrx4omph1"],
    ["empty string", ""],
  ])("rejects %s", (_label, did) => {
    expect(() => parseDidStellar(did)).toThrow(DidStellarError);
    try {
      parseDidStellar(did);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(DidStellarError);
      expect((err as DidStellarError).code).toBe("invalidDid");
    }
  });

  it("rejects building with an invalid fragment", () => {
    expect(() => buildDidStellar("testnet", "!!!")).toThrow(DidStellarError);
  });
});
