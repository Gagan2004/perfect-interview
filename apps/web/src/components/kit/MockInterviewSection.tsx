"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
} from "lucide-react";
import type { KitBuilderMeta, KitData, MockAttemptEntry } from "@/lib/types";

export function MockInterviewSection({
  kit,
  meta,
  selectedQuestionId,
  onSelectQuestion,
  onSubmitAnswer,
}: {
  kit: KitData;
  meta: KitBuilderMeta | null;
  selectedQuestionId: string | null;
  onSelectQuestion: (qId: string) => void;
  onSubmitAnswer: (payload: {
    questionId: string;
    answer: string;
    followUpQuestion?: string;
    followUpAnswer?: string;
  }) => Promise<MockAttemptEntry>;
}) {
  const activeQuestion =
    kit.questions.find((q) => q.id === selectedQuestionId) ?? kit.questions[0] ?? null;

  const [answer, setAnswer] = useState("");
  const [followUpAnswer, setFollowUpAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestFeedback, setLatestFeedback] = useState<MockAttemptEntry | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerActive, setTimerActive] = useState(false);

  useEffect(() => {
    setLatestFeedback(
      activeQuestion ? meta?.mockAttempts?.[activeQuestion.id]?.[0] ?? null : null
    );
    setFollowUpAnswer("");
    setError(null);
  }, [activeQuestion?.id, meta?.mockAttempts]);

  useEffect(() => {
    if (!timerActive) return;
    const t = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [timerActive]);

  if (!activeQuestion) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
        No questions available yet.
      </div>
    );
  }

  const handleEvaluate = async (withFollowUp: boolean) => {
    setError(null);
    setSubmitting(true);
    try {
      const entry = await onSubmitAnswer({
        questionId: activeQuestion.id,
        answer: withFollowUp && latestFeedback ? latestFeedback.answer : answer,
        ...(withFollowUp && latestFeedback
          ? {
              followUpQuestion: latestFeedback.nextFollowUp,
              followUpAnswer,
            }
          : {}),
      });
      setLatestFeedback(entry);
      if (withFollowUp) {
        setFollowUpAnswer("");
      }
      setTimerActive(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to evaluate response.");
    } finally {
      setSubmitting(false);
    }
  };

  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const secs = String(elapsedSeconds % 60).padStart(2, "0");

  return (
    <section className="grid gap-5 lg:grid-cols-3">
      {/* Question Selector Sidebar */}
      <aside className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-1">
        <h2 className="text-sm font-semibold text-slate-900">
          Select Question to Practice
        </h2>
        <p className="text-xs text-slate-500">
          Write a real answer and receive rubric scoring + a dynamic follow-up probe.
        </p>
        <div className="mt-3 max-h-[540px] space-y-2 overflow-y-auto pr-1">
          {kit.questions.map((q) => {
            const attempts = meta?.mockAttempts?.[q.id] ?? [];
            const bestScore = attempts.reduce((m, a) => Math.max(m, a.score), 0);
            const active = q.id === activeQuestion.id;

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  onSelectQuestion(q.id);
                  setAnswer("");
                  setElapsedSeconds(0);
                  setTimerActive(false);
                }}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  active
                    ? "border-indigo-500 bg-indigo-50/70"
                    : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-semibold text-slate-600">
                    {q.id} · {q.category}
                  </span>
                  {bestScore > 0 ? (
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        bestScore >= 4
                          ? "bg-emerald-100 text-emerald-800"
                          : bestScore === 3
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      Best: {bestScore}/5
                    </span>
                  ) : (
                    <span className="text-slate-400">Unattempted</span>
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-xs font-medium text-slate-800">
                  {q.prompt}
                </p>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Active Mock Coach Workspace */}
      <div className="space-y-4 lg:col-span-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {activeQuestion.category}
              </span>
              {activeQuestion.drill_type && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {activeQuestion.drill_type}
                </span>
              )}
              <span className="text-xs text-slate-500">
                Difficulty {activeQuestion.difficulty}/3
              </span>
            </div>

            <button
              type="button"
              onClick={() => setTimerActive((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-mono text-slate-700 hover:bg-slate-50"
            >
              <Clock className="h-3.5 w-3.5 text-indigo-600" />
              {mins}:{secs} {timerActive ? "(Pause)" : "(Start Timer)"}
            </button>
          </div>

          <h3 className="mt-4 text-base font-semibold leading-snug text-slate-900">
            {activeQuestion.prompt}
          </h3>

          {activeQuestion.code_snippet && (
            <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
              <code>{activeQuestion.code_snippet}</code>
            </pre>
          )}

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-4 space-y-2">
            <label htmlFor="mock-answer" className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Your Response (STAR bullets, architecture trade-offs, or code fix)
            </label>
            <textarea
              id="mock-answer"
              rows={7}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Write how you would answer this in a real interview..."
              className="w-full rounded-xl border border-slate-300 p-3 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div className="mt-3 flex justify-end">
            <button
              type="button"
              disabled={submitting || answer.trim().length < 10}
              onClick={() => void handleEvaluate(false)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Evaluating against rubric...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Submit for Interviewer Feedback
                </>
              )}
            </button>
          </div>
        </div>

        {latestFeedback && (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    latestFeedback.score >= 4
                      ? "bg-emerald-100 text-emerald-800"
                      : latestFeedback.score === 3
                      ? "bg-amber-100 text-amber-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  Score: {latestFeedback.score}/5 — {latestFeedback.verdict}
                </span>
              </div>
              <span className="text-xs text-slate-400">
                {new Date(latestFeedback.createdAt).toLocaleString()}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Strengths Observed
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {latestFeedback.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Missing Signals / Gaps
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {latestFeedback.gaps.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Coaching Tip: </span>
              {latestFeedback.modelTip}
            </div>

            {/* Dynamic Turn-2 Follow-Up Probe */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-800">
                <MessageSquare className="h-3.5 w-3.5" />
                Interviewer Follow-Up Probe
              </p>
              <p className="mt-1.5 text-sm font-medium text-slate-900">
                {latestFeedback.nextFollowUp}
              </p>
              <textarea
                rows={3}
                value={followUpAnswer}
                onChange={(e) => setFollowUpAnswer(e.target.value)}
                placeholder="Respond to the follow-up probe..."
                className="mt-2.5 w-full rounded-lg border border-indigo-200 bg-white p-2.5 text-sm"
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  disabled={submitting || followUpAnswer.trim().length < 5}
                  onClick={() => void handleEvaluate(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Submit Follow-Up Answer
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
