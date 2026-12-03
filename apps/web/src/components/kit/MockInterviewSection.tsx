"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Send,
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
  }, [activeQuestion, meta?.mockAttempts]);

  useEffect(() => {
    if (!timerActive) return;
    const t = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [timerActive]);

  if (!activeQuestion) {
    return (
      <div className="surface-card border-dashed p-8 text-center text-sm text-muted">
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
      <aside className="surface-card space-y-2 p-4 lg:col-span-1">
        <h2 className="text-sm font-semibold text-ink">Select Question to Practice</h2>
        <p className="text-xs text-muted">
          Draft a real answer for rubric scoring and a dynamic follow-up probe.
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
                    ? "border-accent bg-accent-soft"
                    : "border-subtle bg-elevated/50 hover:border-strong"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-semibold text-ink-secondary">
                    {q.id} · {q.category}
                  </span>
                  {bestScore > 0 ? (
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        bestScore >= 4
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : bestScore === 3
                          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      Best: {bestScore}/5
                    </span>
                  ) : (
                    <span className="text-muted">Unattempted</span>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 text-sm font-medium text-ink">
                  {q.prompt}
                </p>
              </button>
            );
          })}
        </div>
      </aside>

      <div className="space-y-4 lg:col-span-2">
        <div className="surface-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
                {activeQuestion.category}
              </span>
              {activeQuestion.drill_type && (
                <span className="rounded-full bg-elevated px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                  {activeQuestion.drill_type}
                </span>
              )}
              <span className="text-xs text-muted">
                Difficulty {activeQuestion.difficulty}/3
              </span>
            </div>

            <button
              type="button"
              onClick={() => setTimerActive((v) => !v)}
              className="btn-secondary font-mono"
            >
              <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              {mins}:{secs} {timerActive ? "(Pause)" : "(Start Timer)"}
            </button>
          </div>

          <h3 className="mt-4 font-display text-lg font-semibold leading-snug tracking-tight text-ink">
            {activeQuestion.prompt}
          </h3>

          {activeQuestion.code_snippet && (
            <pre className="mt-3 overflow-x-auto rounded-xl border border-subtle bg-slate-950 p-4 font-mono text-[13px] leading-relaxed text-slate-100">
              <code>{activeQuestion.code_snippet}</code>
            </pre>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-4 space-y-2">
            <label
              htmlFor="mock-answer"
              className="block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Your Response (STAR bullets, architecture trade-offs, or code fix)
            </label>
            <textarea
              id="mock-answer"
              rows={7}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Write how you would answer this in a real interview..."
              className="input-field leading-relaxed"
            />
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={submitting || answer.trim().length < 10}
              onClick={() => void handleEvaluate(false)}
              className="btn-primary px-5"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Evaluating against rubric...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Submit for Interviewer Feedback
                </>
              )}
            </button>
          </div>
        </div>

        {latestFeedback && (
          <div className="surface-card space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  latestFeedback.score >= 4
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : latestFeedback.score === 3
                    ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                }`}
              >
                Score: {latestFeedback.score}/5 — {latestFeedback.verdict}
              </span>
              <span className="text-xs text-muted">
                {new Date(latestFeedback.createdAt).toLocaleString()}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Strengths Observed
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-ink-secondary">
                  {latestFeedback.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-4">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-900 dark:text-amber-300">
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
                  Missing Signals / Gaps
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-ink-secondary">
                  {latestFeedback.gaps.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="surface-inset p-4 text-sm leading-relaxed text-ink-secondary">
              <span className="font-semibold text-ink">Coaching Tip: </span>
              {latestFeedback.modelTip}
            </div>

            <div className="rounded-xl border border-accent/30 bg-accent-soft/50 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent">
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                Interviewer Follow-Up Probe
              </p>
              <p className="mt-1.5 text-[15px] font-medium text-ink">
                {latestFeedback.nextFollowUp}
              </p>
              <textarea
                rows={3}
                value={followUpAnswer}
                onChange={(e) => setFollowUpAnswer(e.target.value)}
                placeholder="Respond to the follow-up probe..."
                className="input-field mt-2.5 py-2"
              />
              <div className="mt-2.5 flex justify-end">
                <button
                  type="button"
                  disabled={submitting || followUpAnswer.trim().length < 5}
                  onClick={() => void handleEvaluate(true)}
                  className="btn-primary min-h-[40px] px-4 text-xs"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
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
