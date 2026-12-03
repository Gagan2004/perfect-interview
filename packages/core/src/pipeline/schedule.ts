import type { Question, QuestionCategory, Requirement, Schedule, ScheduleDay } from "../schemas/kit.js";

interface ScoredQuestion {
  question: Question;
  priorityScore: number;
  coversMust: boolean;
  estimatedMinutes: number;
}

const CATEGORY_ORDER_WEIGHT: Record<QuestionCategory, number> = {
  technical: 4,
  "system-design": 3,
  behavioural: 2,
  "company-fit": 1,
};

function estimateQuestionMinutes(difficulty: 1 | 2 | 3, category: QuestionCategory): number {
  const base = difficulty === 3 ? 25 : difficulty === 2 ? 18 : 12;
  const bonus = category === "system-design" ? 5 : 0;
  return base + bonus;
}

function buildDayFocus(questions: Question[], isReviewDay: boolean): string {
  if (questions.length === 0) return "General Review & Rest";
  const counts = new Map<QuestionCategory, number>();
  for (const q of questions) {
    counts.set(q.category, (counts.get(q.category) ?? 0) + 1);
  }
  const topCategories = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([cat]) => formatCategoryLabel(cat));

  const prefix = isReviewDay ? "Spaced Review: " : "";
  return `${prefix}${topCategories.join(" & ")}`;
}

function formatCategoryLabel(cat: QuestionCategory): string {
  switch (cat) {
    case "technical":
      return "Technical Deep Dive";
    case "system-design":
      return "System Design";
    case "behavioural":
      return "Behavioural Stories";
    case "company-fit":
      return "Company & Role Fit";
  }
}

/**
 * Deterministically allocates questions across exactly `daysAvailable` days.
 * - Pure arithmetic & priority sorting (never delegated to an LLM).
 * - Guarantees `days.length === daysAvailable`.
 * - Guarantees every `must` requirement appears in the schedule when at least one
 *   question covers it.
 * - Front-loads harder and higher-priority (`must`) questions earlier in the plan.
 * - Uses integer minutes on every day.
 */
