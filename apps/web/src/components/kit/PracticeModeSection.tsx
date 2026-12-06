"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Flame, RotateCcw } from "lucide-react";
import type { Flashcard, KitBuilderMeta, KitData } from "@/lib/types";

function scoreCardForQueue(
  fc: Flashcard,
  meta: KitBuilderMeta | null,
  mustReqIds: Set<string>
): number {
  const entry = meta?.practice?.[fc.id];
  const isMust = fc.requirement_ids.some((id) => mustReqIds.has(id));

  if (!entry) {
    return isMust ? 10 : 20;
  }

  const confidenceWeight = entry.confidence * 100;
  const dueMs = Date.parse(entry.nextDueAt) || 0;
  const isDueNow = dueMs <= Date.now() ? -40 : 0;
  return confidenceWeight + isDueNow + (isMust ? -10 : 0);
}

export function PracticeModeSection({
  kit,
  meta,
  weakSpotsOnly,
  onToggleWeakSpotsOnly,
  onRecordConfidence,
}: {
  kit: KitData;
  meta: KitBuilderMeta | null;
  weakSpotsOnly: boolean;
  onToggleWeakSpotsOnly: (val: boolean) => void;
  onRecordConfidence: (flashcardId: string, confidence: 1 | 2 | 3) => Promise<void>;
}) {
  const mustReqIds = useMemo(
    () => new Set(kit.role.requirements.filter((r) => r.priority === "must").map((r) => r.id)),
    [kit.role.requirements]
  );

  const orderedQueue = useMemo(() => {
    const base = weakSpotsOnly
      ? kit.flashcards.filter((fc) => {
          const entry = meta?.practice?.[fc.id];
          const isLowOrDue = !entry || entry.confidence <= 2;
          const isMust = fc.requirement_ids.some((id) => mustReqIds.has(id));
          return isLowOrDue || isMust;
        })
      : [...kit.flashcards];

    return base.sort(
      (a, b) => scoreCardForQueue(a, meta, mustReqIds) - scoreCardForQueue(b, meta, mustReqIds)
    );
  }, [kit.flashcards, meta, mustReqIds, weakSpotsOnly]);

  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const safeIdx = orderedQueue.length > 0 ? Math.min(index, orderedQueue.length - 1) : 0;
  const currentCard = orderedQueue[safeIdx];

  const handleRate = useCallback(
    async (confidence: 1 | 2 | 3) => {
      if (!currentCard || submitting) return;
      setSubmitting(true);
      try {
        await onRecordConfidence(currentCard.id, confidence);
        setRevealed(false);
        setIndex((i) => (i + 1 < orderedQueue.length ? i + 1 : 0));
      } finally {
        setSubmitting(false);
      }
    },
    [currentCard, submitting, onRecordConfidence, orderedQueue.length]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        setRevealed((r) => !r);
      } else if (e.key === "1" && revealed) {
        void handleRate(1);
      } else if (e.key === "2" && revealed) {
        void handleRate(2);
      } else if (e.key === "3" && revealed) {
        void handleRate(3);
      } else if (e.code === "ArrowRight") {
        setRevealed(false);
        setIndex((i) => (i + 1) % Math.max(1, orderedQueue.length));
      } else if (e.code === "ArrowLeft") {
        setRevealed(false);
        setIndex((i) => (i - 1 + orderedQueue.length) % Math.max(1, orderedQueue.length));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [revealed, handleRate, orderedQueue.length]);

  const coveredCount = kit.flashcards.filter((fc) => Boolean(meta?.practice?.[fc.id])).length;
  const confidentCount = kit.flashcards.filter(
    (fc) => meta?.practice?.[fc.id]?.confidence === 3
  ).length;
  const needsWorkCount = kit.flashcards.filter(
    (fc) => meta?.practice?.[fc.id]?.confidence === 1
  ).length;
  const coveragePct =
    kit.flashcards.length > 0
      ? Math.round((coveredCount / kit.flashcards.length) * 100)
      : 0;

  if (kit.flashcards.length === 0) {
    return (
      <div className="surface-card border-dashed p-10 text-center text-sm text-muted">
        Add at least one flashcard in the Flashcards view to start practicing.
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <div className="surface-card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="font-mono font-semibold text-ink">
              Covered {coveredCount}/{kit.flashcards.length} ({coveragePct}%)
            </span>
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              Confident: {confidentCount}
            </span>
            <span className="font-medium text-rose-700 dark:text-rose-400">
              Needs Work: {needsWorkCount}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIndex(0);
                setRevealed(false);
                onToggleWeakSpotsOnly(!weakSpotsOnly);
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                weakSpotsOnly
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                  : "border-strong bg-surface text-ink-secondary hover:bg-elevated"
              }`}
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              {weakSpotsOnly ? "Drilling Weak Spots" : "All Cards (Priority Sorted)"}
            </button>
            <button
              type="button"
              onClick={() => {
                setIndex(0);
                setRevealed(false);
              }}
              className="btn-secondary min-h-[38px] px-2.5"
              aria-label="Restart session queue"
              title="Restart session queue"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
          <div
            className="h-full rounded-full bg-accent-solid transition-all duration-300"
            style={{ width: `${coveragePct}%` }}
          />
        </div>
      </div>

      {currentCard && (
        <div className="space-y-4">
          {/* 3D Perspective Tactile Card */}
          <div className="perspective-1000">
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              aria-label={revealed ? "Show question front" : "Flip card to reveal answer"}
              className={`preserve-3d relative block min-h-[300px] w-full cursor-pointer text-left transition-transform duration-500 focus-visible:ring-2 focus-visible:ring-accent rounded-2xl ${
                revealed ? "rotate-y-180" : ""
              }`}
            >
              {/* Front Face */}
              <div className="backface-hidden surface-card flex min-h-[300px] flex-col justify-between p-6 sm:p-8">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span className="font-mono font-medium">
                    Card {safeIdx + 1} / {orderedQueue.length}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {currentCard.card_type && (
                      <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                        {currentCard.card_type}
                      </span>
                    )}
                    {currentCard.requirement_ids.map((rId) => (
                      <span
                        key={rId}
                        className="rounded-md bg-elevated px-2 py-0.5 font-mono text-xs text-ink-secondary"
                      >
                        {rId}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="my-6">
                  <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                    Active Recall Prompt
                  </p>
                  <h3 className="mt-3 font-display text-2xl font-semibold leading-snug tracking-tight text-ink">
                    {currentCard.front}
                  </h3>
                </div>

                <div className="flex items-center justify-between border-t border-subtle pt-4 text-xs text-muted">
                  <span>Click card or press Space to flip</span>
                  <span className="kbd-chip">Space</span>
                </div>
              </div>

              {/* Back Face */}
              <div className="backface-hidden rotate-y-180 surface-card absolute inset-0 flex min-h-[300px] flex-col justify-between border-accent/40 p-6 sm:p-8">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span className="font-mono font-semibold text-accent">Answer Key</span>
                  <span className="font-mono">
                    {safeIdx + 1} / {orderedQueue.length}
                  </span>
                </div>

                <div className="my-4 overflow-y-auto">
                  <p className="text-sm font-medium text-muted line-clamp-2">
                    {currentCard.front}
                  </p>
                  <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-ink sm:text-base">
                    {currentCard.back}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-subtle pt-3 text-xs text-muted">
                  <span>Click card to flip back</span>
                  <span>Rate confidence below</span>
                </div>
              </div>
            </button>
          </div>

          <div className="surface-card p-4">
            {revealed ? (
              <div className="space-y-2.5">
                <p className="text-center text-sm font-medium text-muted">
                  How confident did you feel?{" "}
                  <span className="hidden sm:inline">
                    (<span className="kbd-chip">1</span> <span className="kbd-chip">2</span>{" "}
                    <span className="kbd-chip">3</span>)
                  </span>
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleRate(1)}
                    className="min-h-[44px] rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                  >
                    1 · Needs Work
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleRate(2)}
                    className="min-h-[44px] rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm font-semibold text-amber-800 transition hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                  >
                    2 · Getting There
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleRate(3)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    3 · Confident
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setRevealed(false);
                    setIndex((i) => (i - 1 + orderedQueue.length) % orderedQueue.length);
                  }}
                  className="btn-secondary min-h-[40px]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRevealed(false);
                    setIndex((i) => (i + 1) % orderedQueue.length);
                  }}
                  className="btn-secondary min-h-[40px]"
                >
                  Skip
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
