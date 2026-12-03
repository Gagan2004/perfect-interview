import http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runBatchEvaluate } from "../src/cli/evaluate.js";
import type { LlmGateway, LlmMessage } from "../src/llm/gateway.js";
import { BatchOutputSchema } from "../src/schemas/kit.js";
import { z } from "zod";

describe("runBatchEvaluate", () => {
  let server: http.Server;
  let companyUrl: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === "/robots.txt") {
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end("User-agent: *\nAllow: /\n");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end("<html><body><h1>Local Co</h1><p>API developer tools.</p></body></html>");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as { port: number };
    companyUrl = `http://127.0.0.1:${addr.port}/`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  const mockLlm = {
    async generateJson<T>(message: LlmMessage, schema: z.ZodType<T>) {
      if (message.user.includes('type="job_description"')) {
        return {
          data: schema.parse({
            company: "Local Co",
            role: "API Engineer",
            location: "Remote",
            seniority: "Mid",
            responsibilities: ["Build REST APIs"],
            thin_jd: false,
            requirements: [
              { id: "r1", text: "Node.js", kind: "technical", priority: "must" },
            ],
          }),
          meta: { provider: "gemini", model: "mock", attempts: 1 },
        };
      }
      if (message.user.includes('type="crawled_pages"')) {
        return {
          data: schema.parse({
            company_name: "Local Co",
            summary: "Local Co builds API developer tools.",
            what_they_do: "API developer tools.",
            hiring_process: "No public hiring process page discovered on company site.",
            public_discussion: "No public interview discussions were found for this company.",
          }),
          meta: { provider: "gemini", model: "mock", attempts: 1 },
        };
      }
      if (message.user.includes("Requirements to cover") || message.user.includes("UNCOVERED")) {
        const catMatch = message.system.match(/designing "([^"]+)"/);
        const category = catMatch?.[1] ?? "technical";
        return {
          data: schema.parse({
            questions: [
              {
                requirement_ids: ["r1"],
                category,
                prompt: `Question for ${category}`,
                answer_outline: "Answer outline.",
                difficulty: 2,
              },
            ],
          }),
          meta: { provider: "gemini", model: "mock", attempts: 1 },
        };
      }
      return {
        data: schema.parse({
          flashcards: [
            { front: "Core skill?", back: "Node.js", requirement_ids: ["r1"] },
          ],
        }),
        meta: { provider: "gemini", model: "mock", attempts: 1 },
      };
    },
  } as unknown as LlmGateway;

  it("produces Appendix B output and continues after individual case failure", async () => {
    const out = await runBatchEvaluate(
      [
        {
          id: "case-01",
          jd: "API Engineer\nMust know Node.js and REST APIs.",
          company_url: companyUrl,
          days: 4,
        },
        {
          id: "case-02",
          jd: "",
          company_url: companyUrl,
          days: 3,
        },
      ],
      mockLlm
    );

    const parsed = BatchOutputSchema.safeParse(out);
    expect(parsed.success).toBe(true);
    expect(out.kits).toHaveLength(2);
    expect(out.kits[0].status).toBe("ok");
    if (out.kits[0].status === "ok") {
      expect(out.kits[0].kit.schedule.days).toHaveLength(4);
    }
    expect(out.kits[1].status).toBe("failed");
    if (out.kits[1].status === "failed") {
      expect(out.kits[1].error.code).toBe("EMPTY_JD");
    }
  }, 15_000);
});
