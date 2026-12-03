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
} from "lucide-react";
import type { KitData, RoleArchetype } from "@/lib/types";

const ARCHETYPE_TACTICS: Record<RoleArchetype, { title: string; points: string[] }> = {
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
      <section className="surface-card border-dashed border-accent/40 bg-accent-soft/40 p-8 text-center">
        <Compass className="mx-auto h-8 w-8 text-accent" aria-hidden="true" />
        <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight text-ink">
          Practical Role Playbook Not Generated Yet
        </h2>
        <p className="mx-auto mt-1.5 max-w-lg text-[15px] leading-relaxed text-ink-secondary">
          Generate expected interview rounds, curated hands-on study resources, and grounded
          questions to ask interviewers—without touching your existing questions or edits.
        </p>
        <button
          type="button"
          disabled={regenerating}
          onClick={onGeneratePlaybook}
          className="btn-primary mt-5"
        >
          {regenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Building Playbook...
            </>
          ) : (
            <>
              <Compass className="h-4 w-4" aria-hidden="true" />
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
      <div className="surface-card flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-accent" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold tracking-tight text-ink">{tactics.title}</h2>
          </div>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-ink-secondary">
            {tactics.points.map((pt, i) => (
              <li key={i}>{pt}</li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          disabled={regenerating}
          onClick={onGeneratePlaybook}
          className="btn-secondary shrink-0"
        >
          {regenerating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Refresh Playbook
        </button>
      </div>

      <div className="surface-card p-6">
        <h3 className="font-display text-lg font-semibold tracking-tight text-ink">
          Expected Interview Loop ({playbook.interview_rounds.length} rounds)
        </h3>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {playbook.interview_rounds.map((r, idx) => (
            <div key={idx} className="surface-inset p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[15px] font-semibold text-ink">
                  {idx + 1}. {r.round}
                </span>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                      r.inferred
                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                        : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {r.inferred ? "Standard Inferred" : "Site Verified"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-muted">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {r.duration_minutes}m
                  </span>
                </div>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-accent">{r.format}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">{r.focus}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="surface-card p-6">
        <div className="flex items-center gap-2">
          <BookOpenCheck className="h-5 w-5 text-emerald-500" aria-hidden="true" />
          <h3 className="font-display text-lg font-semibold tracking-tight text-ink">
            Hands-On Study Resources &amp; Drills
          </h3>
        </div>
        <div className="mt-4 space-y-3">
          {playbook.study_resources.map((res, idx) => (
            <div key={idx} className="surface-inset p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-[15px] font-semibold text-ink">{res.topic}</h4>
                <div className="flex flex-wrap gap-1">
                  {res.requirement_ids.map((rId) => (
                    <span
                      key={rId}
                      className="rounded-md border border-subtle bg-surface px-2 py-0.5 font-mono text-xs text-ink-secondary"
                    >
                      {rId}
                    </span>
                  ))}
                </div>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                <span className="font-semibold text-ink">Action:</span> {res.action}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-sm">
                <span className="text-muted">
                  Study search:{" "}
                  <code className="rounded-md border border-subtle bg-surface px-2 py-0.5 font-mono text-xs text-ink-secondary">
                    {res.resource_query}
                  </code>
                </span>
                {res.official_docs_url && /^https?:\/\//i.test(res.official_docs_url) && (
                  <a
                    href={res.official_docs_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                  >
                    Verified Docs/Source
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="surface-card p-6">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-accent" aria-hidden="true" />
          <h3 className="font-display text-lg font-semibold tracking-tight text-ink">
            Smart Questions to Ask the Interviewer
          </h3>
        </div>
        <div className="mt-4 space-y-3">
          {playbook.questions_to_ask.map((qa, idx) => (
            <div key={idx} className="surface-inset p-4">
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold uppercase text-accent">
                Ask {qa.target}
              </span>
              <p className="mt-2 text-[15px] font-semibold text-ink">{qa.question}</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                <span className="font-semibold text-ink">Why it lands:</span> {qa.why_it_lands}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
