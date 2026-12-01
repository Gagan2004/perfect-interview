import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { LlmGateway } from "../llm/gateway.js";
import { generateInterviewKit } from "../pipeline/orchestrator.js";
import {
  BatchInputArraySchema,
  BatchOutputSchema,
  type BatchCaseInput,
  type BatchCaseOutput,
  type BatchOutput,
} from "../schemas/kit.js";

function parseCliArgs(argv: string[]): { inputPath: string; outputPath: string } {
  let inputPath = "";
  let outputPath = "";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--input" && argv[i + 1]) {
      inputPath = argv[++i];
    } else if (arg.startsWith("--input=")) {
      inputPath = arg.slice("--input=".length);
    } else if (arg === "--output" && argv[i + 1]) {
      outputPath = argv[++i];
    } else if (arg.startsWith("--output=")) {
      outputPath = arg.slice("--output=".length);
    }
  }

  if (!inputPath || !outputPath) {
    throw new Error(
      "Usage: npm run evaluate -- --input <cases.json> --output <kits.json>"
    );
  }

  return {
    inputPath: path.resolve(process.cwd(), inputPath),
    outputPath: path.resolve(process.cwd(), outputPath),
  };
}

function classifyErrorCode(err: unknown): { code: string; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/^([A-Z0-9_]+):\s*(.*)$/);
  if (match) {
    return { code: match[1], message: match[2] || msg };
  }
  return { code: "PIPELINE_FAILED", message: msg };
}

export async function runBatchEvaluate(
  cases: BatchCaseInput[],
  llm?: LlmGateway
): Promise<BatchOutput> {
  const sharedGateway = llm ?? new LlmGateway();
  const results: BatchCaseOutput[] = [];

  // Bounded sequential/low-concurrency execution prevents bursting free-tier RPM/TPM limits
  for (const item of cases) {
    process.stderr.write(`[evaluate] Processing case ${item.id} (${item.company_url})...\n`);
    try {
      const { kit } = await generateInterviewKit(
        {
          jd: item.jd,
          company_url: item.company_url,
          days: item.days,
        },
        {
          llm: sharedGateway,
          allowPrivateHosts: true,
          onProgress: (ev) => {
            process.stderr.write(`  [${item.id}] ${ev.percent}% ${ev.stage}: ${ev.message}\n`);
          },
        }
      );

      results.push({
        id: item.id,
        status: "ok",
        kit,
        error: null,
      });
    } catch (err) {
      const classified = classifyErrorCode(err);
      process.stderr.write(
        `  [${item.id}] FAILED (${classified.code}): ${classified.message}\n`
      );
      results.push({
        id: item.id,
        status: "failed",
        kit: null,
        error: classified,
      });
    }
  }

  const output: BatchOutput = {
    version: "1.0",
    generated_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    kits: results,
  };

  return BatchOutputSchema.parse(output);
}

async function main() {
  const { inputPath, outputPath } = parseCliArgs(process.argv.slice(2));
  const rawInput = await fs.readFile(inputPath, "utf8");
  const parsedJson = JSON.parse(rawInput);
  const cases = BatchInputArraySchema.parse(parsedJson);

  const output = await runBatchEvaluate(cases);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(output, null, 2), "utf8");

  const okCount = output.kits.filter((k) => k.status === "ok").length;
  const failCount = output.kits.length - okCount;
  process.stderr.write(
    `[evaluate] Wrote ${output.kits.length} kit(s) (${okCount} ok, ${failCount} failed) to ${outputPath}\n`
  );
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]).endsWith(path.join("cli", "evaluate.ts"));

if (isEntrypoint) {
  main().catch((err) => {
    process.stderr.write(
      `[evaluate] Fatal error: ${err instanceof Error ? err.message : String(err)}\n`
    );
    process.exit(1);
  });
}
