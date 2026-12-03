"use client";

import React from "react";
import {
  BookOpenCheck,
  Clock,
  Compass,
  ExternalLink,
  HelpCircle,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { KitData, RoleArchetype } from "@/lib/types";

const ARCHETYPE_TACTICS: Record<
  RoleArchetype,
  { title: string; points: string[] }
> = {
  "fde-solutions": {
    title: "Forward Deployed / Solutions Engineering Playbook",
    points: [
      "Start with Discovery: Ask 3 clarifying questions on workflow bottlenecks, data volume, and existing tools before proposing architecture.",
      "Push back constructively: Propose a sharp V1 scope that ships in days rather than over-engineering edge features.",
      "Bridge prototype to production: Highlight auth, idempotency, retries, observability, and real customer adoption metrics.",
    ],
  },
  "ml-ai": {
    title: "AI / ML Engineering Playbook",
    points: [
      "Ground decisions in evals: Define offline golden sets and online failure metrics before tuning prompts or models.",
      "Address reliability: Structured schema validation, rate-limit backoff, streaming chunk recovery, and cost/latency budgets.",
    ],
  },
  "product-eng": {
    title: "Product Engineering Playbook",
    points: [
      "Tie technical trade-offs directly to user-facing latency, UX clarity, and iteration velocity.",
      "Demonstrate end-to-end ownership from schema design to client state and instrumentation.",
    ],
  },
  swe: {
    title: "Software Engineering Playbook",
    points: [
      "Clarify constraints first (scale, consistency, SLAs) before jumping into implementation.",
      "Call out edge cases, failure modes, testing strategy, and clean modular boundaries.",
    ],
  },
  general: {
    title: "Role Execution Playbook",
    points: [
      "Lead with clarity and structured trade-offs backed by concrete past examples.",
      "Connect every technical choice back to business and user outcomes.",
    ],
  },
};

export function PlaybookSection({
  kit,
  regenerating,
  onGeneratePlaybook,
}: {
  kit: KitData;
  regenerating: boolean;
  onGeneratePlaybook: () => void;
}) {
  const playbook = kit.playbook;

  if (!playbook) {
    return (
      <section className="rounded-2xl border border-dashed border-indigo-300 bg-indigo-50/40 p-8 text-center">
        <Sparkles className="mx-auto h-8 w-8 text-indigo-600" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">
          Practical Role Playbook Not Generated Yet
        </h2>
        <p className="mx-auto mt-1 max-w-lg text-sm text-slate-600">
          Generate expected interview rounds, curated hands-on study resources, and grounded
          questions to ask interviewers—without touching your existing questions or edits.
        </p>
        <button
          type="button"
          disabled={regenerating}
          onClick={onGeneratePlaybook}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
        >
          {regenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Building Playbook...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Generate Playbook &amp; Study Resources
            </>
          )}
        </button>
      </section>
    );
  }

  const tactics = ARCHETYPE_TACTICS[playbook.role_archetype] ?? ARCHETYPE_TACTICS.general;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-semibold text-slate-900">{tactics.title}</h2>
          </div>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
            {tactics.points.map((pt, i) => (
              <li key={i}>{pt}</li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          disabled={regenerating}
          onClick={onGeneratePlaybook}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {regenerating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Refresh Playbook
        </button>
      </div>

      {/* Interview Rounds */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-semibold text-slate-900">
          Expected Interview Loop ({playbook.interview_rounds.length} rounds)
        </h3>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {playbook.interview_rounds.map((r, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  {idx + 1}. {r.round}
                </span>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      r.inferred
                        ? "bg-amber-50 text-amber-800"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {r.inferred ? "Standard Inferred" : "Site Verified"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <Clock className="h-3 w-3" />
                    {r.duration_minutes}m
                  </span>
                </div>
              </div>
              <p className="mt-1 text-xs font-medium text-indigo-700">{r.format}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{r.focus}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Curated Study Resources */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <BookOpenCheck className="h-5 w-5 text-emerald-600" />
          <h3 className="text-base font-semibold text-slate-900">
            Hands-On Study Resources &amp; Drills
          </h3>
        </div>
        <div className="mt-4 space-y-3">
          {playbook.study_resources.map((res, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">{res.topic}</h4>
                <div className="flex flex-wrap gap-1">
                  {res.requirement_ids.map((rId) => (
                    <span
                      key={rId}
                      className="rounded bg-white px-2 py-0.5 font-mono text-xs text-slate-600 border border-slate-200"
                    >
                      {rId}
                    </span>
                  ))}
                </div>
              </div>
              <p className="mt-1.5 text-xs text-slate-700">
                <span className="font-semibold">Action:</span> {res.action}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <span className="text-slate-500">
                  Study search: <code className="rounded bg-slate-200/70 px-1.5 py-0.5">{res.resource_query}</code>
                </span>
                {res.official_docs_url && /^https?:\/\//i.test(res.official_docs_url) && (
                  <a
                    href={res.official_docs_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                  >
                    Verified Docs/Source
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Questions to Ask Interviewers */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-indigo-600" />
          <h3 className="text-base font-semibold text-slate-900">
            Smart Questions to Ask the Interviewer
          </h3>
        </div>
        <div className="mt-4 space-y-3">
          {playbook.questions_to_ask.map((qa, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-indigo-700">
                  Ask {qa.target}
                </span>
              </div>
              <p className="mt-2 text-sm font-medium text-slate-900">{qa.question}</p>
              <p className="mt-1 text-xs text-slate-600">
                <span className="font-semibold">Why it lands:</span> {qa.why_it_lands}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
