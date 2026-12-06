"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Loader2,
  MessageSquareCode,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useToast } from "@/components/ToastContext";
import type {
  KitBuilderMeta,
  KitData,
  Question,
  QuestionCategory,
} from "@/lib/types";

const CATEGORIES: Array<{ id: "all" | QuestionCategory; label: string }> = [
  { id: "all", label: "All Categories" },
  { id: "technical", label: "Technical" },
  { id: "behavioural", label: "Behavioural" },
  { id: "system-design", label: "System Design" },
  { id: "company-fit", label: "Company Fit" },
];

export function QuestionBankSection({
  kit,
  meta,
  regeneratingCategory,
  onChangeQuestions,
  onTogglePin,
  onRegenerateCategory,
  onPracticeInMockCoach,
}: {
  kit: KitData;
  meta: KitBuilderMeta | null;
  regeneratingCategory: QuestionCategory | null;
  onChangeQuestions: (
    nextQuestions: Question[],
    overrides?: Record<string, Partial<{ origin: "generated" | "user"; edited: boolean; pinned: boolean }>>
  ) => void;
  onTogglePin: (questionId: string, pinned: boolean) => void;
  onRegenerateCategory: (category: QuestionCategory) => void;
  onPracticeInMockCoach?: (questionId: string) => void;
}) {
  const { pushToast } = useToast();
  const [activeCat, setActiveCat] = useState<"all" | QuestionCategory>("all");
  const [editingIds, setEditingIds] = useState<Set<string>>(new Set());
  const [showAddForm, setShowAddForm] = useState(false);
  const [newPrompt, setNewPrompt] = useState("");
  const [newOutline, setNewOutline] = useState("");
  const [newCategory, setNewCategory] = useState<QuestionCategory>("technical");
  const [newDifficulty, setNewDifficulty] = useState<1 | 2 | 3>(2);
  const [newReqIds, setNewReqIds] = useState<string[]>(
    kit.role.requirements[0] ? [kit.role.requirements[0].id] : []
  );
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const visibleQuestions =
    activeCat === "all"
      ? kit.questions
      : kit.questions.filter((q) => q.category === activeCat);

  const protectedCountInActive =
    activeCat === "all"
      ? 0
      : visibleQuestions.filter((q) => {
          const p = meta?.questions?.[q.id];
          return p && (p.origin === "user" || p.edited || p.pinned);
        }).length;

  const toggleEditing = (questionId: string) => {
    setEditingIds((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  };

  const moveQuestion = (questionId: string, direction: -1 | 1) => {
    const idx = kit.questions.findIndex((q) => q.id === questionId);
    if (idx === -1) return;

    const visibleIndices = kit.questions
      .map((q, i) => ({ q, i }))
      .filter(({ q }) => activeCat === "all" || q.category === activeCat)
      .map(({ i }) => i);

    const posInVisible = visibleIndices.indexOf(idx);
    const targetVisiblePos = posInVisible + direction;
    if (targetVisiblePos < 0 || targetVisiblePos >= visibleIndices.length) return;

    const swapIdx = visibleIndices[targetVisiblePos];
    const next = [...kit.questions];
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    onChangeQuestions(next);
  };

  const handleDropReorder = (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const fromIdx = kit.questions.findIndex((q) => q.id === draggedId);
    const toIdx = kit.questions.findIndex((q) => q.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const next = [...kit.questions];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDraggedId(null);
    onChangeQuestions(next);
  };

  const handleUpdateField = (questionId: string, patch: Partial<Question>) => {
    const next = kit.questions.map((q) => (q.id === questionId ? { ...q, ...patch } : q));
    onChangeQuestions(next);
  };

  const handleDelete = (questionId: string) => {
    const snapshot = [...kit.questions];
    const next = kit.questions.filter((q) => q.id !== questionId);
    onChangeQuestions(next);
    pushToast({
      message: `Removed question ${questionId}`,
      variant: "info",
      actionLabel: "Undo",
      onAction: () => onChangeQuestions(snapshot),
    });
  };

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrompt.trim() || !newOutline.trim()) return;

    let maxNum = kit.questions.reduce((max, q) => {
      const m = q.id.match(/^q(\d+)$/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    const newId = `q${++maxNum}`;

    const reqs =
      newReqIds.length > 0
        ? newReqIds
        : kit.role.requirements[0]
        ? [kit.role.requirements[0].id]
        : [];

    const created: Question = {
      id: newId,
      requirement_ids: reqs,
      category: newCategory,
      prompt: newPrompt.trim(),
      answer_outline: newOutline.trim(),
      difficulty: newDifficulty,
    };

    onChangeQuestions([...kit.questions, created], {
      [newId]: { origin: "user", edited: true, pinned: true },
    });

    pushToast({ message: `Added custom question ${newId}`, variant: "success" });
    setNewPrompt("");
    setNewOutline("");
    setShowAddForm(false);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Question categories">
          {CATEGORIES.map((cat) => {
            const count =
              cat.id === "all"
                ? kit.questions.length
                : kit.questions.filter((q) => q.category === cat.id).length;

            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={activeCat === cat.id}
                onClick={() => {
                  setActiveCat(cat.id);
                  if (cat.id !== "all") setNewCategory(cat.id);
                }}
                className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                  activeCat === cat.id
                    ? "bg-accent-solid text-white shadow-sm"
                    : "border border-subtle bg-surface text-ink-secondary hover:bg-elevated hover:text-ink"
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCat !== "all" && (
            <button
              type="button"
              disabled={regeneratingCategory !== null}
              onClick={() => onRegenerateCategory(activeCat)}
              className="btn-secondary"
              title={
                protectedCountInActive > 0
                  ? `${protectedCountInActive} pinned/edited/custom question(s) will be preserved`
                  : "Regenerate unpinned generated questions in this category"
              }
            >
              {regeneratingCategory === activeCat ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Regenerate {activeCat}
              {protectedCountInActive > 0 && (
                <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                  keeps {protectedCountInActive}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="btn-primary min-h-[40px] px-3.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Question
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAddQuestion}
          className="surface-card space-y-3 border-accent/40 bg-accent-soft/40 p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">New Custom Question</h3>
            <span className="text-xs font-medium text-accent">
              Automatically marked Custom &amp; Pinned
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-ink-secondary">Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as QuestionCategory)}
                className="input-field mt-1 py-2"
              >
                <option value="technical">technical</option>
                <option value="behavioural">behavioural</option>
                <option value="system-design">system-design</option>
                <option value="company-fit">company-fit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary">Difficulty</label>
              <select
                value={newDifficulty}
                onChange={(e) => setNewDifficulty(Number(e.target.value) as 1 | 2 | 3)}
                className="input-field mt-1 py-2"
              >
                <option value={1}>1 — Foundational</option>
                <option value={2}>2 — Intermediate</option>
                <option value={3}>3 — Advanced</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary">Question Prompt</label>
            <textarea
              required
              rows={2}
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              placeholder="Write the interview question..."
              className="input-field mt-1 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary">Answer Outline</label>
            <textarea
              required
              rows={3}
              value={newOutline}
              onChange={(e) => setNewOutline(e.target.value)}
              placeholder="Key points a great answer should hit..."
              className="input-field mt-1 py-2"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-ink-secondary">
              Linked Requirements
            </span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {kit.role.requirements.map((req) => {
                const checked = newReqIds.includes(req.id);
                return (
                  <label
                    key={req.id}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
                      checked
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-subtle bg-surface text-ink-secondary"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) setNewReqIds((prev) => [...prev, req.id]);
                        else setNewReqIds((prev) => prev.filter((id) => id !== req.id));
                      }}
                      className="sr-only"
                    />
                    <span className="font-mono font-semibold">{req.id}</span>
                    <span className="max-w-[180px] truncate">{req.text}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary min-h-[40px] px-4 text-xs">
              Save Question
            </button>
          </div>
        </form>
      )}

      {visibleQuestions.length === 0 ? (
        <div className="surface-card border-dashed p-8 text-center text-sm text-muted">
          No questions in this category yet. Add one manually or regenerate this category.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleQuestions.map((q) => {
            const prov = meta?.questions?.[q.id];
            const isPinned = prov?.pinned ?? false;
            const isUser = prov?.origin === "user";
            const isEdited = prov?.edited ?? false;
            const isEditing = editingIds.has(q.id);

            return (
              <article
                key={q.id}
                draggable={!isEditing}
                onDragStart={() => setDraggedId(q.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropReorder(q.id)}
                className="surface-card p-4 hover:border-strong sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="cursor-grab text-muted hover:text-ink"
                      title="Drag to reorder"
                      aria-hidden="true"
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-muted">{q.id}</span>

                    <select
                      aria-label={`Category for ${q.id}`}
                      value={q.category}
                      onChange={(e) =>
                        handleUpdateField(q.id, {
                          category: e.target.value as QuestionCategory,
                        })
                      }
                      className="rounded-lg border border-subtle bg-elevated px-2.5 py-1 text-xs font-medium text-ink-secondary"
                    >
                      <option value="technical">technical</option>
                      <option value="behavioural">behavioural</option>
                      <option value="system-design">system-design</option>
                      <option value="company-fit">company-fit</option>
                    </select>

                    <select
                      aria-label={`Difficulty for ${q.id}`}
                      value={q.difficulty}
                      onChange={(e) =>
                        handleUpdateField(q.id, {
                          difficulty: Number(e.target.value) as 1 | 2 | 3,
                        })
                      }
                      className="rounded-lg border border-subtle bg-elevated px-2.5 py-1 text-xs font-medium text-ink-secondary"
                    >
                      <option value={1}>Diff 1</option>
                      <option value={2}>Diff 2</option>
                      <option value={3}>Diff 3</option>
                    </select>

                    {isUser ? (
                      <span className="rounded-full bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                        Custom
                      </span>
                    ) : isEdited ? (
                      <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                        Edited
                      </span>
                    ) : (
                      <span className="rounded-full bg-elevated px-2.5 py-0.5 text-[11px] font-medium text-muted">
                        Generated
                      </span>
                    )}

                    {isPinned && (
                      <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        Pinned
                      </span>
                    )}

                    {q.drill_type && (
                      <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                        {q.drill_type}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleEditing(q.id)}
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        isEditing
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "text-ink-secondary hover:bg-elevated hover:text-ink"
                      }`}
                    >
                      {isEditing ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Done
                        </>
                      ) : (
                        <>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${q.id} up`}
                      onClick={() => moveQuestion(q.id, -1)}
                      className="rounded-lg p-2 text-muted hover:bg-elevated hover:text-ink"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${q.id} down`}
                      onClick={() => moveQuestion(q.id, 1)}
                      className="rounded-lg p-2 text-muted hover:bg-elevated hover:text-ink"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={isPinned ? `Unpin ${q.id}` : `Pin ${q.id}`}
                      onClick={() => onTogglePin(q.id, !isPinned)}
                      className={`rounded-lg p-2 transition ${
                        isPinned
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                          : "text-muted hover:bg-elevated hover:text-ink"
                      }`}
                    >
                      {isPinned ? (
                        <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${q.id}`}
                      onClick={() => handleDelete(q.id)}
                      className="rounded-lg p-2 text-muted hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="mt-3.5 space-y-3">
                  {isEditing ? (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-muted">
                          Prompt
                        </label>
                        <textarea
                          rows={2}
                          aria-label={`Prompt for ${q.id}`}
                          value={q.prompt}
                          onChange={(e) => handleUpdateField(q.id, { prompt: e.target.value })}
                          className="input-field mt-1 py-2 font-medium"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-muted">
                          Answer Outline
                        </label>
                        <textarea
                          rows={4}
                          aria-label={`Answer outline for ${q.id}`}
                          value={q.answer_outline}
                          onChange={(e) =>
                            handleUpdateField(q.id, { answer_outline: e.target.value })
                          }
                          className="input-field mt-1 py-2"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-base font-semibold leading-relaxed text-ink">
                        {q.prompt}
                      </p>
                      <details className="surface-inset p-3.5 text-[15px]">
                        <summary className="cursor-pointer font-semibold text-ink-secondary hover:text-ink">
                          View Answer Outline
                        </summary>
                        <p className="mt-2 whitespace-pre-line leading-relaxed text-ink-secondary">
                          {q.answer_outline}
                        </p>
                      </details>
                    </>
                  )}

                  {q.code_snippet && (
                    <pre className="overflow-x-auto rounded-xl border border-subtle bg-slate-950 p-3.5 font-mono text-[13px] leading-relaxed text-slate-100">
                      <code>{q.code_snippet}</code>
                    </pre>
                  )}

                  {((q.rubric && q.rubric.length > 0) ||
                    (q.follow_ups && q.follow_ups.length > 0)) && (
                    <details className="surface-inset p-3.5 text-sm">
                      <summary className="cursor-pointer font-semibold text-ink-secondary hover:text-ink">
                        Interviewer Rubric ({q.rubric?.length ?? 0}) &amp; Follow-Up Probes (
                        {q.follow_ups?.length ?? 0})
                      </summary>
                      <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                        {q.rubric && q.rubric.length > 0 && (
                          <div>
                            <p className="font-semibold text-ink">Grading Signals:</p>
                            <ul className="mt-1 list-disc space-y-1 pl-4 text-ink-secondary">
                              {q.rubric.map((item, i) => (
                                <li key={i}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {q.follow_ups && q.follow_ups.length > 0 && (
                          <div>
                            <p className="font-semibold text-ink">Likely Follow-Ups:</p>
                            <ul className="mt-1 list-disc space-y-1 pl-4 text-ink-secondary">
                              {q.follow_ups.map((item, i) => (
                                <li key={i}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </details>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-muted">Covers:</span>
                      {q.requirement_ids.map((rId) => (
                        <span
                          key={rId}
                          className="rounded-md bg-elevated px-2 py-0.5 font-mono text-xs text-ink-secondary"
                        >
                          {rId}
                        </span>
                      ))}
                    </div>

                    {onPracticeInMockCoach && (
                      <button
                        type="button"
                        onClick={() => onPracticeInMockCoach(q.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-accent/30 bg-accent-soft px-3 py-1.5 text-sm font-semibold text-accent transition hover:opacity-90"
                      >
                        <MessageSquareCode className="h-3.5 w-3.5" aria-hidden="true" />
                        Practice in Mock Coach
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
