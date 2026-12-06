import { describe, expect, it } from "vitest";
import { regenerateQuestionCategory, type Kit, type LlmGateway, type LlmMessage } from "@trao/core";
import {
  applyBuilderMutations,
  buildInitialMeta,
  getPreservedQuestionIds,
  mergeMetaAfterCategoryRegen,
  normalizeMeta,
  recordMockAttempt,
  updatePracticeProgress,
} from "../src/services/builderState.js";
import { z } from "zod";

function sampleKit(): Kit {
  return {
    source: {
      company: "Acme",
      company_url: "https://acme.com",
      role: "Fullstack Engineer",
      location: "Remote",
      jd_chars: 300,
      researched_at: "2026-12-01T00:00:00Z",
      pages_used: ["https://acme.com"],
    },
    company_brief: {
      summary: "Initial summary",
      what_they_do: "Analytics",
      sources: ["https://acme.com"],
    },
    role: {
      title: "Fullstack Engineer",
      seniority: "Senior",
      responsibilities: ["Ship features"],
      requirements: [
        { id: "r1", text: "React", kind: "technical", priority: "must" },
        { id: "r2", text: "Mentorship", kind: "behavioural", priority: "must" },
      ],
    },
    questions: [
      {
        id: "q1",
        requirement_ids: ["r1"],
        category: "technical",
        prompt: "Generated React Q1 (unpinned)",
        answer_outline: "Outline 1",
        difficulty: 2,
      },
      {
        id: "q2",
        requirement_ids: ["r1"],
        category: "technical",
        prompt: "Generated React Q2 (will be pinned)",
        answer_outline: "Outline 2",
        difficulty: 3,
      },
      {
        id: "q3",
        requirement_ids: ["r2"],
        category: "behavioural",
        prompt: "Behavioural Q3",
        answer_outline: "Outline 3",
        difficulty: 2,
      },
    ],
    flashcards: [
      { id: "f1", front: "Card 1", back: "Ans 1", requirement_ids: ["r1"] },
    ],
    schedule: {
      days_available: 2,
      days: [
        { day: 1, focus: "Technical", question_ids: ["q1", "q2"], minutes: 40 },
        { day: 2, focus: "Behavioural", question_ids: ["q3"], minutes: 20 },
      ],
    },
    coverage: { uncovered_requirement_ids: [], passes: 1 },
  };
}

