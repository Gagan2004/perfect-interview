"use client";

import React from "react";
import { CheckCircle2, FileText, Layers } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

export function AuthEditorialPanel() {
  return (
    <div className="flex flex-col justify-between space-y-8">
      <div className="space-y-4">
        <div className="inline-flex items-center gap-2.5">
          <BrandMark />
          <span className="font-serif text-2xl font-medium tracking-tight text-ink">
            Trao Prep
          </span>
        </div>

        <h1 className="font-serif text-3xl font-medium leading-[1.15] tracking-tight text-ink sm:text-4xl">
          Walk into every interview with a{" "}
          <span className="italic text-accent">researched, rehearsed</span> dossier.
        </h1>

        <p className="max-w-md text-sm leading-relaxed text-ink-secondary">
          Paste any job description and company URL. Trao crawls their engineering &amp;
          hiring pages, verifies every must-have requirement, and turns passive reading into
          rubric-graded practice.
        </p>
      </div>

      {/* Static Editorial Dossier Preview */}
      <div className="surface-card hidden space-y-4 p-5 lg:block">
        <div className="flex items-center justify-between border-b border-subtle pb-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
              Sample Dossier · 5-Day Plan
            </p>
            <p className="mt-0.5 font-serif text-lg font-medium text-ink">
              Forward Deployed Engineer — QwikBuild
            </p>
          </div>
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            100% Covered
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-xs">
          <div className="surface-inset p-3">
            <div className="flex items-center gap-1.5 font-semibold text-ink">
              <FileText className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Company Brief
            </div>
            <p className="mt-1 text-[11px] text-muted">6 live pages crawled</p>
          </div>
          <div className="surface-inset p-3">
            <div className="flex items-center gap-1.5 font-semibold text-ink">
              <Layers className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Mock Coach
            </div>
            <p className="mt-1 text-[11px] text-muted">Rubric + follow-up probes</p>
          </div>
          <div className="surface-inset p-3">
            <div className="flex items-center gap-1.5 font-semibold text-ink">
              <CheckCircle2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              STAR Bank
            </div>
            <p className="mt-1 text-[11px] text-muted">Mapped to must-haves</p>
          </div>
        </div>
      </div>
    </div>
  );
}
