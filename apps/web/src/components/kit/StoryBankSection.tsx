"use client";

import React, { useState } from "react";
import { CheckCircle2, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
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
    setTitle("");
    setContext("");
    setSituation("");
    setTask("");
    setAction("");
    setResult("");
    setReqIds([]);
    setShowForm(false);
  };

  const handleRunCritique = async (story: StarStoryEntry) => {
    setCritiquingId(story.id);
    try {
      const fb = await onCritiqueStory(story);
      setFeedbackById((prev) => ({ ...prev, [story.id]: fb }));
      if (fb.suggested_requirement_ids.length > 0 && story.requirement_ids.length === 0) {
        onChangeStories(
          stories.map((s) =>
            s.id === story.id
              ? { ...s, requirement_ids: fb.suggested_requirement_ids }
              : s
          )
        );
      }
    } finally {
      setCritiquingId(null);
    }
  };

  return (
    <section className="space-y-6">
      {/* Story Coverage Matrix */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              STAR Story Coverage Matrix
            </h2>
            <p className="text-xs text-slate-500">
              Prepare 3–5 concrete personal project stories and map them to the role&apos;s
              must-have requirements.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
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
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : req.priority === "must"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                {hasStory && <CheckCircle2 className="h-3.5 w-3.5" />}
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
          className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5"
        >
          <h3 className="text-sm font-semibold text-slate-900">Draft New STAR Story</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Story Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Shipped invoice sync MVP in 48 hours"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Project / Company</label>
              <input
                type="text"
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="e.g., Capstone project / Internship at XYZ"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Situation</label>
              <textarea
                required
                rows={2}
                value={situation}
                onChange={(e) => setSituation(e.target.value)}
                placeholder="What was the ambiguity, bottleneck, or customer problem?"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Task</label>
              <textarea
                rows={2}
                value={task}
                onChange={(e) => setTask(e.target.value)}
                placeholder="What were you specifically responsible for?"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Action (Use &quot;I&quot;)</label>
              <textarea
                required
                rows={3}
                value={action}
                onChange={(e) => setAction(e.target.value)}
                placeholder="What concrete decisions, pushbacks, or code did YOU execute?"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Result (Metrics / Adoption)</label>
              <textarea
                rows={3}
                value={result}
                onChange={(e) => setResult(e.target.value)}
                placeholder="What was adopted in production, and what changed measurably?"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700">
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
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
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
              <article
                key={story.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{story.title}</h3>
                    {story.context && (
                      <p className="text-xs text-slate-500">{story.context}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={critiquingId === story.id}
                      onClick={() => void handleRunCritique(story)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                    >
                      {critiquingId === story.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      AI Critique &amp; Tag
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete story ${story.title}`}
                      onClick={() =>
                        onChangeStories(stories.filter((s) => s.id !== story.id))
                      }
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <span className="font-semibold uppercase text-slate-400">Situation:</span>
                    <p className="mt-0.5 text-slate-700">{story.situation}</p>
                  </div>
                  <div>
                    <span className="font-semibold uppercase text-slate-400">Task:</span>
                    <p className="mt-0.5 text-slate-700">{story.task || "—"}</p>
                  </div>
                  <div>
                    <span className="font-semibold uppercase text-slate-400">Action:</span>
                    <p className="mt-0.5 text-slate-700">{story.action}</p>
                  </div>
                  <div>
                    <span className="font-semibold uppercase text-slate-400">Result:</span>
                    <p className="mt-0.5 text-slate-700">{story.result || "—"}</p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {story.requirement_ids.map((rId) => (
                    <span
                      key={rId}
                      className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700"
                    >
                      {rId}
                    </span>
                  ))}
                </div>

                {fb && (
                  <div className="mt-4 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-indigo-900">
                        STAR Specificity Score: {fb.specificity_score}/5
                      </span>
                      <span className="text-indigo-700">
                        Suggested tags: {fb.suggested_requirement_ids.join(", ") || "None"}
                      </span>
                    </div>
                    <p className="text-slate-700">{fb.critique}</p>
                    {fb.missing_signals.length > 0 && (
                      <p className="text-amber-800">
                        <span className="font-semibold">Missing:</span>{" "}
                        {fb.missing_signals.join("; ")}
                      </p>
                    )}
                    <p className="text-emerald-800">
                      <span className="font-semibold">Tip:</span> {fb.improved_result_tip}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
