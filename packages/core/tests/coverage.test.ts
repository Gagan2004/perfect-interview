import http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { analyzeCoverage } from "../src/pipeline/coverage.js";
import { generateInterviewKit } from "../src/pipeline/orchestrator.js";
import type { LlmGateway, LlmMessage } from "../src/llm/gateway.js";
import type { Question, Requirement } from "../src/schemas/kit.js";
import { z } from "zod";

describe("analyzeCoverage", () => {
  it("deterministically detects uncovered must and nice requirements", () => {
    const reqs: Requirement[] = [
      { id: "r1", text: "React", kind: "technical", priority: "must" },
      { id: "r2", text: "SQL", kind: "technical", priority: "must" },
      { id: "r3", text: "Docker", kind: "domain", priority: "nice" },
    ];
    const questions: Question[] = [
      {
        id: "q1",
        requirement_ids: ["r1", "r999"],
        category: "technical",
        prompt: "React hooks?",
        answer_outline: "Rules of hooks",
        difficulty: 2,
      },
    ];

    const res = analyzeCoverage(reqs, questions);
    expect(res.coveredRequirementIds).toEqual(["r1"]);
    expect(res.uncoveredRequirementIds).toEqual(["r2", "r3"]);
    expect(res.uncoveredMustIds).toEqual(["r2"]);
    expect(res.uncoveredNiceIds).toEqual(["r3"]);
  });
});

