"use client";

import React, { useEffect, useState } from "react";
import { Calendar, CheckSquare, Clock, RefreshCw, Square } from "lucide-react";
import type { KitData } from "@/lib/types";

export function ScheduleSection({
  kitId,
  kit,
  regenerating,
  onReallocateDays,
}: {
  kitId: string;
  kit: KitData;
  regenerating: boolean;
  onReallocateDays: (days: number) => void;
}) {
  const [daysInput, setDaysInput] = useState(kit.schedule.days_available);
  const [expandedQ, setExpandedQ] = useState<string | null>(null);
  const [completedTasks, setCompletedTasks] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setDaysInput(kit.schedule.days_available);
  }, [kit.schedule.days_available]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`trao_schedule_tasks_${kitId}`);
      if (saved) setCompletedTasks(JSON.parse(saved) as Record<string, boolean>);
    } catch {
      // Ignore storage error
    }
  }, [kitId]);

  const toggleTask = (taskKey: string) => {
    setCompletedTasks((prev) => {
      const next = { ...prev, [taskKey]: !prev[taskKey] };
      try {
        window.localStorage.setItem(`trao_schedule_tasks_${kitId}`, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const qMap = new Map(kit.questions.map((q) => [q.id, q]));

  return (
    <section className="space-y-5">
      <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            {kit.schedule.days_available}-Day Preparation Schedule
          </h2>
          <p className="text-xs text-muted">
            Deterministically allocated: higher-priority must-have and harder questions are front-loaded.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="schedule-days" className="text-xs font-medium text-ink-secondary">
            Days:
          </label>
          <input
            id="schedule-days"
            type="number"
            min={1}
            max={60}
            value={daysInput}
            onChange={(e) => setDaysInput(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
            className="input-field w-20 py-1.5 text-center"
          />
          <button
            type="button"
            disabled={regenerating}
            onClick={() => onReallocateDays(daysInput)}
            className="btn-primary min-h-[40px] px-3.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`} aria-hidden="true" />
            Reallocate Schedule
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {kit.schedule.days.map((day) => (
          <div key={day.day} className="surface-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 border-b border-subtle pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  Day {day.day}
                </span>
                <h3 className="truncate font-display text-base font-semibold text-ink">{day.focus}</h3>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {day.minutes} min
              </span>
            </div>

            {day.study_tasks && day.study_tasks.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {day.study_tasks.map((task, idx) => {
                  const key = `${day.day}-${idx}`;
                  const done = Boolean(completedTasks[key]);
                  return (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={() => toggleTask(key)}
                        className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[15px] leading-relaxed transition hover:bg-elevated ${
                          done ? "text-muted line-through" : "text-ink-secondary"
                        }`}
                      >
                        {done ? (
                          <CheckSquare className="mt-1 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                        ) : (
                          <Square className="mt-1 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                        )}
                        <span>{task}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {day.question_ids.map((qId) => {
                const q = qMap.get(qId);
                const key = `${day.day}-${qId}`;
                const isExpanded = expandedQ === key;

                return (
                  <button
                    key={qId}
                    type="button"
                    onClick={() => setExpandedQ(isExpanded ? null : key)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      isExpanded
                        ? "border-accent-solid bg-accent-solid text-white"
                        : "border-subtle bg-elevated text-ink-secondary hover:border-accent"
                    }`}
                  >
                    <span className="font-mono">{qId}</span>
                    {q && <span className="ml-1 opacity-80">({q.category})</span>}
                  </button>
                );
              })}
            </div>

            {expandedQ?.startsWith(`${day.day}-`) && (() => {
              const qId = expandedQ.slice(`${day.day}-`.length);
              const q = qMap.get(qId);
              if (!q) return null;
              return (
                <div className="mt-3 rounded-xl border border-accent/25 bg-accent-soft/50 p-4 text-sm">
                  <p className="font-semibold text-ink">{q.prompt}</p>
                  <p className="mt-1.5 leading-relaxed text-ink-secondary">{q.answer_outline}</p>
                </div>
              );
            })()}
          </div>
        ))}
      </div>
    </section>
  );
}
