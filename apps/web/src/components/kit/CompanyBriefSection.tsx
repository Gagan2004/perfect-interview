"use client";

import React, { useState } from "react";
import { AlertTriangle, ExternalLink, Loader2, Pin, PinOff, RefreshCw } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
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
  onRegenerate: (forcePinned?: boolean) => void;
}) {
  const briefMeta = meta?.companyBrief;
  const isPinned = briefMeta?.pinned ?? false;
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const handleRegenerateClick = () => {
    if (isPinned) {
      setConfirmOverwrite(true);
    } else {
      onRegenerate(false);
    }
  };

  return (
    <section className="space-y-5">
      {warnings.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            Honest Research Notes &amp; Gaps
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="surface-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-ink">Company Brief</h2>
            {briefMeta?.edited && (
              <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
                Edited
              </span>
            )}
            {isPinned && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                Pinned
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onTogglePin(!isPinned)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                isPinned
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                  : "border-strong bg-surface text-ink-secondary hover:bg-elevated hover:text-ink"
              }`}
            >
              {isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
              {isPinned ? "Unpin Brief" : "Pin Brief"}
            </button>

            <button
              type="button"
              disabled={regenerating}
              onClick={handleRegenerateClick}
              className="btn-secondary"
            >
              {regenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Regenerate Brief
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-5">
          <div>
            <label
              htmlFor="brief-summary"
              className="block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Executive Summary
            </label>
            <textarea
              id="brief-summary"
              rows={3}
              value={kit.company_brief.summary}
              onChange={(e) => onUpdateBrief({ summary: e.target.value })}
              className="input-field mt-1.5 leading-relaxed"
            />
          </div>

          <div>
            <label
              htmlFor="brief-what"
              className="block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              What They Do
            </label>
            <textarea
              id="brief-what"
              rows={3}
              value={kit.company_brief.what_they_do}
              onChange={(e) => onUpdateBrief({ what_they_do: e.target.value })}
              className="input-field mt-1.5 leading-relaxed"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="brief-hiring"
                className="block text-xs font-semibold uppercase tracking-wide text-muted"
              >
                Discovered Hiring Process
              </label>
              <textarea
                id="brief-hiring"
                rows={3}
                value={kit.company_brief.hiring_process ?? ""}
                onChange={(e) => onUpdateBrief({ hiring_process: e.target.value })}
                className="input-field mt-1.5 leading-relaxed"
              />
            </div>

            <div>
              <label
                htmlFor="brief-discussion"
                className="block text-xs font-semibold uppercase tracking-wide text-muted"
              >
                Public Interview Discussions
              </label>
              <textarea
                id="brief-discussion"
                rows={3}
                value={kit.company_brief.public_discussion ?? ""}
                onChange={(e) => onUpdateBrief({ public_discussion: e.target.value })}
                className="input-field mt-1.5 leading-relaxed"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Sources &amp; Crawled Pages ({kit.company_brief.sources.length})
            </p>
            {kit.company_brief.sources.length === 0 ? (
              <p className="mt-1.5 text-xs italic text-muted">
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
                    className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-elevated px-3 py-1 text-xs text-ink-secondary transition hover:border-accent hover:text-accent"
                  >
                    <span className="max-w-xs truncate">{src}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOverwrite}
        title="Overwrite pinned company brief?"
        description="You pinned this company brief to protect your edits. Regenerating will re-crawl the company site and replace the current brief text."
        confirmLabel="Regenerate Brief"
        onConfirm={() => {
          setConfirmOverwrite(false);
          onRegenerate(true);
        }}
        onCancel={() => setConfirmOverwrite(false)}
      />
    </section>
  );
}
