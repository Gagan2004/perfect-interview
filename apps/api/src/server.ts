import { createApp } from "./app.js";
import { loadApiEnv } from "./config/env.js";
import { ensureDbConnected } from "./db.js";

async function start() {
  const env = loadApiEnv();

  await ensureDbConnected();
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
