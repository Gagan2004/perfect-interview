"use client";

import React, { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Flame, Printer } from "lucide-react";
import { ReadinessRing } from "@/components/ReadinessRing";
import { computeKitReadiness } from "@/lib/readiness";
import type { KitBuilderMeta, KitData } from "@/lib/types";

export function WeakSpotsAndPrintSection({
  kit,
  meta,
  onDrillWeakSpots,
}: {
  kit: KitData;
  meta: KitBuilderMeta | null;
  onDrillWeakSpots: () => void;
}) {
  const analysis = useMemo(() => computeKitReadiness(kit, meta), [kit, meta]);

  return (
    <section className="space-y-6">
      <div className="no-print grid gap-4 md:grid-cols-3">
        <div className="surface-card flex items-center gap-4 p-5">
          <ReadinessRing percent={analysis.readinessScore} size={64} strokeWidth={5} />
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-wide text-muted">
              Readiness Score
            </p>
            <p className="mt-0.5 text-sm text-ink-secondary">
              Weighted by must-haves, flashcards &amp; mock scores
            </p>
          </div>
        </div>

        <div className="surface-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center md:col-span-2">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">
              Actionable Prep Tools
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              Drill your lowest-confidence requirements or print a condensed 1-page interview
              cheat sheet for final review.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={onDrillWeakSpots}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700"
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              Drill Weak Spots
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-secondary min-h-[44px] px-4"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print 1-Page Cheat Sheet
            </button>
          </div>
        </div>
      </div>

      <div className="no-print surface-card p-6">
        <h3 className="text-base font-semibold text-ink">
          Ranked Weak Spots ({analysis.weakSpots.length})
        </h3>
        {analysis.weakSpots.length === 0 ? (
          <p className="mt-3 inline-flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Every requirement is covered and practiced with strong confidence!
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {analysis.weakSpots.map((ws) => (
              <div
                key={ws.reqId}
                className="surface-inset flex flex-col justify-between gap-2 p-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-muted">
                      {ws.reqId}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        ws.priority === "must"
                          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          : "bg-surface text-ink-secondary border border-subtle"
                      }`}
                    >
                      {ws.priority}
                    </span>
                  </div>
                  <p className="mt-1 text-[15px] text-ink">{ws.text}</p>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden="true" />
                  {ws.reason}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Printable 1-Page Cheat Sheet (always white background in print mode) */}
      <div className="surface-card p-6 print:border-0 print:bg-white print:p-0 print:text-slate-900 print:shadow-none">
        <div className="border-b border-subtle pb-3 print:border-slate-200">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-accent print:text-indigo-700">
            1-Page Interview Cheat Sheet
          </p>
          <h2 className="font-display text-xl font-bold tracking-tight text-ink print:text-slate-900">
            {kit.role.title} — {kit.source.company}
          </h2>
          <p className="text-xs text-muted print:text-slate-600">
            {kit.role.seniority} · {kit.source.location} · {kit.schedule.days_available}-Day Plan
          </p>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="print-break-inside-avoid">
            <h3 className="text-xs font-bold uppercase tracking-wide text-ink-secondary print:text-slate-700">
              Company Brief
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary print:text-slate-700">
              {kit.company_brief.summary}
            </p>
            {kit.company_brief.hiring_process && (
              <p className="mt-2 text-xs text-muted print:text-slate-600">
                <span className="font-semibold text-ink print:text-slate-800">
                  Hiring Process:
                </span>{" "}
                {kit.company_brief.hiring_process}
              </p>
            )}
          </div>

          <div className="print-break-inside-avoid">
            <h3 className="text-xs font-bold uppercase tracking-wide text-ink-secondary print:text-slate-700">
              Must-Have Checklist
            </h3>
            <ul className="mt-1 space-y-1 text-xs text-ink-secondary print:text-slate-700">
              {kit.role.requirements
                .filter((r) => r.priority === "must")
                .map((r) => (
                  <li key={r.id}>
                    <span className="font-mono font-semibold text-muted print:text-slate-500">
                      [{r.id}]
                    </span>{" "}
                    {r.text}
                  </li>
                ))}
            </ul>
          </div>
        </div>

        <div className="mt-4 print-break-inside-avoid">
          <h3 className="text-xs font-bold uppercase tracking-wide text-ink-secondary print:text-slate-700">
            Top Priority Questions
          </h3>
          <ol className="mt-1.5 space-y-1.5 text-xs text-ink-secondary print:text-slate-700">
            {kit.questions.slice(0, 6).map((q) => (
              <li key={q.id}>
                <span className="font-semibold text-ink print:text-slate-900">
                  [{q.category}] {q.prompt}
                </span>
                <span className="block text-muted print:text-slate-500">
                  {q.answer_outline}
                </span>
              </li>
            ))}
          </ol>
        </div>

        {kit.playbook && kit.playbook.questions_to_ask.length > 0 && (
          <div className="mt-4 print-break-inside-avoid">
            <h3 className="text-xs font-bold uppercase tracking-wide text-ink-secondary print:text-slate-700">
              Questions to Ask the Interviewer
            </h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink-secondary print:text-slate-700">
              {kit.playbook.questions_to_ask.slice(0, 4).map((qa, i) => (
                <li key={i}>
                  <span className="font-semibold text-ink print:text-slate-900">
                    [{qa.target}]
                  </span>{" "}
                  {qa.question}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
