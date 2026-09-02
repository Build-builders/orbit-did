import type { ErrorRequestHandler } from "express";
import { DidErrorCode, DidStellarError } from "@acta-team/orbit-did";

/** Thrown by express.json() for a request body that isn't valid JSON. */
function isBodyParserSyntaxError(err: unknown): err is SyntaxError & { status: number; type: string } {
  return (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status: unknown }).status === 400 &&
    "type" in err &&
    (err as { type: unknown }).type === "entity.parse.failed"
  );
}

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

  if (isBodyParserSyntaxError(err)) {
    res.status(400).json({ code: DidErrorCode.INVALID_DID, message: "Malformed JSON request body" });
    return;
  }

  // eslint-disable-next-line no-console
  console.error(err);
  res.status(500).json({ code: DidErrorCode.INTERNAL_ERROR, message: "Internal server error" });
};
