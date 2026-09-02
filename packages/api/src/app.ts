import cors from "cors";
import express, { type Express } from "express";
import swaggerUi from "swagger-ui-express";
import { resolveRouter } from "./routes/resolve.js";
import { lifecycleRouter } from "./routes/lifecycle.js";
import { authRouter } from "./routes/auth.js";
import { errorHandler } from "./middleware/error-handler.js";
import { openApiSpec } from "./openapi.js";

/** Builds the Express app without starting a listener — used by server.ts and by tests. */
export function createApp(): Express {
  const app = express();
  // No auth, no sessions/cookies — this API is meant to be resolved from
  // anywhere (browsers included), so an open CORS policy carries no
  // additional risk and matches the trust-minimized design.
  app.use(cors());
  app.use(express.json());

  // TODO(remaining-work): no rate limiting on this trust-minimized, no-auth
  // API yet — see docs/internal/remaining-work.md.

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/openapi.json", (_req, res) => {
    res.json(openApiSpec);
  });
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use(resolveRouter);
  app.use(lifecycleRouter);
  app.use(authRouter);

  app.use(errorHandler);

  return app;
}
