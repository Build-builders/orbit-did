import { Router, type Router as RouterType } from "express";
import {
  createAuthenticationChallenge,
  verifyAuthenticationResponse,
  type AuthenticationChallenge,
} from "@acta-team/orbit-did";
import { asyncHandler } from "../async-handler.js";
import { optionalNumber, optionalString, requireNumber, requireString } from "../validation.js";

export const authRouter: RouterType = Router();

/**
 * POST /1.0/auth/challenge — body: { did, domain?, ttlSeconds? } -> a
 * challenge for the caller to have `did`'s controller sign out-of-band.
 */
authRouter.post(
  "/1.0/auth/challenge",
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const did = requireString(body, "did");
    const domain = optionalString(body, "domain");
    const ttlSeconds = optionalNumber(body, "ttlSeconds");

    const challenge = createAuthenticationChallenge(did, { domain, ttlSeconds });
    res.status(200).json(challenge);
  })
);

/**
 * POST /1.0/auth/verify — body: a signed challenge -> { verified, did, controller }.
 * Verifies the signature against the DID's current on-chain controller;
 * throws (mapped to 400/401/404/410 by the error handler) on any failure.
 */
authRouter.post(
  "/1.0/auth/verify",
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const challenge: AuthenticationChallenge = {
      did: requireString(body, "did"),
      nonce: requireString(body, "nonce"),
      issuedAt: requireNumber(body, "issuedAt"),
      expiresAt: requireNumber(body, "expiresAt"),
    };
    const domain = optionalString(body, "domain");
    if (domain !== undefined) {
      challenge.domain = domain;
    }
    const signature = requireString(body, "signature");

    const result = await verifyAuthenticationResponse(challenge, signature);
    res.status(200).json(result);
  })
);
