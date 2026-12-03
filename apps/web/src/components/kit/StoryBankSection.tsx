"use client";

import React, { useState } from "react";
import { CheckCircle2, FileCheck2, Loader2, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastContext";
import type { KitBuilderMeta, KitData, StarStoryEntry } from "@/lib/types";

export interface StoryFeedbackResponse {
  specificity_score: number;
  critique: string;
  missing_signals: string[];
  suggested_requirement_ids: string[];
  improved_result_tip: string;
}

export function StoryBankSection({
  kit,
  meta,
  onChangeStories,
  onCritiqueStory,
}: {
  kit: KitData;
  meta: KitBuilderMeta | null;
  onChangeStories: (stories: StarStoryEntry[]) => void;
  onCritiqueStory: (story: {
    title: string;
    context: string;
    situation: string;
    task: string;
    action: string;
    result: string;
  }) => Promise<StoryFeedbackResponse>;
}) {
  const { pushToast } = useToast();
  const stories = meta?.storyBank ?? [];
  const [showForm, setShowForm] = useState(stories.length === 0);
  const [title, setTitle] = useState("");
  const [context, setContext] = useState("");
  const [situation, setSituation] = useState("");
  const [task, setTask] = useState("");
  const [action, setAction] = useState("");
  const [result, setResult] = useState("");
  const [reqIds, setReqIds] = useState<string[]>([]);
  const [critiquingId, setCritiquingId] = useState<string | null>(null);
  const [feedbackById, setFeedbackById] = useState<Record<string, StoryFeedbackResponse>>({});
  const [confirmDeleteStoryId, setConfirmDeleteStoryId] = useState<string | null>(null);

  const coveredReqIds = new Set(stories.flatMap((s) => s.requirement_ids));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !situation.trim() || !action.trim()) return;

    const newStory: StarStoryEntry = {
      id: `s${Date.now()}`,
      title: title.trim(),
      context: context.trim(),
      situation: situation.trim(),
      task: task.trim(),
      action: action.trim(),
      result: result.trim(),
      requirement_ids: reqIds,
      updatedAt: new Date().toISOString(),
    };

    onChangeStories([newStory, ...stories]);
    pushToast({ message: "STAR story saved", variant: "success" });
    setTitle("");
    setContext("");
    setSituation("");
    setTask("");
    setAction("");
    setResult("");
    setReqIds([]);
    setShowForm(false);
  };

  const handleConfirmDeleteStory = () => {
    if (!confirmDeleteStoryId) return;
    const target = confirmDeleteStoryId;
    setConfirmDeleteStoryId(null);
    onChangeStories(stories.filter((s) => s.id !== target));
    pushToast({ message: "Story removed", variant: "info" });
  };

  const handleRunCritique = async (story: StarStoryEntry) => {
    setCritiquingId(story.id);
    try {
      const fb = await onCritiqueStory(story);
      setFeedbackById((prev) => ({ ...prev, [story.id]: fb }));
      if (fb.suggested_requirement_ids.length > 0 && story.requirement_ids.length === 0) {
        onChangeStories(
          stories.map((s) =>
            s.id === story.id ? { ...s, requirement_ids: fb.suggested_requirement_ids } : s
          )
        );
      }
      pushToast({ message: "STAR critique ready", variant: "success" });
    } catch {
      pushToast({ message: "Failed to critique story", variant: "error" });
    } finally {
      setCritiquingId(null);
    }
  };

  return (
    <section className="space-y-6">
      <div className="surface-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">
              STAR Story Coverage Matrix
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              Prepare 3–5 concrete personal project stories and map them to the role&apos;s
              must-have requirements.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="btn-primary min-h-[40px] px-3.5 text-sm"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add STAR Story
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {kit.role.requirements.map((req) => {
            const hasStory = coveredReqIds.has(req.id);
            return (
              <span
                key={req.id}
                title={req.text}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
                  hasStory
                    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : req.priority === "must"
                    ? "border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    : "border-subtle bg-elevated text-muted"
                }`}
              >
                {hasStory && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                <span className="font-mono font-semibold">{req.id}</span>
                <span className="max-w-[200px] truncate">{req.text}</span>
              </span>
            );
          })}
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="surface-card space-y-3 border-accent/40 bg-accent-soft/40 p-5"
        >
          <h3 className="text-sm font-semibold text-ink">Draft New STAR Story</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-ink-secondary">Story Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Shipped invoice sync MVP in 48 hours"
                className="input-field mt-1 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary">
                Project / Company
              </label>
              <input
                type="text"
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="e.g., Capstone project / Internship at XYZ"
                className="input-field mt-1 py-2"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-ink-secondary">Situation</label>
              <textarea
                required
                rows={2}
                value={situation}
                onChange={(e) => setSituation(e.target.value)}
                placeholder="What was the ambiguity, bottleneck, or customer problem?"
                className="input-field mt-1 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary">Task</label>
              <textarea
                rows={2}
                value={task}
                onChange={(e) => setTask(e.target.value)}
                placeholder="What were you specifically responsible for?"
                className="input-field mt-1 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary">
                Action (Use &quot;I&quot;)
              </label>
              <textarea
                required
                rows={3}
                value={action}
                onChange={(e) => setAction(e.target.value)}
                placeholder="What concrete decisions, pushbacks, or code did YOU execute?"
                className="input-field mt-1 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary">
                Result (Metrics / Adoption)
              </label>
              <textarea
                rows={3}
                value={result}
                onChange={(e) => setResult(e.target.value)}
                placeholder="What was adopted in production, and what changed measurably?"
                className="input-field mt-1 py-2"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-ink-secondary">
              Map to Requirements
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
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
                    <span className="font-mono font-semibold">{req.id}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary min-h-[40px] px-4 text-xs">
              Save Story
            </button>
          </div>
        </form>
      )}

      {stories.length > 0 && (
        <div className="space-y-4">
          {stories.map((story) => {
            const fb = feedbackById[story.id];
            return (
              <article key={story.id} className="surface-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
                  <div>
                    <h3 className="text-[15px] font-semibold text-ink">{story.title}</h3>
                    {story.context && <p className="text-sm text-muted">{story.context}</p>}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={critiquingId === story.id}
                      onClick={() => void handleRunCritique(story)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-accent/30 bg-accent-soft px-3 py-1 text-xs font-semibold text-accent hover:opacity-90 disabled:opacity-50"
                    >
                      {critiquingId === story.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Critique &amp; Tag
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete story ${story.title}`}
                      onClick={() => setConfirmDeleteStoryId(story.id)}
                      className="rounded-lg p-2 text-muted hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">Situation:</span>
                    <p className="mt-0.5 leading-relaxed text-ink-secondary">{story.situation}</p>
                  </div>
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">Task:</span>
                    <p className="mt-0.5 leading-relaxed text-ink-secondary">
                      {story.task || "—"}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">Action:</span>
                    <p className="mt-0.5 leading-relaxed text-ink-secondary">{story.action}</p>
                  </div>
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">Result:</span>
                    <p className="mt-0.5 leading-relaxed text-ink-secondary">
                      {story.result || "—"}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {story.requirement_ids.map((rId) => (
                    <span
                      key={rId}
                      className="rounded-md bg-elevated px-2 py-0.5 font-mono text-xs text-ink-secondary"
                    >
                      {rId}
                    </span>
                  ))}
                </div>

                {fb && (
                  <div className="mt-4 space-y-2 rounded-xl border border-accent/25 bg-accent-soft/40 p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink">
                        STAR Specificity Score: {fb.specificity_score}/5
                      </span>
                      <span className="font-medium text-accent">
                        Suggested tags: {fb.suggested_requirement_ids.join(", ") || "None"}
                      </span>
                    </div>
                    <p className="leading-relaxed text-ink-secondary">{fb.critique}</p>
                    {fb.missing_signals.length > 0 && (
                      <p className="text-amber-700 dark:text-amber-300">
                        <span className="font-semibold">Missing:</span>{" "}
                        {fb.missing_signals.join("; ")}
                      </p>
                    )}
                    <p className="text-emerald-700 dark:text-emerald-300">
                      <span className="font-semibold">Tip:</span> {fb.improved_result_tip}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteStoryId !== null}
        title="Delete this STAR story?"
        description="This story and its requirement mappings will be removed from your story bank."
        confirmLabel="Delete Story"
        destructive
        onConfirm={handleConfirmDeleteStory}
        onCancel={() => setConfirmDeleteStoryId(null)}
      />
    </section>
  );
}
