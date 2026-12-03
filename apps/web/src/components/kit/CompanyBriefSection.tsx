"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Globe,
  Loader2,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import type { KitBuilderMeta, KitData } from "@/lib/types";

function formatDomainLabel(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const path = u.pathname === "/" ? "" : u.pathname.replace(/\/$/, "");
    return `${u.hostname.replace(/^www\./, "")}${path.slice(0, 28)}${
      path.length > 28 ? "…" : ""
    }`;
  } catch {
    return rawUrl.slice(0, 36);
  }
}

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
  const [editing, setEditing] = useState(false);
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
            Research Notes &amp; Gaps
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="surface-card p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-subtle pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                Company Dossier
              </span>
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
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {kit.source.company}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className={`btn-secondary ${
                editing ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : ""
              }`}
            >
              {editing ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Done Editing
                </>
              ) : (
                <>
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Brief
                </>
              )}
            </button>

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
              {isPinned ? "Unpin" : "Pin"}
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
              Regenerate
            </button>
          </div>
        </div>

        {editing ? (
          <div className="mt-6 grid gap-5">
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
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Editorial Reading Layout */}
            <div>
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
                Executive Summary
              </h3>
              <p className="mt-2 max-w-3xl text-base leading-relaxed text-ink">
                {kit.company_brief.summary}
              </p>
            </div>

            <div className="grid gap-6 border-t border-subtle pt-6 md:grid-cols-2">
              <div className="space-y-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
                  Product &amp; Business Model
                </h3>
                <p className="text-[15px] leading-relaxed text-ink-secondary">
                  {kit.company_brief.what_they_do}
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
                  Hiring Process &amp; Signals
                </h3>
                <p className="text-[15px] leading-relaxed text-ink-secondary">
                  {kit.company_brief.hiring_process ||
                    "No hiring process details discovered on the company website."}
                </p>
                {kit.company_brief.public_discussion && (
                  <p className="surface-inset mt-2 p-3 text-sm leading-relaxed text-muted">
                    <span className="font-semibold text-ink-secondary">Public Chatter: </span>
                    {kit.company_brief.public_discussion}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 border-t border-subtle pt-5">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
            Verified Sources ({kit.company_brief.sources.length})
          </p>
          {kit.company_brief.sources.length === 0 ? (
            <p className="mt-1.5 text-sm italic text-muted">
              No external pages could be retrieved for this company.
            </p>
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {kit.company_brief.sources.map((src) => (
                <a
                  key={src}
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-elevated px-3 py-1 text-xs text-ink-secondary transition hover:border-accent hover:text-accent"
                >
                  <Globe className="h-3 w-3 shrink-0 text-muted" aria-hidden="true" />
                  <span>{formatDomainLabel(src)}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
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
