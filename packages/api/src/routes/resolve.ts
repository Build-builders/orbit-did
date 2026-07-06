import { Router, type Router as RouterType } from "express";
import { DidErrorCode, resolveDidStellar, resolveDidStellarMetadata } from "@acta-team/orbit-did";
import { asyncHandler } from "../async-handler.js";

export const resolveRouter: RouterType = Router();

/** DIF Universal Resolver endpoint. */
resolveRouter.get(
  "/1.0/identifiers/:did",
  asyncHandler(async (req, res) => {
    if (!req.accepts(["application/did+json", "application/json", "application/ld+json"])) {
      res.status(406).json({
        didDocument: null,
        didDocumentMetadata: {},
        didResolutionMetadata: { error: DidErrorCode.REPRESENTATION_NOT_SUPPORTED },
      });
      return;
    }

    const result = await resolveDidStellar(req.params.did);
    const status = result.didResolutionMetadata.error === "notFound" ? 404 : 200;
    res.status(status).type("application/json").json(result);
  })
);

/** Lightweight metadata-only read — skips DID Document assembly. */
resolveRouter.get(
  "/1.0/identifiers/:did/metadata",
  asyncHandler(async (req, res) => {
    const result = await resolveDidStellarMetadata(req.params.did);
    const status = result.didResolutionMetadata.error === "notFound" ? 404 : 200;
    res.status(status).type("application/json").json(result);
  })
);
