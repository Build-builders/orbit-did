import { Router, type Router as RouterType } from "express";
import {
  DidErrorCode,
  DidStellarError,
  buildDidStellar,
  prepareDeactivateTransaction,
  prepareRegisterTransaction,
  prepareTransferControllerTransaction,
  prepareUpdateTransaction,
  submitTransaction,
  type StellarNetwork,
} from "@acta-team/orbit-did";
import { asyncHandler } from "../async-handler.js";
import { requireBoolean, requireNumber, requireObject, requireString } from "../validation.js";

export const lifecycleRouter: RouterType = Router();

const STELLAR_NETWORKS: readonly StellarNetwork[] = ["public", "testnet", "futurenet"];

function requireNetwork(body: Record<string, unknown>, field: string): StellarNetwork {
  const value = requireString(body, field);
  if (!STELLAR_NETWORKS.includes(value as StellarNetwork)) {
    throw new DidStellarError(
      DidErrorCode.INVALID_DID,
      `Invalid "${field}" — must be one of ${STELLAR_NETWORKS.join(", ")}`
    );
  }
  return value as StellarNetwork;
}

/** POST /1.0/register — body: { controller, network, fragment } -> unsigned XDR. */
lifecycleRouter.post(
  "/1.0/register",
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const controller = requireString(body, "controller");
    const network = requireNetwork(body, "network");
    const fragment = requireString(body, "fragment");

    // Validates network + fragment together; discard the resulting DID string.
    buildDidStellar(network, fragment);

    const prepared = await prepareRegisterTransaction({ controller, network, fragment });
    res.status(200).json(prepared);
  })
);

/** POST /1.0/update — body: { did, record } -> unsigned XDR. */
lifecycleRouter.post(
  "/1.0/update",
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const did = requireString(body, "did");
    const record = requireObject(body, "record");

    const prepared = await prepareUpdateTransaction({
      did,
      record: {
        controller: requireString(record, "controller"),
        version: requireNumber(record, "version"),
        createdAt: requireNumber(record, "createdAt"),
        updatedAt: requireNumber(record, "updatedAt"),
        deactivated: requireBoolean(record, "deactivated"),
      },
    });
    res.status(200).json(prepared);
  })
);

/** POST /1.0/transfer-controller — body: { did, newController } -> unsigned XDR. */
lifecycleRouter.post(
  "/1.0/transfer-controller",
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const did = requireString(body, "did");
    const newController = requireString(body, "newController");

    const prepared = await prepareTransferControllerTransaction({ did, newController });
    res.status(200).json(prepared);
  })
);

/** POST /1.0/deactivate — body: { did } -> unsigned XDR. */
lifecycleRouter.post(
  "/1.0/deactivate",
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const did = requireString(body, "did");

    const prepared = await prepareDeactivateTransaction({ did });
    res.status(200).json(prepared);
  })
);

/** POST /1.0/submit — body: { signedXdr, network } -> submits to RPC, returns transaction result. */
lifecycleRouter.post(
  "/1.0/submit",
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const signedXdr = requireString(body, "signedXdr");
    const network = requireNetwork(body, "network");

    const result = await submitTransaction({ signedXdr, network });
    res.status(200).json(result);
  })
);