describe("generateInterviewKit multi-pass coverage & edge cases", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === "/robots.txt") {
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end("User-agent: *\nAllow: /\n");
        return;
      }
      if (req.url === "/hiring") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end("<html><body><h1>How We Hire</h1><p>Take-home project followed by system design.</p></body></html>");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(
        `<html><head><title>Acme</title></head><body><h1>Acme Telemetry</h1><p>We build developer analytics.</p><a href="hiring">How we hire</a></body></html>`
      );
    });
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}/`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  function createMockLlm(thin = false): LlmGateway {
    return {
      async generateJson<T>(message: LlmMessage, schema: z.ZodType<T>) {
        // 1. JD Extraction
        if (message.user.includes('type="job_description"')) {
          const payload = thin
            ? {
                company: "Acme",
                role: "Backend Engineer",
                location: "Not specified",
                seniority: "Not specified",
                responsibilities: ["Build backend services"],
                thin_jd: true,
                requirements: [
                  { id: "r1", text: "Backend development", kind: "technical", priority: "must" },
                ],
              }
            : {
                company: "Acme",
                role: "Senior Backend Engineer",
                location: "Not specified",
                seniority: "Senior",
                responsibilities: ["Design APIs", "Mentor engineers"],
                thin_jd: false,
                requirements: [
                  { id: "r1", text: "Node.js & TypeScript", kind: "technical", priority: "must" },
                  { id: "r2", text: "Distributed PostgreSQL", kind: "technical", priority: "must" },
                  { id: "r3", text: "Cross-team mentoring", kind: "behavioural", priority: "must" },
                ],
              };
          return {
            data: schema.parse(payload),
            meta: { provider: "gemini", model: "mock", attempts: 1 },
          };
        }

        // 2. Company Brief
        if (message.user.includes('type="crawled_pages"')) {
          const payload = {
            company_name: "Acme",
            summary: "Acme builds developer analytics. Hiring includes a take-home and system design.",
            what_they_do: "Developer telemetry and analytics platform.",
            hiring_process: "Take-home project followed by system design.",
            public_discussion: "No public interview discussions were found for this company.",
            discovered_location: thin ? "" : "Bangalore (on-site)",
          };
          return {
            data: schema.parse(payload),
            meta: { provider: "gemini", model: "mock", attempts: 1 },
          };
        }

        // 3. Gap closure pass: intentionally fills r2 & r3!
        if (message.user.includes("UNCOVERED REQUIREMENTS")) {
          const payload = {
            questions: [
              {
                requirement_ids: ["r2"],
                category: "system-design",
                prompt: "How would you partition a multi-tenant PostgreSQL database?",
                answer_outline: "Tenant sharding key, read replicas, connection pooling.",
                difficulty: 3,
              },
              {
                requirement_ids: ["r3"],
                category: "behavioural",
                prompt: "Tell me about mentoring an engineer across teams.",
                answer_outline: "Situation, mentorship cadence, measurable growth.",
                difficulty: 2,
              },
            ],
          };
          return {
            data: schema.parse(payload),
            meta: { provider: "gemini", model: "mock", attempts: 1 },
          };
        }

        // 4. Category question generation (deliberately omits r2 & r3 on pass 1 to test second-pass repair!)
        if (message.user.includes("Requirements to cover in this category")) {
          const catMatch = message.system.match(/designing "([^"]+)"/);
          const cat = (catMatch?.[1] ?? "technical") as Question["category"];
          const payload = {
            questions: [
              {
                requirement_ids: ["r1"],
                category: cat,
                prompt: `Sample ${cat} question covering r1.`,
                answer_outline: "Clear explanation and trade-offs.",
                difficulty: 2,
              },
            ],
          };
          return {
            data: schema.parse(payload),
            meta: { provider: "gemini", model: "mock", attempts: 1 },
          };
        }

        // 5. Playbook
        if (message.user.includes('type="company_playbook_context"')) {
          const pbPayload = {
            role_archetype: "swe",
            interview_rounds: [
              {
                round: "Technical Deep Dive",
                format: "Live coding & architecture",
                duration_minutes: 60,
                focus: "Node.js & PostgreSQL",
                inferred: false,
              },
            ],
            questions_to_ask: [
              {
                question: "How do you validate telemetry schema changes safely?",
                why_it_lands: "Shows production reliability mindset.",
                target: "engineer",
              },
            ],
            study_resources: [
              {
                topic: "PostgreSQL Indexing",
                requirement_ids: ["r1"],
                action: "Benchmark composite vs partial indexes on 100k rows.",
                resource_query: "postgresql partial index vs composite index",
              },
            ],
          };
          return {
            data: schema.parse(pbPayload),
            meta: { provider: "gemini", model: "mock", attempts: 1 },
          };
        }

        // 6. Flashcards
        const fcPayload = {
          flashcards: [
            {
              front: "What is Acme's hiring sequence?",
              back: "Take-home project followed by system design.",
              requirement_ids: ["r1"],
            },
          ],
        };
        return {
          data: schema.parse(fcPayload),
          meta: { provider: "gemini", model: "mock", attempts: 1 },
        };
      },
    } as unknown as LlmGateway;
  }

  it("closes uncovered requirements in a genuine second pass, enriches location, and avoids cross-category duplication", async () => {
    const seenPromptsAvoidCounts: number[] = [];
    const baseLlm = createMockLlm(false);
    const spyLlm = {
      async generateJson<T>(message: LlmMessage, schema: z.ZodType<T>) {
        if (message.user.includes("Requirements to cover in this category")) {
          const matches = message.system.match(/Sample .*? question covering r1\./g) ?? [];
          seenPromptsAvoidCounts.push(matches.length);
        }
        return baseLlm.generateJson(message, schema);
      },
    } as unknown as LlmGateway;

    const out = await generateInterviewKit(
      {
        jd: "Senior Backend Engineer\nLocation: Not specified\nMust have Node.js, Distributed PostgreSQL, and mentoring.",
        company_url: baseUrl,
        days: 5,
      },
      {
        llm: spyLlm,
        allowPrivateHosts: true,
        cachedDiscussion: { found: false, items: [], warnings: [] },
      }
    );

    expect(out.kit.coverage.passes).toBe(2);
    expect(out.kit.coverage.uncovered_requirement_ids).toEqual([]);
    expect(out.kit.source.pages_used.some((u) => u.endsWith("/hiring"))).toBe(true);
    expect(out.kit.source.location).toBe("Bangalore (on-site)");
    expect(out.kit.playbook?.interview_rounds).toHaveLength(1);
    expect(seenPromptsAvoidCounts[seenPromptsAvoidCounts.length - 1]).toBeGreaterThan(0);
    expect(out.kit.schedule.days).toHaveLength(5);
  });

  it("handles unreachable sites non-fatally and thin JDs honestly", async () => {
    const out = await generateInterviewKit(
      {
        jd: "Backend Engineer needed.",
        company_url: "http://127.0.0.1:59999/",
        days: 3,
      },
      {
        llm: createMockLlm(true),
        allowPrivateHosts: true,
        cachedDiscussion: { found: false, items: [], warnings: [] },
      }
    );

    expect(out.kit.source.thin_jd).toBe(true);
    expect(out.kit.source.pages_used).toEqual([]);
    expect(out.warnings.length).toBeGreaterThan(0);
    expect(out.kit.schedule.days).toHaveLength(3);
  });
});
