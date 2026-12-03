"use client";

import React, { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Flame, Printer } from "lucide-react";
import type { KitBuilderMeta, KitData } from "@/lib/types";

interface WeakSpotItem {
  reqId: string;
  text: string;
  priority: "must" | "nice";
  reason: string;
  riskScore: number;
}

export function WeakSpotsAndPrintSection({
  kit,
  meta,
  onDrillWeakSpots,
}: {
  kit: KitData;
  meta: KitBuilderMeta | null;
  onDrillWeakSpots: () => void;
}) {
  const analysis = useMemo(() => {
    const uncoveredSet = new Set(kit.coverage.uncovered_requirement_ids);
    const weakSpots: WeakSpotItem[] = [];

    let totalWeight = 0;
    let earnedWeight = 0;

    for (const req of kit.role.requirements) {
      const weight = req.priority === "must" ? 2 : 1;
      totalWeight += weight;

      const linkedCards = kit.flashcards.filter((f) =>
        f.requirement_ids.includes(req.id)
      );
      const isUncovered = uncoveredSet.has(req.id);

      if (isUncovered) {
        weakSpots.push({
          reqId: req.id,
          text: req.text,
          priority: req.priority,
          reason: "No question covers this requirement yet",
          riskScore: req.priority === "must" ? 100 : 60,
        });
        continue;
      }

      if (linkedCards.length === 0) {
        earnedWeight += weight * 0.5;
        continue;
      }

      let cardScoreSum = 0;
      let unpracticed = 0;
      let lowConfidence = 0;

      for (const card of linkedCards) {
        const entry = meta?.practice[card.id];
        if (!entry) {
          unpracticed++;
          cardScoreSum += 0.25;
        } else if (entry.confidence === 1) {
          lowConfidence++;
          cardScoreSum += 0.35;
        } else if (entry.confidence === 2) {
          cardScoreSum += 0.7;
        } else {
          cardScoreSum += 1.0;
        }
      }

      const avg = cardScoreSum / linkedCards.length;
      earnedWeight += weight * avg;

      if (lowConfidence > 0) {
        weakSpots.push({
          reqId: req.id,
          text: req.text,
          priority: req.priority,
          reason: `${lowConfidence} flashcard(s) marked Needs Work`,
          riskScore: req.priority === "must" ? 90 : 50,
        });
      } else if (unpracticed === linkedCards.length) {
        weakSpots.push({
          reqId: req.id,
          text: req.text,
          priority: req.priority,
          reason: "Not yet practiced in Flashcards",
          riskScore: req.priority === "must" ? 70 : 35,
        });
      }

      const linkedQIds = kit.questions
        .filter((q) => q.requirement_ids.includes(req.id))
        .map((q) => q.id);
      const lowMock = linkedQIds.some((qId) => {
        const latest = meta?.mockAttempts?.[qId]?.[0];
        return latest && latest.score <= 2;
      });
      if (lowMock && !weakSpots.some((w) => w.reqId === req.id)) {
        weakSpots.push({
          reqId: req.id,
          text: req.text,
          priority: req.priority,
          reason: "Mock Coach answer scored 2/5 or lower",
          riskScore: req.priority === "must" ? 95 : 55,
        });
      }

      if (req.kind === "behavioural" && req.priority === "must") {
        const hasStory = (meta?.storyBank ?? []).some((s) =>
          s.requirement_ids.includes(req.id)
        );
        if (!hasStory && !weakSpots.some((w) => w.reqId === req.id)) {
          weakSpots.push({
            reqId: req.id,
            text: req.text,
            priority: req.priority,
            reason: "No STAR story mapped in Story Bank yet",
            riskScore: 65,
          });
        }
      }
    }

    const readinessScore =
      totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 100;

    weakSpots.sort((a, b) => b.riskScore - a.riskScore);
    return { readinessScore, weakSpots };
  }, [kit, meta]);

  return (
    <section className="space-y-6">
      <div className="no-print grid gap-4 md:grid-cols-3">
        <div className="surface-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Interview Readiness Score
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-ink">
              {analysis.readinessScore}%
            </span>
            <span className="text-xs text-muted">weighted by must-haves &amp; practice</span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-elevated">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                analysis.readinessScore >= 75
                  ? "bg-emerald-500"
                  : analysis.readinessScore >= 45
                  ? "bg-amber-500"
                  : "bg-rose-500"
              }`}
              style={{ width: `${analysis.readinessScore}%` }}
            />
          </div>
        </div>

        <div className="surface-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center md:col-span-2">
          <div>
            <h2 className="text-base font-semibold text-ink">Actionable Prep Tools</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Drill your lowest-confidence requirements or print a condensed 1-page interview
              cheat sheet for final review.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={onDrillWeakSpots}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700"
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
                  <p className="mt-1 text-sm text-ink">{ws.text}</p>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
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
          <h2 className="text-xl font-bold text-ink print:text-slate-900">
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
