import mongoose from "mongoose";
import { loadApiEnv } from "./config/env.js";

let connectPromise: Promise<typeof mongoose> | null = null;

/**
 * Ensures Mongoose has an active connection, caching the in-flight promise
 * across Vercel Function cold starts and warm invocations.
 */
export async function ensureDbConnected(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (!connectPromise) {
    const { mongodbUri } = loadApiEnv();
    connectPromise = mongoose
      .connect(mongodbUri, {
        serverSelectionTimeoutMS: 10_000,
      })
      .catch((err) => {
        connectPromise = null;
        throw err;
      });
  }

  return connectPromise;
}
