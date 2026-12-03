"use client";

import React from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { KitData } from "@/lib/types";

export function RoleRequirementsSection({ kit }: { kit: KitData }) {
  const uncoveredSet = new Set(kit.coverage.uncovered_requirement_ids);

  const coveringMap = new Map<string, string[]>();
  for (const q of kit.questions) {
    for (const rId of q.requirement_ids) {
      const list = coveringMap.get(rId) ?? [];
      list.push(q.id);
      coveringMap.set(rId, list);
    }
  }

  return (
    <section className="space-y-5">
      <div className="surface-card p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-subtle pb-4">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
              {kit.role.title}
            </h2>
            <p className="mt-1 text-[15px] text-ink-secondary">
              Seniority: <span className="font-semibold text-ink">{kit.role.seniority}</span> ·
              Location: <span className="font-semibold text-ink">{kit.source.location}</span>
            </p>
          </div>
          <span className="rounded-full bg-elevated px-3 py-1 font-mono text-xs font-semibold text-ink-secondary">
            Coverage passes: {kit.coverage.passes}
          </span>
        </div>

        {kit.role.responsibilities.length > 0 && (
          <div className="mt-5">
            <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-muted">
              Key Responsibilities
            </h3>
            <ul className="mt-2.5 list-disc space-y-2 pl-5 text-base leading-relaxed text-ink-secondary">
              {kit.role.responsibilities.map((resp, idx) => (
                <li key={idx}>{resp}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6">
          <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-muted">
            Extracted Requirements ({kit.role.requirements.length})
          </h3>
          <div className="mt-3 space-y-3">
            {kit.role.requirements.map((req) => {
              const qIds = coveringMap.get(req.id) ?? [];
              const isUncovered = uncoveredSet.has(req.id) || qIds.length === 0;

              return (
                <div
                  key={req.id}
                  className="surface-inset flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-muted">
                        {req.id}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                          req.priority === "must"
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            : "bg-elevated text-ink-secondary border border-subtle"
                        }`}
                      >
                        {req.priority}
                      </span>
                      <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
                        {req.kind}
                      </span>
                    </div>
                    <p className="text-base leading-relaxed text-ink">{req.text}</p>
                  </div>

                  <div className="shrink-0">
                    {isUncovered ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
                        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Uncovered
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {qIds.length} Q{qIds.length > 1 ? "s" : ""} ({qIds.join(", ")})
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
