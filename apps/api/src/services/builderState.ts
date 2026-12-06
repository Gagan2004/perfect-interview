import {
  analyzeCoverage,
  allocateSchedule,
  type Kit,
  type QuestionCategory,
} from "@trao/core";
import type { KitBuilderMeta, MockAttemptEntry, StarStoryEntry } from "../models/Kit.js";

/**
 * Initializes provenance metadata for a freshly generated kit.
 */
export function buildInitialMeta(kit: Kit): KitBuilderMeta {
  const now = new Date().toISOString();
  const questions: KitBuilderMeta["questions"] = {};
  kit.questions.forEach((q, idx) => {
    questions[q.id] = {
      origin: "generated",
      edited: false,
      pinned: false,
      order: idx,
      updatedAt: now,
    };
  });

  const flashcards: KitBuilderMeta["flashcards"] = {};
  kit.flashcards.forEach((fc, idx) => {
    flashcards[fc.id] = {
      origin: "generated",
      edited: false,
      pinned: false,
      order: idx,
      updatedAt: now,
    };
  });

  return {
    companyBrief: {
      origin: "generated",
      edited: false,
      pinned: false,
      updatedAt: now,
    },
    questions,
    flashcards,
    practice: {},
    storyBank: [],
    mockAttempts: {},
  };
}

/**
 * Normalizes persisted builder metadata so optional/minimized nested maps
 * (`practice`, `questions`, `flashcards`, `storyBank`, `mockAttempts`, `companyBrief`)
 * are always defined when `meta` is non-null.
 */
export function normalizeMeta(
  meta: KitBuilderMeta | null | undefined,
  kit?: Kit | null
): KitBuilderMeta | null {
  if (!meta) return null;
  const fallback = kit ? buildInitialMeta(kit) : null;
  return {
    companyBrief: meta.companyBrief ??
      fallback?.companyBrief ?? {
        origin: "generated",
        edited: false,
        pinned: false,
        updatedAt: new Date().toISOString(),
      },
    questions: meta.questions ?? fallback?.questions ?? {},
    flashcards: meta.flashcards ?? fallback?.flashcards ?? {},
    practice: meta.practice ?? {},
    storyBank: meta.storyBank ?? [],
    mockAttempts: meta.mockAttempts ?? {},
  };
}

/**
 * Identifies all question IDs in the target category that MUST survive regeneration
 * (user-created, user-edited, or explicitly pinned).
 */
export function getPreservedQuestionIds(
  kit: Kit,
  meta: KitBuilderMeta | null,
  category: QuestionCategory
): Set<string> {
  const preserved = new Set<string>();
  if (!meta) return preserved;

  for (const q of kit.questions) {
    if (q.category !== category) continue;
    const prov = meta.questions?.[q.id];
    if (prov && (prov.origin === "user" || prov.edited || prov.pinned)) {
      preserved.add(q.id);
    }
  }
  return preserved;
}

/**
 * Updates provenance metadata after a category regeneration without losing
 * user-created, edited, or pinned metadata in the target or other categories.
 */
export function mergeMetaAfterCategoryRegen(
  oldMeta: KitBuilderMeta | null,
  updatedKit: Kit,
  addedQuestionIds: string[],
  removedQuestionIds: string[]
): KitBuilderMeta {
  const normalized = normalizeMeta(oldMeta, updatedKit);
  const base = normalized ? structuredClone(normalized) : buildInitialMeta(updatedKit);
  const now = new Date().toISOString();

  for (const removedId of removedQuestionIds) {
    delete base.questions[removedId];
  }

  const addedSet = new Set(addedQuestionIds);
  updatedKit.questions.forEach((q, idx) => {
    if (addedSet.has(q.id) || !base.questions[q.id]) {
      base.questions[q.id] = {
        origin: "generated",
        edited: false,
        pinned: false,
        order: idx,
        updatedAt: now,
      };
    } else {
      base.questions[q.id].order = idx;
    }
  });

  return base;
}

export interface BuilderMutationInput {
  company_brief?: {
    summary?: string;
    what_they_do?: string;
    hiring_process?: string;
    public_discussion?: string;
    pinned?: boolean;
  };
  questions?: Kit["questions"];
  questionMetaOverrides?: Record<
    string,
    Partial<{ origin: "generated" | "user"; edited: boolean; pinned: boolean }>
  >;
  flashcards?: Kit["flashcards"];
  flashcardMetaOverrides?: Record<
    string,
    Partial<{ origin: "generated" | "user"; edited: boolean; pinned: boolean }>
  >;
  days_available?: number;
  reallocate_schedule?: boolean;
  storyBank?: StarStoryEntry[];
  playbook?: Kit["playbook"];
}

