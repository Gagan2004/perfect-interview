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
  { id: "generating_flashcards", label: "Create active-recall flashcards" },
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
      if (!closed) {
        void onRefresh();
      }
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
      <div className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-slate-900">
              Kit generation failed
            </h2>
            <p className="text-sm text-red-700">
              {kitDoc.error?.message || "An unexpected error interrupted generation."}
            </p>
            {kitDoc.error?.code && (
              <p className="font-mono text-xs text-slate-500">
                Error code: {kitDoc.error.code}
              </p>
            )}
            <div className="pt-2">
              <button
                type="button"
                onClick={onRetryNew}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <RefreshCw className="h-4 w-4" />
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
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">
            Researching &amp; Building Your Prep Kit
          </h1>
          <p className="text-sm text-slate-500">{kitDoc.input.company_url}</p>
        </div>
        <span className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-semibold text-indigo-700">
          {kitDoc.progress.percent}%
        </span>
      </div>

      <div
        className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuenow={kitDoc.progress.percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-indigo-600 transition-all duration-500"
          style={{ width: `${Math.max(4, kitDoc.progress.percent)}%` }}
        />
      </div>

      <p className="mt-3 flex items-center gap-2 text-sm font-medium text-indigo-700">
        <Loader2 className="h-4 w-4 animate-spin shrink-0" />
        <span>{kitDoc.progress.message}</span>
      </p>

      <ol className="mt-6 space-y-2.5">
        {ORDERED_STAGES.map((stage, idx) => {
          const isDone = currentIdx > idx || kitDoc.progress.percent >= 100;
          const isActive = currentIdx === idx;

          return (
            <li
              key={stage.id}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                isActive
                  ? "bg-indigo-50/70 font-medium text-indigo-900"
                  : isDone
                  ? "text-emerald-800"
                  : "text-slate-400"
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : isActive ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600" />
              ) : (
                <span className="h-4 w-4 shrink-0 rounded-full border border-slate-300" />
              )}
              <span>{stage.label}</span>
            </li>
          );
        })}
      </ol>

      {kitDoc.warnings.length > 0 && (
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertCircle className="h-4 w-4" />
            Research notices
          </div>
          <ul className="mt-1 list-disc pl-5 space-y-0.5">
            {kitDoc.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
