"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Loader2,
  MessageSquareCode,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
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
  const [activeCat, setActiveCat] = useState<"all" | QuestionCategory>("all");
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
          const p = meta?.questions[q.id];
          return p && (p.origin === "user" || p.edited || p.pinned);
        }).length;

  const moveQuestion = (questionId: string, direction: -1 | 1) => {
    const idx = kit.questions.findIndex((q) => q.id === questionId);
    if (idx === -1) return;

    // Find next neighbor in the currently visible subset so reordering feels intuitive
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

  const handleUpdateField = (
    questionId: string,
    patch: Partial<Question>
  ) => {
    const next = kit.questions.map((q) => (q.id === questionId ? { ...q, ...patch } : q));
    onChangeQuestions(next);
  };

  const handleDelete = (questionId: string) => {
    const next = kit.questions.filter((q) => q.id !== questionId);
    onChangeQuestions(next);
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
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeCat === cat.id
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              title={
                protectedCountInActive > 0
                  ? `${protectedCountInActive} pinned/edited/custom question(s) will be preserved`
                  : "Regenerate unpinned generated questions in this category"
              }
            >
              {regeneratingCategory === activeCat ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Regenerate {activeCat}
              {protectedCountInActive > 0 && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  keeps {protectedCountInActive}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Question
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAddQuestion}
          className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">New Custom Question</h3>
            <span className="text-xs text-indigo-700">Automatically marked Custom &amp; Pinned</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as QuestionCategory)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="technical">technical</option>
                <option value="behavioural">behavioural</option>
                <option value="system-design">system-design</option>
                <option value="company-fit">company-fit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Difficulty</label>
              <select
                value={newDifficulty}
                onChange={(e) => setNewDifficulty(Number(e.target.value) as 1 | 2 | 3)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value={1}>1 — Foundational</option>
                <option value={2}>2 — Intermediate</option>
                <option value={3}>3 — Advanced</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Question Prompt</label>
            <textarea
              required
              rows={2}
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              placeholder="Write the interview question..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Answer Outline</label>
            <textarea
              required
              rows={3}
              value={newOutline}
              onChange={(e) => setNewOutline(e.target.value)}
              placeholder="Key points a great answer should hit..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700">
              Linked Requirements
            </span>
            <div className="mt-1 flex flex-wrap gap-2">
              {kit.role.requirements.map((req) => {
                const checked = newReqIds.includes(req.id);
                return (
                  <label
                    key={req.id}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                      checked
                        ? "border-indigo-400 bg-indigo-100 text-indigo-900"
                        : "border-slate-200 bg-white text-slate-600"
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
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Save Question
            </button>
          </div>
        </form>
      )}

      {visibleQuestions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No questions in this category yet. Add one manually or regenerate this category.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleQuestions.map((q) => {
            const prov = meta?.questions[q.id];
            const isPinned = prov?.pinned ?? false;
            const isUser = prov?.origin === "user";
            const isEdited = prov?.edited ?? false;

            return (
              <article
                key={q.id}
                draggable
                onDragStart={() => setDraggedId(q.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropReorder(q.id)}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="cursor-grab text-slate-400 hover:text-slate-600"
                      title="Drag to reorder"
                      aria-hidden="true"
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      {q.id}
                    </span>

                    <select
                      aria-label={`Category for ${q.id}`}
                      value={q.category}
                      onChange={(e) =>
                        handleUpdateField(q.id, {
                          category: e.target.value as QuestionCategory,
                        })
                      }
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700"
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
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700"
                    >
                      <option value={1}>Diff 1</option>
                      <option value={2}>Diff 2</option>
                      <option value={3}>Diff 3</option>
                    </select>

                    {isUser ? (
                      <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-medium text-purple-700">
                        Custom
                      </span>
                    ) : isEdited ? (
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                        Edited
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        Generated
                      </span>
                    )}

                    {isPinned && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        Pinned
                      </span>
                    )}

                    {q.drill_type && (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                        {q.drill_type}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${q.id} up`}
                      onClick={() => moveQuestion(q.id, -1)}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${q.id} down`}
                      onClick={() => moveQuestion(q.id, 1)}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={isPinned ? `Unpin ${q.id}` : `Pin ${q.id}`}
                      onClick={() => onTogglePin(q.id, !isPinned)}
                      className={`rounded-md p-1.5 focus:outline-none focus:ring-2 focus:ring-amber-400 ${
                        isPinned
                          ? "bg-amber-50 text-amber-700"
                          : "text-slate-500 hover:bg-slate-100"
                      }`}
                    >
                      {isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${q.id}`}
                      onClick={() => handleDelete(q.id)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 focus:outline-none focus:ring-2 focus:ring-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Prompt
                    </label>
                    <textarea
                      rows={2}
                      aria-label={`Prompt for ${q.id}`}
                      value={q.prompt}
                      onChange={(e) => handleUpdateField(q.id, { prompt: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Answer Outline
                    </label>
                    <textarea
                      rows={3}
                      aria-label={`Answer outline for ${q.id}`}
                      value={q.answer_outline}
                      onChange={(e) =>
                        handleUpdateField(q.id, { answer_outline: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-slate-500">Covers:</span>
                      {q.requirement_ids.map((rId) => (
                        <span
                          key={rId}
                          className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700"
                        >
                          {rId}
                        </span>
                      ))}
                    </div>

                    {onPracticeInMockCoach && (
                      <button
                        type="button"
                        onClick={() => onPracticeInMockCoach(q.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                      >
                        <MessageSquareCode className="h-3.5 w-3.5" />
                        Practice in Mock Coach
                      </button>
                    )}
                  </div>

                  {q.code_snippet && (
                    <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3.5 font-mono text-xs leading-relaxed text-slate-100">
                      <code>{q.code_snippet}</code>
                    </pre>
                  )}

                  {((q.rubric && q.rubric.length > 0) ||
                    (q.follow_ups && q.follow_ups.length > 0)) && (
                    <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                      <summary className="cursor-pointer font-semibold text-slate-700">
                        Interviewer Rubric ({q.rubric?.length ?? 0}) &amp; Follow-Up Probes (
                        {q.follow_ups?.length ?? 0})
                      </summary>
                      <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                        {q.rubric && q.rubric.length > 0 && (
                          <div>
                            <p className="font-semibold text-slate-800">Grading Signals:</p>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600">
                              {q.rubric.map((item, i) => (
                                <li key={i}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {q.follow_ups && q.follow_ups.length > 0 && (
                          <div>
                            <p className="font-semibold text-slate-800">Likely Follow-Ups:</p>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600">
                              {q.follow_ups.map((item, i) => (
                                <li key={i}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </details>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
