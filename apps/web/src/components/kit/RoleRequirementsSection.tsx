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
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{kit.role.title}</h2>
            <p className="text-sm text-slate-600">
              Seniority: <span className="font-medium text-slate-800">{kit.role.seniority}</span> ·
              Location: <span className="font-medium text-slate-800">{kit.source.location}</span>
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
            Coverage passes: {kit.coverage.passes}
          </span>
        </div>

        {kit.role.responsibilities.length > 0 && (
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Key Responsibilities
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
              {kit.role.responsibilities.map((resp, idx) => (
                <li key={idx}>{resp}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Extracted Requirements ({kit.role.requirements.length})
          </h3>
          <div className="mt-3 space-y-2.5">
            {kit.role.requirements.map((req) => {
              const qIds = coveringMap.get(req.id) ?? [];
              const isUncovered = uncoveredSet.has(req.id) || qIds.length === 0;

              return (
                <div
                  key={req.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {req.id}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold uppercase ${
                          req.priority === "must"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {req.priority}
                      </span>
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                        {req.kind}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800">{req.text}</p>
                  </div>

                  <div className="shrink-0">
                    {isUncovered ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
                        <AlertCircle className="h-3.5 w-3.5" />
                        Uncovered
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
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
