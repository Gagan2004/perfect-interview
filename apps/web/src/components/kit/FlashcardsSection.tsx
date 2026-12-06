"use client";

import React, { useState } from "react";
import { Check, Pencil, Pin, PinOff, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/ToastContext";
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
  const { pushToast } = useToast();
  const [editingIds, setEditingIds] = useState<Set<string>>(new Set());
  const [showAdd, setShowAdd] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [reqIds, setReqIds] = useState<string[]>(
    kit.role.requirements[0] ? [kit.role.requirements[0].id] : []
  );

  const toggleEdit = (id: string) => {
    setEditingIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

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

    pushToast({ message: `Added flashcard ${id}`, variant: "success" });
    setFront("");
    setBack("");
    setShowAdd(false);
  };

  const handleDelete = (id: string) => {
    const snapshot = [...kit.flashcards];
    onChangeFlashcards(kit.flashcards.filter((item) => item.id !== id));
    pushToast({
      message: `Removed flashcard ${id}`,
      variant: "info",
      actionLabel: "Undo",
      onAction: () => onChangeFlashcards(snapshot),
    });
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            Flashcards ({kit.flashcards.length})
          </h2>
          <p className="text-xs text-muted">
            Edit cards inline or add custom active-recall cards for Flashcard Drill.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="btn-primary min-h-[40px] px-3.5 text-xs"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Flashcard
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="surface-card space-y-3 border-accent/40 bg-accent-soft/40 p-5"
        >
          <div>
            <label className="block text-xs font-medium text-ink-secondary">Front (Prompt)</label>
            <input
              type="text"
              required
              value={front}
              onChange={(e) => setFront(e.target.value)}
              placeholder="Question or concept to recall..."
              className="input-field mt-1 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary">Back (Answer)</label>
            <textarea
              required
              rows={2}
              value={back}
              onChange={(e) => setBack(e.target.value)}
              placeholder="Concise answer..."
              className="input-field mt-1 py-2"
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
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-subtle bg-surface text-ink-secondary"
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
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary min-h-[40px] px-4 text-xs">
              Save Card
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {kit.flashcards.map((fc) => {
          const prov = meta?.flashcards?.[fc.id];
          const isPinned = prov?.pinned ?? false;
          const practice = meta?.practice?.[fc.id];
          const isEditing = editingIds.has(fc.id);

          return (
            <div key={fc.id} className="surface-card flex flex-col justify-between p-4 sm:p-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-muted">{fc.id}</span>
                    {fc.card_type && (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
                        {fc.card_type}
                      </span>
                    )}
                    {prov?.origin === "user" && (
                      <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                        Custom
                      </span>
                    )}
                    {practice && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          practice.confidence === 3
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : practice.confidence === 2
                            ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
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
                      onClick={() => toggleEdit(fc.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium ${
                        isEditing
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "text-ink-secondary hover:bg-elevated"
                      }`}
                    >
                      {isEditing ? <Check className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                      {isEditing ? "Done" : "Edit"}
                    </button>
                    <button
                      type="button"
                      aria-label={isPinned ? `Unpin ${fc.id}` : `Pin ${fc.id}`}
                      onClick={() => onTogglePin(fc.id, !isPinned)}
                      className={`rounded-lg p-1.5 ${
                        isPinned
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                          : "text-muted hover:bg-elevated"
                      }`}
                    >
                      {isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${fc.id}`}
                      onClick={() => handleDelete(fc.id)}
                      className="rounded-lg p-1.5 text-muted hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-muted">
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
                        className="input-field mt-1 py-2 font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-muted">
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
                        className="input-field mt-1 py-2"
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[15px] font-semibold leading-snug text-ink">{fc.front}</p>
                    <p className="surface-inset p-3 text-sm leading-relaxed text-ink-secondary">
                      {fc.back}
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-1 border-t border-subtle pt-2.5">
                {fc.requirement_ids.map((rId) => (
                  <span
                    key={rId}
                    className="rounded-md bg-elevated px-2 py-0.5 font-mono text-xs text-ink-secondary"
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
