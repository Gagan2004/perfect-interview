"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, Flame, RotateCcw } from "lucide-react";
import type { Flashcard, KitBuilderMeta, KitData } from "@/lib/types";

function scoreCardForQueue(
  fc: Flashcard,
  meta: KitBuilderMeta | null,
  mustReqIds: Set<string>
): number {
  const entry = meta?.practice[fc.id];
  const isMust = fc.requirement_ids.some((id) => mustReqIds.has(id));

  if (!entry) {
    // Unpracticed cards come early, with must-have cards slightly prioritized
    return isMust ? 10 : 20;
  }

  // Lower confidence = lower score = earlier in queue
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

  // Compute prioritized session queue (lowest confidence / due / unpracticed first)
  const orderedQueue = useMemo(() => {
    const base = weakSpotsOnly
      ? kit.flashcards.filter((fc) => {
          const entry = meta?.practice[fc.id];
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

  const coveredCount = kit.flashcards.filter((fc) => Boolean(meta?.practice[fc.id])).length;
  const confidentCount = kit.flashcards.filter(
    (fc) => meta?.practice[fc.id]?.confidence === 3
  ).length;
  const needsWorkCount = kit.flashcards.filter(
    (fc) => meta?.practice[fc.id]?.confidence === 1
  ).length;

  if (kit.flashcards.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
        Add at least one flashcard in the Flashcards tab to start practicing.
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="font-semibold text-slate-800">
            Covered: {coveredCount} / {kit.flashcards.length}
          </span>
          <span className="text-emerald-700 font-medium">
            Confident: {confidentCount}
          </span>
          <span className="text-rose-700 font-medium">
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
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              weakSpotsOnly
                ? "border-rose-300 bg-rose-50 text-rose-800"
                : "border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            {weakSpotsOnly ? "Drilling Weak Spots" : "All Cards (Priority Sorted)"}
          </button>
          <button
            type="button"
            onClick={() => {
              setIndex(0);
              setRevealed(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            title="Restart session queue"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {currentCard && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Card {safeIdx + 1} of {orderedQueue.length}
            </span>
            <div className="flex items-center gap-1.5">
              {currentCard.requirement_ids.map((rId) => (
                <span
                  key={rId}
                  className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700"
                >
                  {rId}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-6 min-h-[140px]">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
              Prompt
            </p>
            <h3 className="mt-2 text-lg font-semibold leading-snug text-slate-900">
              {currentCard.front}
            </h3>

            {revealed ? (
              <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                  Answer Key
                </p>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-800">
                  {currentCard.back}
                </p>
              </div>
            ) : (
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                >
                  <Eye className="h-4 w-4" />
                  Reveal Answer (Space)
                </button>
              </div>
            )}
          </div>

          <div className="mt-6 border-t border-slate-100 pt-5">
            {revealed ? (
              <div className="space-y-2">
                <p className="text-center text-xs font-medium text-slate-500">
                  How confident did you feel? (Keys 1 / 2 / 3)
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleRate(1)}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                  >
                    1 · Needs Work
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleRate(2)}
                    className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                  >
                    2 · Getting There
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleRate(3)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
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
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRevealed(false);
                    setIndex((i) => (i + 1) % orderedQueue.length);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Skip
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
