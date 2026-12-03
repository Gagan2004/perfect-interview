import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root monorepo .env first, then workspace .env if present
dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });
dotenv.config();

export interface ApiEnv {
  port: number;
  nodeEnv: string;
  mongodbUri: string;
  jwtSecret: string;
  corsOrigins: string[];
  cookieSecure: boolean;
  cookieSameSite: "lax" | "strict" | "none";
  allowLocalFetch: boolean;
}

export function loadApiEnv(): ApiEnv {
  const nodeEnv = process.env.NODE_ENV ?? "development";
  const corsRaw = process.env.CORS_ORIGIN ?? "http://localhost:3000";
  const corsOrigins = corsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const sameSiteRaw = (process.env.COOKIE_SAME_SITE ?? "lax").toLowerCase();
  const cookieSameSite =
    sameSiteRaw === "none" || sameSiteRaw === "strict" ? sameSiteRaw : "lax";

  return {
    port: Number(process.env.PORT) || 4000,
    nodeEnv,
    mongodbUri:
      process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/trao_prep",
    jwtSecret:
      process.env.JWT_SECRET ?? "dev-insecure-jwt-secret-change-in-production-32chars",
    corsOrigins,
    cookieSecure: process.env.COOKIE_SECURE === "true",
    cookieSameSite,
    allowLocalFetch:
      process.env.ALLOW_LOCAL_FETCH === "true" || nodeEnv !== "production",
  };
}
