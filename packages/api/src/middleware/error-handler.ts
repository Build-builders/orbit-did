import type { ErrorRequestHandler } from "express";
import { DidErrorCode, DidStellarError } from "@acta-team/orbit-did";

/**
 * Converts thrown errors into the API's structured `{ code, message }` JSON
 * shape with the right HTTP status, instead of leaking raw stack traces.
 * Must be registered last, after all routes.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof DidStellarError) {
    res.status(err.httpStatus).json({ code: err.code, message: err.message });
    return;
  }

  // eslint-disable-next-line no-console
  console.error(err);
  res.status(500).json({ code: DidErrorCode.INTERNAL_ERROR, message: "Internal server error" });
};