describe("Builder provenance & section regeneration", () => {
  it("preserves user-created, edited, and pinned questions during category regeneration", async () => {
    const kit = sampleKit();
    let meta = buildInitialMeta(kit);

    // Pin q2 and add a custom user question q4 in technical category, and edit q3 in behavioural
    const mutated = applyBuilderMutations(kit, meta, {
      questions: [
        kit.questions[0],
        kit.questions[1],
        { ...kit.questions[2], prompt: "Edited Behavioural Q3" },
        {
          id: "q4",
          requirement_ids: ["r1"],
          category: "technical",
          prompt: "User-written technical question",
          answer_outline: "Custom answer",
          difficulty: 3,
        },
      ],
      questionMetaOverrides: {
        q2: { pinned: true },
        q4: { origin: "user", edited: true, pinned: true },
      },
    });

    meta = mutated.meta;
    expect(meta.questions.q3.edited).toBe(true);
    expect(meta.questions.q2.pinned).toBe(true);
    expect(meta.questions.q4.origin).toBe("user");

    const preserved = getPreservedQuestionIds(mutated.kit, meta, "technical");
    expect(preserved.has("q1")).toBe(false); // unpinned, unedited generated
    expect(preserved.has("q2")).toBe(true); // pinned
    expect(preserved.has("q4")).toBe(true); // user-written

    const mockLlm = {
      async generateJson<T>(_msg: LlmMessage, schema: z.ZodType<T>) {
        return {
          data: schema.parse({
            questions: [
              {
                requirement_ids: ["r1"],
                category: "technical",
                prompt: "Freshly regenerated technical question",
                answer_outline: "Fresh outline",
                difficulty: 2,
              },
            ],
          }),
          meta: { provider: "gemini", model: "mock", attempts: 1 },
        };
      },
    } as unknown as LlmGateway;

    const regen = await regenerateQuestionCategory({
      kit: mutated.kit,
      category: "technical",
      preservedQuestionIds: preserved,
      llm: mockLlm,
    });

    const nextMeta = mergeMetaAfterCategoryRegen(
      meta,
      regen.kit,
      regen.addedQuestionIds,
      regen.removedQuestionIds
    );

    const prompts = regen.kit.questions.map((q) => q.prompt);
    expect(prompts).not.toContain("Generated React Q1 (unpinned)");
    expect(prompts).toContain("Generated React Q2 (will be pinned)");
    expect(prompts).toContain("User-written technical question");
    expect(prompts).toContain("Edited Behavioural Q3");
    expect(prompts).toContain("Freshly regenerated technical question");
    expect(nextMeta.questions.q1).toBeUndefined();
    expect(nextMeta.questions.q2.pinned).toBe(true);
    expect(nextMeta.questions.q4.origin).toBe("user");
  });

  it("tracks confidence-weighted spaced repetition due times", () => {
    const kit = sampleKit();
    const meta = buildInitialMeta(kit);
    const low = updatePracticeProgress(meta, kit, "f1", 1);
    const high = updatePracticeProgress(meta, kit, "f1", 3);

    expect(Date.parse(low.practice.f1.nextDueAt)).toBeLessThan(
      Date.parse(high.practice.f1.nextDueAt)
    );
  });

  it("persists STAR storyBank entries (filtering unknown reqs) and records mockAttempts", () => {
    const kit = sampleKit();
    const meta = buildInitialMeta(kit);

    const withStory = applyBuilderMutations(kit, meta, {
      storyBank: [
        {
          id: "s1",
          title: "Migrated dashboard state",
          context: "Acme Intern",
          situation: "Slow page reloads",
          task: "Improve state sync",
          action: "I introduced optimistic updates",
          result: "Cut perceived latency by 60%",
          requirement_ids: ["r1", "r999"],
          updatedAt: "2026-12-03T00:00:00Z",
        },
      ],
    });

    expect(withStory.meta.storyBank?.[0].requirement_ids).toEqual(["r1"]);

    const mocked = recordMockAttempt(withStory.meta, withStory.kit, "q1", {
      answer: "I used React hooks with memoized selectors.",
      score: 4,
      verdict: "Strong Hire Signal",
      strengths: ["Clear state ownership"],
      gaps: ["Mention error boundary fallback"],
      nextFollowUp: "How do you handle optimistic rollback?",
      modelTip: "Include rollback state snapshot.",
    });

    expect(mocked.meta.mockAttempts?.q1).toHaveLength(1);
    expect(mocked.meta.mockAttempts?.q1[0].score).toBe(4);
  });

  it("normalizes minimized meta objects where Mongoose stripped empty practice/mockAttempts maps", () => {
    const kit = sampleKit();
    const initial = buildInitialMeta(kit);
    const minimized = {
      companyBrief: initial.companyBrief,
      questions: initial.questions,
      flashcards: initial.flashcards,
    } as unknown as typeof initial;

    const normalized = normalizeMeta(minimized, kit);
    expect(normalized?.practice).toEqual({});
    expect(normalized?.mockAttempts).toEqual({});
    expect(normalized?.storyBank).toEqual([]);

    const practiced = updatePracticeProgress(minimized, kit, "f1", 2);
    expect(practiced.practice.f1.confidence).toBe(2);

    const edited = applyBuilderMutations(kit, minimized, {
      flashcards: kit.flashcards.filter((f) => f.id !== "f1"),
    });
    expect(edited.kit.flashcards).toEqual([]);
  });
});
