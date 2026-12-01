"use client";

import React, { useState } from "react";
import { Pin, PinOff, Plus, Trash2 } from "lucide-react";
import type { Flashcard, KitBuilderMeta, KitData } from "@/lib/types";

export function FlashcardsSection({
  kit,
  meta,
  onChangeFlashcards,
  onTogglePin,
}: {
  kit: KitData;
  meta: KitBuilderMeta | null;
  onChangeFlashcards: (
    next: Flashcard[],
    overrides?: Record<string, Partial<{ origin: "generated" | "user"; edited: boolean; pinned: boolean }>>
  ) => void;
  onTogglePin: (flashcardId: string, pinned: boolean) => void;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [reqIds, setReqIds] = useState<string[]>(
    kit.role.requirements[0] ? [kit.role.requirements[0].id] : []
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;

    let maxNum = kit.flashcards.reduce((max, f) => {
      const m = f.id.match(/^f(\d+)$/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    const id = `f${++maxNum}`;

    const created: Flashcard = {
      id,
      front: front.trim(),
      back: back.trim(),
      requirement_ids:
        reqIds.length > 0
          ? reqIds
          : kit.role.requirements[0]
          ? [kit.role.requirements[0].id]
          : [],
    };

    onChangeFlashcards([...kit.flashcards, created], {
      [id]: { origin: "user", edited: true, pinned: true },
    });

    setFront("");
    setBack("");
    setShowAdd(false);
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Flashcards ({kit.flashcards.length})
          </h2>
          <p className="text-xs text-slate-500">
            Edit cards inline or add custom active-recall cards for Practice Mode.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Flashcard
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700">Front (Prompt)</label>
            <input
              type="text"
              required
              value={front}
              onChange={(e) => setFront(e.target.value)}
              placeholder="Question or concept to recall..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Back (Answer)</label>
            <textarea
              required
              rows={2}
              value={back}
              onChange={(e) => setBack(e.target.value)}
              placeholder="Concise answer..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {kit.role.requirements.map((req) => {
              const checked = reqIds.includes(req.id);
              return (
                <label
                  key={req.id}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${
                    checked
                      ? "border-indigo-400 bg-indigo-100 text-indigo-900"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      if (e.target.checked) setReqIds((p) => [...p, req.id]);
                      else setReqIds((p) => p.filter((id) => id !== req.id));
                    }}
                    className="sr-only"
                  />
                  <span className="font-mono">{req.id}</span>
                </label>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white"
            >
              Save Card
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {kit.flashcards.map((fc) => {
          const prov = meta?.flashcards[fc.id];
          const isPinned = prov?.pinned ?? false;
          const practice = meta?.practice[fc.id];

          return (
            <div
              key={fc.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      {fc.id}
                    </span>
                    {prov?.origin === "user" && (
                      <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-medium text-purple-700">
                        Custom
                      </span>
                    )}
                    {practice && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          practice.confidence === 3
                            ? "bg-emerald-50 text-emerald-700"
                            : practice.confidence === 2
                            ? "bg-amber-50 text-amber-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {practice.confidence === 3
                          ? "Confident"
                          : practice.confidence === 2
                          ? "Getting There"
                          : "Needs Work"}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={isPinned ? `Unpin ${fc.id}` : `Pin ${fc.id}`}
                      onClick={() => onTogglePin(fc.id, !isPinned)}
                      className={`rounded-md p-1 ${
                        isPinned ? "bg-amber-50 text-amber-700" : "text-slate-400 hover:bg-slate-100"
                      }`}
                    >
                      {isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${fc.id}`}
                      onClick={() =>
                        onChangeFlashcards(kit.flashcards.filter((item) => item.id !== fc.id))
                      }
                      className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Front
                  </label>
                  <textarea
                    rows={2}
                    value={fc.front}
                    onChange={(e) =>
                      onChangeFlashcards(
                        kit.flashcards.map((item) =>
                          item.id === fc.id ? { ...item, front: e.target.value } : item
                        )
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm font-medium text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Back
                  </label>
                  <textarea
                    rows={3}
                    value={fc.back}
                    onChange={(e) =>
                      onChangeFlashcards(
                        kit.flashcards.map((item) =>
                          item.id === fc.id ? { ...item, back: e.target.value } : item
                        )
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm text-slate-700"
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1 pt-2 border-t border-slate-100">
                {fc.requirement_ids.map((rId) => (
                  <span
                    key={rId}
                    className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600"
                  >
                    {rId}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
