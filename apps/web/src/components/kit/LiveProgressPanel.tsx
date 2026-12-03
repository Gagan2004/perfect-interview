"use client";

import React, { useEffect } from "react";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
import { getStreamUrl } from "@/lib/api";
import type { KitDocument } from "@/lib/types";

const ORDERED_STAGES = [
  { id: "extracting_jd", label: "Extract role & requirements" },
  { id: "crawling_site", label: "Crawl & rank company site" },
  { id: "searching_discussions", label: "Search public interview signals" },
  { id: "synthesizing_brief", label: "Synthesize company brief" },
  { id: "generating_questions", label: "Generate categorized questions" },
  { id: "checking_coverage", label: "Verify coverage & close gaps" },
  { id: "generating_flashcards", label: "Create flashcards & playbook" },
  { id: "allocating_schedule", label: "Allocate deterministic schedule" },
  { id: "validating_kit", label: "Validate structure & integrity" },
];

export function LiveProgressPanel({
  kitDoc,
  onRefresh,
  onRetryNew,
}: {
  kitDoc: KitDocument;
  onRefresh: () => Promise<void>;
  onRetryNew: () => void;
}) {
  useEffect(() => {
    if (kitDoc.status === "completed" || kitDoc.status === "failed") return;

    let closed = false;
    const es = new EventSource(getStreamUrl(kitDoc._id), { withCredentials: true });

    es.onmessage = () => {
      if (!closed) void onRefresh();
    };
    es.onerror = () => {
      es.close();
    };

    const poll = setInterval(() => {
      if (!closed) void onRefresh();
    }, 3000);

    return () => {
      closed = true;
      es.close();
      clearInterval(poll);
    };
  }, [kitDoc._id, kitDoc.status, onRefresh]);

  if (kitDoc.status === "failed") {
    return (
      <div className="surface-card mx-auto max-w-2xl border-rose-500/30 p-6">
        <div className="flex items-start gap-3">
          <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-500" aria-hidden="true" />
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-ink">Kit generation failed</h2>
            <p className="text-sm text-rose-600 dark:text-rose-400">
              {kitDoc.error?.message || "An unexpected error interrupted generation."}
            </p>
            {kitDoc.error?.code && (
              <p className="font-mono text-xs text-muted">
                Error code: {kitDoc.error.code}
              </p>
            )}
            <div className="pt-2">
              <button type="button" onClick={onRetryNew} className="btn-primary">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try creating a new kit
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const currentIdx = ORDERED_STAGES.findIndex((s) => s.id === kitDoc.progress.stage);

  return (
    <div className="surface-card mx-auto max-w-2xl p-6">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-ink">
            Researching &amp; Building Your Prep Kit
          </h1>
          <p className="truncate text-sm text-muted">{kitDoc.input.company_url}</p>
        </div>
        <span className="shrink-0 rounded-full bg-accent-soft px-3 py-1 text-sm font-bold text-accent">
          {kitDoc.progress.percent}%
        </span>
      </div>

      <div
        className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-elevated"
        role="progressbar"
        aria-valuenow={kitDoc.progress.percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-accent transition-all duration-500"
          style={{ width: `${Math.max(4, kitDoc.progress.percent)}%` }}
        />
      </div>

      <p className="mt-3 flex items-center gap-2 text-sm font-medium text-accent">
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
        <span>{kitDoc.progress.message}</span>
      </p>

      <ol className="mt-6 space-y-2">
        {ORDERED_STAGES.map((stage, idx) => {
          const isDone = currentIdx > idx || kitDoc.progress.percent >= 100;
          const isActive = currentIdx === idx;

          return (
            <li
              key={stage.id}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition ${
                isActive
                  ? "bg-accent-soft font-semibold text-accent"
                  : isDone
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-muted"
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
              ) : isActive ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" aria-hidden="true" />
              ) : (
                <span className="h-4 w-4 shrink-0 rounded-full border border-strong" aria-hidden="true" />
              )}
              <span>{stage.label}</span>
            </li>
          );
        })}
      </ol>

      {kitDoc.warnings.length > 0 && (
        <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            Research notices
          </div>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {kitDoc.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
