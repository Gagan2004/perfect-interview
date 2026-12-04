import { EventEmitter } from "node:events";
import { createHash } from "node:crypto";
import { waitUntil } from "@vercel/functions";
import {
  generateInterviewKit,
  LlmGateway,
  type ProgressEvent,
} from "@trao/core";
import { loadApiEnv } from "../config/env.js";
import { ensureDbConnected } from "../db.js";
import { CrawlCacheModel } from "../models/CrawlCache.js";
import { KitModel } from "../models/Kit.js";
import { buildInitialMeta } from "./builderState.js";

export interface KitStreamEvent {
  kitId: string;
  status: "queued" | "running" | "completed" | "failed";
  stage: string;
  percent: number;
  message: string;
  warnings?: string[];
  error?: { code: string; message: string } | null;
}

class KitEventHub extends EventEmitter {
  emitProgress(event: KitStreamEvent) {
    this.emit(`kit:${event.kitId}`, event);
  }
}

export const kitEventHub = new KitEventHub();
kitEventHub.setMaxListeners(100);

const sharedGateway = new LlmGateway();

// Simple bounded FIFO queue (concurrency = 1) to protect free-tier LLM rate limits
const pendingQueue: string[] = [];
let activeWorkers = 0;
const MAX_CONCURRENT_JOBS = 1;

function hashUrl(url: string): string {
  return createHash("sha256")
    .update(url.trim().replace(/\/+$/, "").toLowerCase())
    .digest("hex");
}

export function enqueueKitGeneration(kitId: string): void {
  pendingQueue.push(kitId);
  const promise = drainQueue();
  try {
    waitUntil(promise);
  } catch {
    // Non-serverless runtimes execute drainQueue asynchronously without waitUntil
  }
}

async function drainQueue(): Promise<void> {
  if (activeWorkers >= MAX_CONCURRENT_JOBS) return;
  const nextId = pendingQueue.shift();
  if (!nextId) return;

  activeWorkers++;
  try {
    await ensureDbConnected();
    await runKitJob(nextId);
  } finally {
    activeWorkers--;
    if (pendingQueue.length > 0) {
      await drainQueue();
    }
  }
}

async function runKitJob(kitId: string): Promise<void> {
  const doc = await KitModel.findById(kitId);
  if (!doc) return;

  const env = loadApiEnv();
  const urlHash = hashUrl(doc.input.company_url);

  doc.status = "running";
  doc.progress = {
    stage: "starting",
    percent: 5,
    message: "Starting research and generation pipeline...",
    history: [
      {
        stage: "starting",
        percent: 5,
        message: "Starting research and generation pipeline...",
        at: new Date().toISOString(),
      },
    ],
  };
  await doc.save();

  kitEventHub.emitProgress({
    kitId,
    status: "running",
    stage: "starting",
    percent: 5,
    message: doc.progress.message,
  });

  try {
    const cached = await CrawlCacheModel.findOne({ urlHash }).lean();

    const onProgress = (ev: ProgressEvent) => {
      const entry = {
        stage: ev.stage,
        percent: ev.percent,
        message: ev.message,
        at: new Date().toISOString(),
      };
      kitEventHub.emitProgress({
        kitId,
        status: "running",
        stage: ev.stage,
        percent: ev.percent,
        message: ev.message,
      });

      void KitModel.updateOne(
        { _id: kitId },
        {
          $set: {
            "progress.stage": ev.stage,
            "progress.percent": ev.percent,
            "progress.message": ev.message,
          },
          $push: { "progress.history": entry },
        }
      ).exec();
    };

    const result = await generateInterviewKit(
      {
        jd: doc.input.jd,
        company_url: doc.input.company_url,
        days: doc.input.days,
      },
      {
        llm: sharedGateway,
        allowPrivateHosts: env.allowLocalFetch,
        cachedCrawl: cached?.crawlResult,
        cachedDiscussion: cached?.discussionResult,
        onProgress,
      }
    );

    if (!cached && result.crawlResult.reachable) {
      await CrawlCacheModel.findOneAndUpdate(
        { urlHash },
        {
          urlHash,
          companyUrl: doc.input.company_url,
          crawlResult: result.crawlResult,
          discussionResult: result.discussionResult,
          createdAt: new Date(),
        },
        { upsert: true }
      );
    }

    const meta = buildInitialMeta(result.kit);
    await KitModel.updateOne(
      { _id: kitId },
      {
        $set: {
          status: "completed",
          kit: result.kit,
          meta,
          warnings: result.warnings,
          error: null,
          "progress.stage": "completed",
          "progress.percent": 100,
          "progress.message": "Interview prep kit ready.",
        },
      }
    );

    kitEventHub.emitProgress({
      kitId,
      status: "completed",
      stage: "completed",
      percent: 100,
      message: "Interview prep kit ready.",
      warnings: result.warnings,
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const match = rawMsg.match(/^([A-Z0-9_]+):\s*(.*)$/);
    const structuredError = {
      code: match ? match[1] : "GENERATION_FAILED",
      message: match ? match[2] || rawMsg : rawMsg,
    };

    await KitModel.updateOne(
      { _id: kitId },
      {
        $set: {
          status: "failed",
          error: structuredError,
          "progress.stage": "failed",
          "progress.message": structuredError.message,
        },
      }
    );

    kitEventHub.emitProgress({
      kitId,
      status: "failed",
      stage: "failed",
      percent: 0,
      message: structuredError.message,
      error: structuredError,
    });
  }
}