export function allocateSchedule(
  questions: Question[],
  requirements: Requirement[],
  daysAvailable: number
): Schedule {
  const safeDays = Math.max(1, Math.floor(daysAvailable));

  if (questions.length === 0) {
    const emptyDays: ScheduleDay[] = Array.from({ length: safeDays }, (_, idx) => ({
      day: idx + 1,
      focus: "Role Review & Self-Assessment",
      question_ids: [],
      minutes: 30,
    }));
    return { days_available: safeDays, days: emptyDays };
  }

  const reqPriority = new Map<string, "must" | "nice">();
  for (const r of requirements) {
    reqPriority.set(r.id, r.priority);
  }

  // Score and sort questions so must-have + harder questions appear first
  const scored: ScoredQuestion[] = questions.map((q) => {
    const coversMust = q.requirement_ids.some((id) => reqPriority.get(id) === "must");
    const mustCount = q.requirement_ids.filter((id) => reqPriority.get(id) === "must").length;
    const priorityScore =
      (coversMust ? 1000 : 0) +
      mustCount * 100 +
      q.difficulty * 30 +
      CATEGORY_ORDER_WEIGHT[q.category];

    return {
      question: q,
      priorityScore,
      coversMust,
      estimatedMinutes: estimateQuestionMinutes(q.difficulty, q.category),
    };
  });

  scored.sort((a, b) => b.priorityScore - a.priorityScore);

  const dayBuckets: ScoredQuestion[][] = Array.from({ length: safeDays }, () => []);

  if (safeDays <= scored.length) {
    // Distribute across all available days, packing early days slightly denser
    // for must-haves while ensuring sorted priority order lands front-loaded.
    const total = scored.length;
    for (let i = 0; i < total; i++) {
      const targetDay = Math.min(safeDays - 1, Math.floor((i * safeDays) / total));
      dayBuckets[targetDay].push(scored[i]);
    }
  } else {
    // More days than unique questions (e.g., 30-day or 60-day prep plan):
    // Phase 1: Front-load new material across the first ~65% of days (at least 1 per day
    // up to scored.length), keeping higher-priority items earliest.
    const coreSpan = Math.min(scored.length, Math.max(1, Math.ceil(safeDays * 0.65)));
    for (let i = 0; i < scored.length; i++) {
      const dayIdx = Math.min(coreSpan - 1, Math.floor((i * coreSpan) / scored.length));
      dayBuckets[dayIdx].push(scored[i]);
    }

    // Ensure no empty days in coreSpan
    let cursor = 0;
    for (let d = 0; d < coreSpan; d++) {
      if (dayBuckets[d].length === 0) {
        dayBuckets[d].push(scored[cursor % scored.length]);
        cursor++;
      }
    }

    // Phase 2: Fill remaining days with spaced review cycles prioritizing must-haves & hard items
    const reviewPool = scored.filter((s) => s.coversMust || s.question.difficulty >= 2);
    const activePool = reviewPool.length > 0 ? reviewPool : scored;

    for (let d = coreSpan; d < safeDays; d++) {
      const isFinalDay = d === safeDays - 1;
      if (isFinalDay) {
        // Light confidence recap of top must-have items on final day
        const topRecap = activePool.slice(0, Math.min(3, activePool.length));
        dayBuckets[d].push(...topRecap);
      } else {
        const itemsPerReviewDay = Math.min(2, activePool.length);
        for (let k = 0; k < itemsPerReviewDay; k++) {
          const idx = ((d - coreSpan) * itemsPerReviewDay + k) % activePool.length;
          const candidate = activePool[idx];
          if (!dayBuckets[d].some((x) => x.question.id === candidate.question.id)) {
            dayBuckets[d].push(candidate);
          }
        }
      }
    }
  }

  const coreCutoff = safeDays > scored.length ? scored.length : safeDays;
  const days: ScheduleDay[] = dayBuckets.map((items, idx) => {
    const isReview = safeDays > scored.length && idx >= coreCutoff;
    const isFinalDay = idx === safeDays - 1 && safeDays > 1;
    const studyTasks = buildStudyTasksForDay(
      idx,
      safeDays,
      items.map((x) => x.question),
      isReview,
      isFinalDay
    );
    const taskMinutes = studyTasks.length * 10;
    const rawMinutes = items.reduce((sum, item) => sum + item.estimatedMinutes, 0) + taskMinutes;
    const minutes = Math.max(20, Math.round(isReview ? rawMinutes * 0.85 : rawMinutes));
    const focus =
      idx === safeDays - 1 && safeDays > 1 && safeDays > scored.length
        ? "Final Light Recap & Readiness Check"
        : buildDayFocus(
            items.map((x) => x.question),
            isReview
          );

    return {
      day: idx + 1,
      focus,
      question_ids: items.map((x) => x.question.id),
      minutes,
      study_tasks: studyTasks,
    };
  });

  return {
    days_available: safeDays,
    days,
  };
}

function buildStudyTasksForDay(
  dayIndex: number,
  totalDays: number,
  questions: Question[],
  isReview: boolean,
  isFinalDay: boolean
): string[] {
  const tasks: string[] = [];
  if (dayIndex === 0) {
    tasks.push("Review Company Brief, crawled product pages, and Role Playbook rounds");
  }
  const hasCodingOrDebug = questions.some(
    (q) => q.drill_type === "coding" || q.drill_type === "debugging" || q.category === "technical"
  );
  const hasDesign = questions.some(
    (q) => q.category === "system-design" || q.drill_type === "architecture"
  );
  const hasBehavioral = questions.some(
    (q) => q.category === "behavioural" || q.category === "company-fit"
  );

  if (hasCodingOrDebug) {
    tasks.push("Write & time-box your answer in Mock Coach; check edge cases against the rubric");
  }
  if (hasDesign) {
    tasks.push("Sketch architecture diagram, failure modes, and idempotency/retry strategy");
  }
  if (hasBehavioral) {
    tasks.push("Draft or refine 1 STAR story in Story Bank mapped to today's requirements");
  }
  if (isReview) {
    tasks.push("Run Practice Mode prioritizing Needs Work & unpracticed flashcards");
  }
  if (isFinalDay || totalDays === 1) {
    tasks.push("Review Questions to Ask Interviewers & export 1-Page Cheat Sheet");
  }
  return tasks.slice(0, 3);
}
