"use client";

import React from "react";
import { AlertTriangle, ExternalLink, Loader2, Pin, PinOff, RefreshCw } from "lucide-react";
import type { KitBuilderMeta, KitData } from "@/lib/types";

export function CompanyBriefSection({
  kit,
  meta,
  warnings,
  regenerating,
  onUpdateBrief,
  onTogglePin,
  onRegenerate,
}: {
  kit: KitData;
  meta: KitBuilderMeta | null;
  warnings: string[];
  regenerating: boolean;
  onUpdateBrief: (patch: Partial<KitData["company_brief"]>) => void;
  onTogglePin: (pinned: boolean) => void;
  onRegenerate: () => void;
}) {
  const briefMeta = meta?.companyBrief;
  const isPinned = briefMeta?.pinned ?? false;

  return (
    <section className="space-y-5">
      {warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            Honest Research Notes &amp; Gaps
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">Company Brief</h2>
            {briefMeta?.edited && (
              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
                Edited
              </span>
            )}
            {isPinned && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                Pinned
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onTogglePin(!isPinned)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                isPinned
                  ? "border-amber-300 bg-amber-50 text-amber-800"
                  : "border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
              {isPinned ? "Unpin Brief" : "Pin Brief"}
            </button>

            <button
              type="button"
              disabled={regenerating}
              onClick={onRegenerate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {regenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Regenerate Brief
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-5">
          <div>
            <label htmlFor="brief-summary" className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Executive Summary
            </label>
            <textarea
              id="brief-summary"
              rows={3}
              value={kit.company_brief.summary}
              onChange={(e) => onUpdateBrief({ summary: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-200 p-3 text-sm leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label htmlFor="brief-what" className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              What They Do
            </label>
            <textarea
              id="brief-what"
              rows={3}
              value={kit.company_brief.what_they_do}
              onChange={(e) => onUpdateBrief({ what_they_do: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-200 p-3 text-sm leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="brief-hiring" className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Discovered Hiring Process
              </label>
              <textarea
                id="brief-hiring"
                rows={3}
                value={kit.company_brief.hiring_process ?? ""}
                onChange={(e) => onUpdateBrief({ hiring_process: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-slate-200 p-3 text-sm leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label htmlFor="brief-discussion" className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Public Interview Discussions
              </label>
              <textarea
                id="brief-discussion"
                rows={3}
                value={kit.company_brief.public_discussion ?? ""}
                onChange={(e) => onUpdateBrief({ public_discussion: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-slate-200 p-3 text-sm leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Sources &amp; Crawled Pages ({kit.company_brief.sources.length})
            </p>
            {kit.company_brief.sources.length === 0 ? (
              <p className="mt-1 text-xs italic text-slate-500">
                No external pages could be retrieved for this company.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {kit.company_brief.sources.map((src) => (
                  <a
                    key={src}
                    href={src}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                  >
                    <span className="max-w-xs truncate">{src}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
