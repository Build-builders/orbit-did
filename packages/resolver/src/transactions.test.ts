import { afterEach, describe, expect, it, vi } from "vitest";
import { Account, rpc as SorobanRpc, TransactionBuilder } from "@stellar/stellar-sdk";
import {
  prepareDeactivateTransaction,
  prepareRegisterTransaction,
  prepareTransferControllerTransaction,
  prepareUpdateTransaction,
  submitTransaction,
} from "./transactions.js";
import { buildDidStellar } from "./identifier.js";
import { DidStellarError } from "./errors.js";
import { fakeDidRecordScVal, fakeSimulationError, fakeSimulationSuccess, TEST_CONTROLLER, TEST_FRAGMENT } from "./test-utils.js";

const did = buildDidStellar("testnet", TEST_FRAGMENT);
const FAKE_XDR = "AAAAAgAAAAA=";

afterEach(() => {
  vi.restoreAllMocks();
});

function mockAccountAndPrepare() {
  vi.spyOn(SorobanRpc.Server.prototype, "getAccount").mockImplementation(async (id: string) => new Account(id, "100"));
  vi.spyOn(SorobanRpc.Server.prototype, "prepareTransaction").mockResolvedValue({
    toXDR: () => FAKE_XDR,
  } as never);
}

function mockCurrentController(controller: string) {
  vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockResolvedValue(
    fakeSimulationSuccess(
      fakeDidRecordScVal({ controller, version: 1, createdAt: 1_700_000_000, updatedAt: 1_700_000_000, deactivated: false })
    )
  );
}

describe("prepareRegisterTransaction", () => {
  it("builds an unsigned register XDR sourced from the controller account", async () => {
    mockAccountAndPrepare();

    const result = await prepareRegisterTransaction({ network: "testnet", controller: TEST_CONTROLLER, fragment: TEST_FRAGMENT });

    expect(result).toEqual({ xdr: FAKE_XDR, network: "testnet" });
    expect(SorobanRpc.Server.prototype.getAccount).toHaveBeenCalledWith(TEST_CONTROLLER);
  });
});

describe("prepareUpdateTransaction", () => {
  it("sources the transaction from the DID's current controller", async () => {
    mockCurrentController(TEST_CONTROLLER);
    mockAccountAndPrepare();

    const result = await prepareUpdateTransaction({
      did,
      record: { controller: TEST_CONTROLLER, version: 2, createdAt: 1_700_000_000, updatedAt: 1_700_000_999, deactivated: false },
    });

    expect(result.xdr).toBe(FAKE_XDR);
    expect(SorobanRpc.Server.prototype.getAccount).toHaveBeenCalledWith(TEST_CONTROLLER);
  });
});

describe("prepareTransferControllerTransaction", () => {
  it("sources the transaction from the DID's current controller, not the new one", async () => {
    mockCurrentController(TEST_CONTROLLER);
    mockAccountAndPrepare();

    const newController = "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";
    const result = await prepareTransferControllerTransaction({ did, newController });

    expect(result.xdr).toBe(FAKE_XDR);
    expect(SorobanRpc.Server.prototype.getAccount).toHaveBeenCalledWith(TEST_CONTROLLER);
  });
});

describe("prepareDeactivateTransaction", () => {
  it("sources the transaction from the DID's current controller", async () => {
    mockCurrentController(TEST_CONTROLLER);
    mockAccountAndPrepare();

    const result = await prepareDeactivateTransaction({ did });

    expect(result.xdr).toBe(FAKE_XDR);
  });

  it("throws notFound when the DID doesn't exist", async () => {
    vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockResolvedValue(
      fakeSimulationError("HostError: Error(Contract, #2)")
    );

    await expect(prepareDeactivateTransaction({ did })).rejects.toThrow(DidStellarError);
  });
});

describe("submitTransaction", () => {
  it("parses the signed XDR and submits it to the network", async () => {
    const fakeTx = {} as never;
    vi.spyOn(TransactionBuilder, "fromXDR").mockReturnValue(fakeTx);
    vi.spyOn(SorobanRpc.Server.prototype, "sendTransaction").mockResolvedValue({
      status: "PENDING",
      hash: "abc123",
      latestLedger: 100,
      latestLedgerCloseTime: 0,
    } as never);

    const result = await submitTransaction({ signedXdr: FAKE_XDR, network: "testnet" });

    expect(result).toEqual({ status: "PENDING", hash: "abc123", latestLedger: 100 });
  });

  it("throws when the network rejects the transaction", async () => {
    vi.spyOn(TransactionBuilder, "fromXDR").mockReturnValue({} as never);
    vi.spyOn(SorobanRpc.Server.prototype, "sendTransaction").mockResolvedValue({
      status: "ERROR",
      hash: "abc123",
      latestLedger: 100,
      latestLedgerCloseTime: 0,
    } as never);

    await expect(submitTransaction({ signedXdr: FAKE_XDR, network: "testnet" })).rejects.toThrow(DidStellarError);
  });
});
