import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { loadApiEnv } from "./config/env.js";
import { createAuthRouter } from "./routes/auth.js";
import { createKitsRouter } from "./routes/kits.js";

export function createApp() {
  const env = loadApiEnv();
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin) || env.corsOrigins.includes("*")) {
          return callback(null, true);
        }
        return callback(new Error("CORS origin not allowed"));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(cookieParser());

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "trao-api" });
  });

  app.use("/api/auth", createAuthRouter());
  app.use("/api/kits", createKitsRouter());

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      res.status(500).json({
        error: {
          code: "INTERNAL_ERROR",
          message:
            env.nodeEnv === "production"
              ? "An unexpected server error occurred."
              : err.message,
        },
      });
    }
  );

  return app;
}
