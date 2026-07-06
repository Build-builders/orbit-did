import { Keypair, nativeToScVal, rpc as SorobanRpc } from "@stellar/stellar-sdk";

/** Builds a realistic `Api.SimulateTransactionSuccessResponse` wrapping the given retval. */
export function fakeSimulationSuccess(retval: unknown): SorobanRpc.Api.SimulateTransactionSuccessResponse {
  return {
    id: "1",
    latestLedger: 1000,
    events: [],
    _parsed: true,
    transactionData: {} as never,
    minResourceFee: "100",
    cost: { cpuInsns: "0", memBytes: "0" },
    result: { auth: [], retval: retval as never },
  };
}

/** Builds a realistic `Api.SimulateTransactionErrorResponse` carrying a contract error string. */
export function fakeSimulationError(message: string): SorobanRpc.Api.SimulateTransactionErrorResponse {
  return {
    id: "1",
    latestLedger: 1000,
    events: [],
    _parsed: true,
    error: message,
  };
}

/** Encodes a fake on-chain DidRecord exactly as the registry contract's `#[contracttype] struct` would. */
export function fakeDidRecordScVal(record: {
  controller: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  deactivated: boolean;
}) {
  return nativeToScVal({
    controller: nativeToScVal(record.controller, { type: "address" }),
    version: nativeToScVal(record.version, { type: "u32" }),
    created_at: nativeToScVal(record.createdAt, { type: "u64" }),
    updated_at: nativeToScVal(record.updatedAt, { type: "u64" }),
    deactivated: record.deactivated,
  });
}

export const TEST_CONTROLLER = Keypair.random().publicKey();
export const TEST_FRAGMENT = "znfxngsh46vkyqu6inrx4omphi";
