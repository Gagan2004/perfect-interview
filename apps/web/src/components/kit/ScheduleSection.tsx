"use client";

import React, { useState } from "react";
import { Calendar, Clock, RefreshCw } from "lucide-react";
import type { KitData } from "@/lib/types";

export function ScheduleSection({
  kit,
  regenerating,
  onReallocateDays,
}: {
  kit: KitData;
  regenerating: boolean;
  onReallocateDays: (days: number) => void;
}) {
  const [daysInput, setDaysInput] = useState(kit.schedule.days_available);
  const [expandedQ, setExpandedQ] = useState<string | null>(null);

  const qMap = new Map(kit.questions.map((q) => [q.id, q]));

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            {kit.schedule.days_available}-Day Preparation Schedule
          </h2>
          <p className="text-xs text-slate-500">
            Deterministically allocated: higher-priority must-have and harder questions are front-loaded.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="schedule-days" className="text-xs font-medium text-slate-700">
            Days:
          </label>
          <input
            id="schedule-days"
            type="number"
            min={1}
            max={60}
            value={daysInput}
            onChange={(e) => setDaysInput(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
            className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          />
          <button
            type="button"
            disabled={regenerating}
            onClick={() => onReallocateDays(daysInput)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`} />
            Reallocate Schedule
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {kit.schedule.days.map((day) => (
          <div
            key={day.day}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                  <Calendar className="h-3.5 w-3.5" />
                  Day {day.day}
                </span>
                <h3 className="text-sm font-semibold text-slate-900">{day.focus}</h3>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {day.minutes} min
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {day.question_ids.map((qId) => {
                const q = qMap.get(qId);
                const key = `${day.day}-${qId}`;
                const isExpanded = expandedQ === key;

                return (
                  <button
                    key={qId}
                    type="button"
                    onClick={() => setExpandedQ(isExpanded ? null : key)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      isExpanded
                        ? "border-indigo-500 bg-indigo-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300"
                    }`}
                  >
                    <span className="font-mono">{qId}</span>
                    {q && <span className="ml-1 opacity-75">({q.category})</span>}
                  </button>
                );
              })}
            </div>

            {day.study_tasks && day.study_tasks.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-slate-600">
                {day.study_tasks.map((task, idx) => (
                  <li key={idx}>{task}</li>
                ))}
              </ul>
            )}

            {expandedQ?.startsWith(`${day.day}-`) && (() => {
              const qId = expandedQ.slice(`${day.day}-`.length);
              const q = qMap.get(qId);
              if (!q) return null;
              return (
                <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 text-xs">
                  <p className="font-semibold text-slate-900">{q.prompt}</p>
                  <p className="mt-1 text-slate-600">{q.answer_outline}</p>
                </div>
              );
            })()}
          </div>
        ))}
      </div>
    </section>
  );
}
