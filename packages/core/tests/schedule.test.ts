import { describe, expect, it } from "vitest";
import { allocateSchedule } from "../src/pipeline/schedule.js";
import type { Question, Requirement } from "../src/schemas/kit.js";

const SAMPLE_REQS: Requirement[] = [
  { id: "r1", text: "5+ years TypeScript & Node.js", kind: "technical", priority: "must" },
  { id: "r2", text: "PostgreSQL query optimization", kind: "technical", priority: "must" },
  { id: "r3", text: "Mentoring junior engineers", kind: "behavioural", priority: "must" },
  { id: "r4", text: "GraphQL federation exposure", kind: "technical", priority: "nice" },
];

const SAMPLE_QUESTIONS: Question[] = [
  {
    id: "q1",
    requirement_ids: ["r1"],
    category: "technical",
    prompt: "Explain event loop phases and backpressure in Node.js streams.",
    answer_outline: "Timers, poll, check, stream highWaterMark.",
    difficulty: 3,
  },
  {
    id: "q2",
    requirement_ids: ["r2"],
    category: "system-design",
    prompt: "Design an indexing strategy for a multi-tenant write-heavy table.",
    answer_outline: "Composite B-tree, partial indexes, VACUUM tuning.",
    difficulty: 3,
  },
  {
    id: "q3",
    requirement_ids: ["r3"],
    category: "behavioural",
    prompt: "Describe a time you helped a teammate grow through code review.",
    answer_outline: "STAR story focusing on empathy and concrete outcome.",
    difficulty: 2,
  },
  {
    id: "q4",
    requirement_ids: ["r4"],
    category: "technical",
    prompt: "What are trade-offs of GraphQL federation vs REST BFF?",
    answer_outline: "Schema governance, N+1, caching.",
    difficulty: 1,
  },
];

describe("allocateSchedule", () => {
  it.each([1, 5, 14, 60])("spans exactly %i days with integer minutes", (days) => {
    const schedule = allocateSchedule(SAMPLE_QUESTIONS, SAMPLE_REQS, days);
    expect(schedule.days_available).toBe(days);
    expect(schedule.days).toHaveLength(days);

    const scheduledQIds = new Set<string>();
    for (let i = 0; i < schedule.days.length; i++) {
      const day = schedule.days[i];
      expect(day.day).toBe(i + 1);
      expect(Number.isInteger(day.minutes)).toBe(true);
      expect(day.minutes).toBeGreaterThan(0);
      expect(day.focus.length).toBeGreaterThan(0);
      expect(day.question_ids.length).toBeGreaterThan(0);
      expect(Array.isArray(day.study_tasks)).toBe(true);
      expect((day.study_tasks ?? []).length).toBeGreaterThan(0);
      for (const qId of day.question_ids) scheduledQIds.add(qId);
    }

    // Every must-have requirement must appear somewhere in the schedule
    const mustReqIds = SAMPLE_REQS.filter((r) => r.priority === "must").map((r) => r.id);
    for (const rId of mustReqIds) {
      const coveredInSchedule = [...scheduledQIds].some((qId) => {
        const q = SAMPLE_QUESTIONS.find((item) => item.id === qId);
        return q?.requirement_ids.includes(rId);
      });
      expect(coveredInSchedule).toBe(true);
    }
  });

  it("front-loads must-have high-difficulty questions before nice-to-have low-difficulty ones", () => {
    const schedule = allocateSchedule(SAMPLE_QUESTIONS, SAMPLE_REQS, 4);
    const dayOf = (qId: string) =>
      schedule.days.find((d) => d.question_ids.includes(qId))?.day ?? 999;

    expect(dayOf("q1")).toBeLessThan(dayOf("q4"));
    expect(dayOf("q2")).toBeLessThan(dayOf("q4"));
  });
});