/**
 * Applies user edits, reorders, category moves, manual additions/deletions,
 * and pin toggles while keeping deterministic coverage, schedule integrity,
 * and provenance tracking consistent.
 */
export function applyBuilderMutations(
  currentKit: Kit,
  currentMeta: KitBuilderMeta | null,
  patch: BuilderMutationInput
): { kit: Kit; meta: KitBuilderMeta } {
  const now = new Date().toISOString();
  const nextKit: Kit = structuredClone(currentKit);
  const normalized = normalizeMeta(currentMeta, currentKit);
  const nextMeta: KitBuilderMeta = normalized
    ? structuredClone(normalized)
    : buildInitialMeta(currentKit);

  if (patch.company_brief) {
    const b = patch.company_brief;
    let briefContentChanged = false;
    if (typeof b.summary === "string" && b.summary !== nextKit.company_brief.summary) {
      nextKit.company_brief.summary = b.summary;
      briefContentChanged = true;
    }
    if (
      typeof b.what_they_do === "string" &&
      b.what_they_do !== nextKit.company_brief.what_they_do
    ) {
      nextKit.company_brief.what_they_do = b.what_they_do;
      briefContentChanged = true;
    }
    if (
      typeof b.hiring_process === "string" &&
      b.hiring_process !== nextKit.company_brief.hiring_process
    ) {
      nextKit.company_brief.hiring_process = b.hiring_process;
      briefContentChanged = true;
    }
    if (
      typeof b.public_discussion === "string" &&
      b.public_discussion !== nextKit.company_brief.public_discussion
    ) {
      nextKit.company_brief.public_discussion = b.public_discussion;
      briefContentChanged = true;
    }
    if (briefContentChanged) {
      nextMeta.companyBrief.edited = true;
      nextMeta.companyBrief.updatedAt = now;
    }
    if (typeof b.pinned === "boolean") {
      nextMeta.companyBrief.pinned = b.pinned;
      nextMeta.companyBrief.updatedAt = now;
    }
  }

  if (patch.questions) {
    const prevById = new Map(currentKit.questions.map((q) => [q.id, q]));
    const nextIds = new Set(patch.questions.map((q) => q.id));

    for (const oldId of Object.keys(nextMeta.questions)) {
      if (!nextIds.has(oldId)) {
        delete nextMeta.questions[oldId];
      }
    }

    patch.questions.forEach((q, idx) => {
      const prev = prevById.get(q.id);
      const override = patch.questionMetaOverrides?.[q.id];
      const existing = nextMeta.questions[q.id];

      if (!prev) {
        nextMeta.questions[q.id] = {
          origin: override?.origin ?? "user",
          edited: override?.edited ?? true,
          pinned: override?.pinned ?? true,
          order: idx,
          updatedAt: now,
        };
      } else {
        const contentChanged =
          prev.prompt !== q.prompt ||
          prev.answer_outline !== q.answer_outline ||
          prev.category !== q.category ||
          prev.difficulty !== q.difficulty ||
          JSON.stringify(prev.requirement_ids) !== JSON.stringify(q.requirement_ids);

        nextMeta.questions[q.id] = {
          origin: override?.origin ?? existing?.origin ?? "generated",
          edited: override?.edited ?? (existing?.edited || contentChanged),
          pinned: override?.pinned ?? existing?.pinned ?? false,
          order: idx,
          updatedAt: contentChanged || override ? now : existing?.updatedAt ?? now,
        };
      }
    });

    nextKit.questions = patch.questions;

    // Recompute deterministic coverage
    const cov = analyzeCoverage(nextKit.role.requirements, nextKit.questions);
    nextKit.coverage = {
      ...nextKit.coverage,
      uncovered_requirement_ids: cov.uncoveredRequirementIds,
    };

    // Prune deleted question IDs from schedule days so referential integrity holds
    const validQIds = new Set(nextKit.questions.map((q) => q.id));
    nextKit.schedule.days = nextKit.schedule.days.map((d) => ({
      ...d,
      question_ids: d.question_ids.filter((id) => validQIds.has(id)),
    }));
  } else if (patch.questionMetaOverrides) {
    for (const [qId, override] of Object.entries(patch.questionMetaOverrides)) {
      if (nextMeta.questions[qId]) {
        nextMeta.questions[qId] = {
          ...nextMeta.questions[qId],
          ...override,
          updatedAt: now,
        };
      }
    }
  }

  if (patch.flashcards) {
    const prevById = new Map(currentKit.flashcards.map((f) => [f.id, f]));
    const nextIds = new Set(patch.flashcards.map((f) => f.id));

    for (const oldId of Object.keys(nextMeta.flashcards)) {
      if (!nextIds.has(oldId)) {
        delete nextMeta.flashcards[oldId];
        delete nextMeta.practice[oldId];
      }
    }

    patch.flashcards.forEach((fc, idx) => {
      const prev = prevById.get(fc.id);
      const override = patch.flashcardMetaOverrides?.[fc.id];
      const existing = nextMeta.flashcards[fc.id];

      if (!prev) {
        nextMeta.flashcards[fc.id] = {
          origin: override?.origin ?? "user",
          edited: override?.edited ?? true,
          pinned: override?.pinned ?? true,
          order: idx,
          updatedAt: now,
        };
      } else {
        const contentChanged =
          prev.front !== fc.front ||
          prev.back !== fc.back ||
          JSON.stringify(prev.requirement_ids) !== JSON.stringify(fc.requirement_ids);

        nextMeta.flashcards[fc.id] = {
          origin: override?.origin ?? existing?.origin ?? "generated",
          edited: override?.edited ?? (existing?.edited || contentChanged),
          pinned: override?.pinned ?? existing?.pinned ?? false,
          order: idx,
          updatedAt: contentChanged || override ? now : existing?.updatedAt ?? now,
        };
      }
    });

    nextKit.flashcards = patch.flashcards;
  } else if (patch.flashcardMetaOverrides) {
    for (const [fId, override] of Object.entries(patch.flashcardMetaOverrides)) {
      if (nextMeta.flashcards[fId]) {
        nextMeta.flashcards[fId] = {
          ...nextMeta.flashcards[fId],
          ...override,
          updatedAt: now,
        };
      }
    }
  }

  if (patch.storyBank) {
    const validReqIds = new Set(nextKit.role.requirements.map((r) => r.id));
    nextMeta.storyBank = patch.storyBank.map((s) => ({
      ...s,
      requirement_ids: s.requirement_ids.filter((id) => validReqIds.has(id)),
      updatedAt: s.updatedAt || now,
    }));
  }

  if (patch.playbook) {
    nextKit.playbook = patch.playbook;
  }

  if (patch.reallocate_schedule || typeof patch.days_available === "number") {
    const targetDays =
      typeof patch.days_available === "number"
        ? Math.max(1, Math.min(60, Math.floor(patch.days_available)))
        : nextKit.schedule.days_available;
    nextKit.schedule = allocateSchedule(
      nextKit.questions,
      nextKit.role.requirements,
      targetDays
    );
  }

  return { kit: nextKit, meta: nextMeta };
}

