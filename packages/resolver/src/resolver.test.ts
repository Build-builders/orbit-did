import { afterEach, describe, expect, it, vi } from "vitest";
import { rpc as SorobanRpc } from "@stellar/stellar-sdk";
import { Resolver } from "did-resolver";
import { getResolver } from "./resolver.js";
import { buildDidStellar } from "./identifier.js";
import { fakeDidRecordScVal, fakeSimulationError, fakeSimulationSuccess, TEST_CONTROLLER, TEST_FRAGMENT } from "./test-utils.js";

const did = buildDidStellar("testnet", TEST_FRAGMENT);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getResolver DIF driver", () => {
  it("resolves successfully through the did-resolver Resolver class", async () => {
    const record = { controller: TEST_CONTROLLER, version: 1, createdAt: 1_700_000_000, updatedAt: 1_700_000_000, deactivated: false };
    vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockResolvedValue(
      fakeSimulationSuccess(fakeDidRecordScVal(record))
    );

    const resolver = new Resolver({ ...getResolver() });
    const result = await resolver.resolve(did);

    expect(result.didResolutionMetadata.error).toBeUndefined();
    expect(result.didDocument?.id).toBe(did);
  });

  it("never throws — converts a malformed DID into didResolutionMetadata.error", async () => {
    const resolver = new Resolver({ ...getResolver() });

    const result = await resolver.resolve("did:stellar:mainnet:nope");

    expect(result.didDocument).toBeNull();
    expect(result.didResolutionMetadata.error).toBe("invalidDid");
  });

  it("passes through notFound without throwing", async () => {
    vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockResolvedValue(
      fakeSimulationError("HostError: Error(Contract, #2)")
    );

    const resolver = new Resolver({ ...getResolver() });
    const result = await resolver.resolve(did);

    expect(result.didDocument).toBeNull();
    expect(result.didResolutionMetadata.error).toBe("notFound");
  });

  it("converts an internal/contract failure into didResolutionMetadata.error instead of throwing", async () => {
    vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockRejectedValue(new Error("network down"));

    const resolver = new Resolver({ ...getResolver() });
    const result = await resolver.resolve(did);

    expect(result.didDocument).toBeNull();
    expect(result.didResolutionMetadata.error).toBe("internalError");
  });
});
