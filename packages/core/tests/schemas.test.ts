import { describe, expect, it } from "vitest";
import { validateKitIntegrity, type Kit } from "../src/schemas/kit.js";

function makeValidKit(): Kit {
  return {
    source: {
      company: "Acme",
      company_url: "https://acme.example.com",
      role: "Software Engineer",
      location: "Remote",
      jd_chars: 120,
      researched_at: "2026-12-01T00:00:00Z",
      pages_used: ["https://acme.example.com"],
    },
    company_brief: {
      summary: "Builds developer tools.",
      what_they_do: "CLI and cloud tooling.",
      sources: ["https://acme.example.com"],
    },
    role: {
      title: "Software Engineer",
      seniority: "Mid",
      responsibilities: ["Build APIs"],
      requirements: [
        { id: "r1", text: "TypeScript", kind: "technical", priority: "must" },
      ],
    },
    questions: [
      {
        id: "q1",
        requirement_ids: ["r1"],
        category: "technical",
        prompt: "Explain TypeScript generics.",
        answer_outline: "Type parameters and constraints.",
        difficulty: 2,
      },
    ],
    flashcards: [
      {
        id: "f1",
        front: "What is a generic constraint?",
        back: "Using extends to bound type parameters.",
        requirement_ids: ["r1"],
      },
    ],
    schedule: {
      days_available: 2,
      days: [
        { day: 1, focus: "Technical Deep Dive", question_ids: ["q1"], minutes: 20 },
        { day: 2, focus: "Review", question_ids: ["q1"], minutes: 15 },
      ],
    },
    coverage: {
      uncovered_requirement_ids: [],
      passes: 1,
    },
  };
}

describe("validateKitIntegrity", () => {
  it("accepts a valid Appendix A kit", () => {
    const res = validateKitIntegrity(makeValidKit());
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it("rejects non-integer schedule minutes", () => {
    const kit = makeValidKit();
    kit.schedule.days[0].minutes = 22.5;
    const res = validateKitIntegrity(kit);
    expect(res.valid).toBe(false);
  });

  it("rejects dangling question_ids in schedule", () => {
    const kit = makeValidKit();
    kit.schedule.days[0].question_ids.push("q999");
    const res = validateKitIntegrity(kit);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes("q999"))).toBe(true);
  });

  it("rejects dangling requirement_ids on questions", () => {
    const kit = makeValidKit();
    kit.questions[0].requirement_ids.push("r404");
    const res = validateKitIntegrity(kit);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes("r404"))).toBe(true);
  });
});
