import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { loadApiEnv } from "./config/env.js";
import { ensureDbConnected } from "./db.js";
import { createAuthRouter } from "./routes/auth.js";
import { createKitsRouter } from "./routes/kits.js";

function isAllowedVercelOrigin(origin: string): boolean {
  const deploymentHosts = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ].filter(Boolean) as string[];

  return deploymentHosts.some((host) => origin === `https://${host}`);
}

export function createApp() {
  const env = loadApiEnv();
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          env.corsOrigins.includes(origin) ||
          env.corsOrigins.includes("*") ||
          isAllowedVercelOrigin(origin)
        ) {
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

  app.use("/api", async (_req, _res, next) => {
    try {
      await ensureDbConnected();
      next();
    } catch (err) {
      next(err);
    }
  });

  app.use("/api/auth", createAuthRouter());
  app.use("/api/kits", createKitsRouter());

  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        res.status(400).json({
          error: {
            code: "INVALID_JSON",
            message: "Malformed JSON request body.",
          },
        });
        return;
      }
      console.error("[api] Unhandled request error:", err);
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

const app: express.Express = createApp();
export default app;
