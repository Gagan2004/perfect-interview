import mongoose from "mongoose";
import { createApp } from "./app.js";
import { loadApiEnv } from "./config/env.js";

async function start() {
  const env = loadApiEnv();

  await mongoose.connect(env.mongodbUri);
  console.log("[api] Connected to MongoDB");

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[api] Listening on http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error("[api] Failed to start:", err);
  process.exit(1);
});