/**
 * Records a text-based mock interview attempt and evaluation feedback for a question.
 */
export function recordMockAttempt(
  meta: KitBuilderMeta | null,
  kit: Kit,
  questionId: string,
  attempt: Omit<MockAttemptEntry, "id" | "createdAt">
): { meta: KitBuilderMeta; entry: MockAttemptEntry } {
  const normalized = normalizeMeta(meta, kit);
  const nextMeta = normalized ? structuredClone(normalized) : buildInitialMeta(kit);
  if (!nextMeta.mockAttempts) {
    nextMeta.mockAttempts = {};
  }
  const existing = nextMeta.mockAttempts[questionId] ?? [];
  const entry: MockAttemptEntry = {
    ...attempt,
    id: `m${existing.length + 1}_${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  nextMeta.mockAttempts[questionId] = [entry, ...existing].slice(0, 10);
  return { meta: nextMeta, entry };
}

/**
 * Updates flashcard practice confidence and computes next spaced-repetition due time.
 */
export function updatePracticeProgress(
  meta: KitBuilderMeta | null,
  kit: Kit,
  flashcardId: string,
  confidence: 1 | 2 | 3
): KitBuilderMeta {
  const normalized = normalizeMeta(meta, kit);
  const nextMeta = normalized ? structuredClone(normalized) : buildInitialMeta(kit);
  const existing = nextMeta.practice[flashcardId];
  const attempts = (existing?.attempts ?? 0) + 1;
  const nowMs = Date.now();

  let offsetHours = 4;
  if (confidence === 2) {
    offsetHours = 24 * Math.min(3, attempts);
  } else if (confidence === 3) {
    offsetHours = 72 * Math.min(4, attempts);
  }

  nextMeta.practice[flashcardId] = {
    confidence,
    attempts,
    lastPracticedAt: new Date(nowMs).toISOString(),
    nextDueAt: new Date(nowMs + offsetHours * 3600 * 1000).toISOString(),
  };

  return nextMeta;
}
