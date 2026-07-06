import { afterEach, describe, expect, it, vi } from "vitest";
import { rpc as SorobanRpc } from "@stellar/stellar-sdk";
import { resolveDidStellar } from "./resolve.js";
import { buildDidStellar } from "./identifier.js";
import { DidStellarError } from "./errors.js";
import { fakeDidRecordScVal, fakeSimulationError, fakeSimulationSuccess, TEST_CONTROLLER, TEST_FRAGMENT } from "./test-utils.js";

const did = buildDidStellar("testnet", TEST_FRAGMENT);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("resolveDidStellar", () => {
  it("resolves a live DID against a mocked RPC client", async () => {
    const record = { controller: TEST_CONTROLLER, version: 3, createdAt: 1_700_000_000, updatedAt: 1_700_000_500, deactivated: false };
    vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockResolvedValue(
      fakeSimulationSuccess(fakeDidRecordScVal(record))
    );

    const result = await resolveDidStellar(did);

    expect(result.didResolutionMetadata.error).toBeUndefined();
    expect(result.didResolutionMetadata.contentType).toBe("application/did+json");
    expect(result.didDocument).toMatchObject({ id: did, controller: did });
    const vm = (result.didDocument as any).verificationMethod[0];
    expect(vm.blockchainAccountId).toBe(`stellar:testnet:${TEST_CONTROLLER}`);
    expect(result.didDocumentMetadata).toMatchObject({ versionId: "3" });
  });

  it("returns didDocument: null with error 'notFound' instead of throwing", async () => {
    vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockResolvedValue(
      fakeSimulationError("HostError: Error(Contract, #2)\n\nEvent log (newest first):\n   0: [Diagnostic Event]")
    );

    const result = await resolveDidStellar(did);

    expect(result.didDocument).toBeNull();
    expect(result.didResolutionMetadata.error).toBe("notFound");
  });

  it("resolves a deactivated DID to an empty tombstone document", async () => {
    const record = { controller: TEST_CONTROLLER, version: 5, createdAt: 1_700_000_000, updatedAt: 1_700_001_000, deactivated: true };
    vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockResolvedValue(
      fakeSimulationSuccess(fakeDidRecordScVal(record))
    );

    const result = await resolveDidStellar(did);

    expect(result.didDocument).toEqual({ "@context": "https://www.w3.org/ns/did/v1", id: did });
    expect(result.didDocumentMetadata.deactivated).toBe(true);
  });

  it("throws DidStellarError for a malformed DID without calling the RPC", async () => {
    const simulate = vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction");

    await expect(resolveDidStellar("did:stellar:mainnet:nope")).rejects.toThrow(DidStellarError);
    expect(simulate).not.toHaveBeenCalled();
  });

  it("throws DidStellarError on an unrecognized contract/simulation failure", async () => {
    vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockResolvedValue(
      fakeSimulationError("HostError: some unexpected trap")
    );

    await expect(resolveDidStellar(did)).rejects.toThrow(DidStellarError);
  });

  it("throws DidStellarError when the RPC endpoint is unreachable", async () => {
    vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockRejectedValue(new Error("ECONNREFUSED"));

    await expect(resolveDidStellar(did)).rejects.toThrow(DidStellarError);
  });
});
