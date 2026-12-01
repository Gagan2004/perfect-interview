import { z } from "zod";

export type LlmProviderName = "gemini" | "groq";

export interface LlmConfig {
  providerMode?: "auto" | LlmProviderName;
  geminiApiKey?: string;
  geminiModel?: string;
  groqApiKey?: string;
  groqModel?: string;
  maxRpm?: number;
  maxTpm?: number;
  maxRetries?: number;
}

export interface LlmMessage {
  system: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
}

export interface LlmCallMetadata {
  provider: LlmProviderName;
  model: string;
  attempts: number;
}

class SlidingWindowRateLimiter {
  private requestTimestamps: number[] = [];
  private tokenEvents: { timestamp: number; tokens: number }[] = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly maxRpm: number,
    private readonly maxTpm: number
  ) {}

  async acquire(estimatedTokens: number): Promise<void> {
    const task = this.queue.then(() => this.waitForSlot(estimatedTokens));
    this.queue = task.catch(() => undefined);
    return task;
  }

  private async waitForSlot(estimatedTokens: number): Promise<void> {
    const safeTokens = Math.min(estimatedTokens, this.maxTpm);

    while (true) {
      const now = Date.now();
      const windowStart = now - 60_000;

      this.requestTimestamps = this.requestTimestamps.filter((t) => t > windowStart);
      this.tokenEvents = this.tokenEvents.filter((e) => e.timestamp > windowStart);

      const usedTokens = this.tokenEvents.reduce((sum, e) => sum + e.tokens, 0);
      const rpmOk = this.requestTimestamps.length < this.maxRpm;
      const tpmOk = usedTokens + safeTokens <= this.maxTpm;

      if (rpmOk && tpmOk) {
        this.requestTimestamps.push(now);
        this.tokenEvents.push({ timestamp: now, tokens: safeTokens });
        return;
      }

      const oldestReq = this.requestTimestamps[0] ?? now;
      const oldestTok = this.tokenEvents[0]?.timestamp ?? now;
      const waitMs = Math.max(
        500,
        Math.min(oldestReq + 60_000 - now, oldestTok + 60_000 - now) + 150
      );
      await sleep(waitMs);
    }
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function estimateTokens(text: string): number {
  return Math.max(64, Math.ceil(text.length / 4));
}

/**
 * Extracts raw JSON from a model response, stripping markdown code fences or
 * surrounding commentary if present.
 */
export function extractJsonFromText(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    return fenceMatch[1].trim();
  }

  const firstBrace = trimmed.indexOf("{");
  const firstBracket = trimmed.indexOf("[");
  let start = -1;
  let endChar = "}";

  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    start = firstBrace;
    endChar = "}";
  } else if (firstBracket !== -1) {
    start = firstBracket;
    endChar = "]";
  }

  if (start !== -1) {
    const end = trimmed.lastIndexOf(endChar);
    if (end > start) {
      return trimmed.slice(start, end + 1);
    }
  }

  return trimmed;
}

class ProviderHttpError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryAfterMs?: number
  ) {
    super(message);
  }
}

function parseRetryAfterMs(response: Response, bodyText: string): number | undefined {
  const header = response.headers.get("retry-after");
  if (header) {
    const secs = Number(header);
    if (!Number.isNaN(secs) && secs >= 0) {
      return Math.ceil(secs * 1000);
    }
    const dateMs = Date.parse(header);
    if (!Number.isNaN(dateMs)) {
      return Math.max(0, dateMs - Date.now());
    }
  }

  const geminiMatch = bodyText.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (geminiMatch) {
    return Math.ceil(Number(geminiMatch[1]) * 1000);
  }

  const textMatch = bodyText.match(/try again in (\d+(?:\.\d+)?)\s*(ms|s)/i);
  if (textMatch) {
    const val = Number(textMatch[1]);
    return textMatch[2].toLowerCase() === "ms" ? Math.ceil(val) : Math.ceil(val * 1000);
  }

  return undefined;
}

/**
 * Multi-provider LLM Gateway supporting Gemini primary + Groq fallback,
 * sliding-window RPM/TPM throttling, exponential backoff on 429/5xx,
 * and Zod-verified JSON generation with repair retries.
 */
export class LlmGateway {
  private readonly providerMode: "auto" | LlmProviderName;
  private readonly geminiApiKey: string;
  private readonly geminiModel: string;
  private readonly groqApiKey: string;
  private readonly groqModel: string;
  private readonly maxRetries: number;
  private readonly limiters: Record<LlmProviderName, SlidingWindowRateLimiter>;

  constructor(config: LlmConfig = {}) {
    this.providerMode =
      config.providerMode ??
      ((process.env.LLM_PROVIDER as "auto" | LlmProviderName | undefined) || "auto");
    this.geminiApiKey = config.geminiApiKey ?? process.env.GEMINI_API_KEY ?? "";
    this.geminiModel = config.geminiModel ?? process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
    this.groqApiKey = config.groqApiKey ?? process.env.GROQ_API_KEY ?? "";
    this.groqModel = config.groqModel ?? process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile";
    this.maxRetries = config.maxRetries ?? 4;

    const maxRpm = config.maxRpm ?? (Number(process.env.LLM_MAX_RPM) || 10);
    const maxTpm = config.maxTpm ?? (Number(process.env.LLM_MAX_TPM) || 120_000);

    this.limiters = {
      gemini: new SlidingWindowRateLimiter(maxRpm, maxTpm),
      groq: new SlidingWindowRateLimiter(Math.min(20, maxRpm * 2), Math.min(12_000, maxTpm)),
    };
  }

  getAvailableProviders(): LlmProviderName[] {
    const ordered: LlmProviderName[] = [];
    if (this.providerMode === "gemini") {
      if (this.geminiApiKey) ordered.push("gemini");
    } else if (this.providerMode === "groq") {
      if (this.groqApiKey) ordered.push("groq");
    } else {
      if (this.geminiApiKey) ordered.push("gemini");
      if (this.groqApiKey) ordered.push("groq");
    }
    return ordered;
  }

  async generateJson<T>(
    message: LlmMessage,
    schema: z.ZodType<T>
  ): Promise<{ data: T; meta: LlmCallMetadata }> {
    const providers = this.getAvailableProviders();
    if (providers.length === 0) {
      throw new Error(
        "LLM_NOT_CONFIGURED: Set GEMINI_API_KEY and/or GROQ_API_KEY in environment variables."
      );
    }

    let lastError: Error | null = null;

    for (const provider of providers) {
      try {
        const result = await this.callProviderWithSchemaRetry(provider, message, schema);
        return result;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
      }
    }

    throw lastError ?? new Error("LLM_CALL_FAILED: All configured providers failed.");
  }

  private async callProviderWithSchemaRetry<T>(
    provider: LlmProviderName,
    message: LlmMessage,
    schema: z.ZodType<T>
  ): Promise<{ data: T; meta: LlmCallMetadata }> {
    let currentPrompt = message.user;
    let totalAttempts = 0;

    for (let jsonAttempt = 0; jsonAttempt < 3; jsonAttempt++) {
      const { rawText, model, attempts } = await this.callProviderWithBackoff(provider, {
        ...message,
        user: currentPrompt,
      });
      totalAttempts += attempts;

      const cleaned = extractJsonFromText(rawText);
      try {
        const parsedJson = JSON.parse(cleaned);
        const validated = schema.safeParse(parsedJson);
        if (validated.success) {
          return {
            data: validated.data,
            meta: { provider, model, attempts: totalAttempts },
          };
        }
        const issueSummary = validated.error.issues
          .slice(0, 6)
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ");
        currentPrompt = `${message.user}\n\nPREVIOUS OUTPUT FAILED VALIDATION (${issueSummary}). Return ONLY valid JSON matching the requested schema exactly.`;
      } catch (parseErr) {
        currentPrompt = `${message.user}\n\nPREVIOUS OUTPUT WAS NOT VALID JSON (${
          parseErr instanceof Error ? parseErr.message : "parse error"
        }). Return ONLY a single valid JSON object with no markdown fences or extra text.`;
      }
    }

    throw new Error(
      `INVALID_MODEL_JSON: Provider ${provider} failed to return schema-valid JSON after 3 attempts.`
    );
  }

  private async callProviderWithBackoff(
    provider: LlmProviderName,
    message: LlmMessage
  ): Promise<{ rawText: string; model: string; attempts: number }> {
    const estTokens = estimateTokens(message.system + message.user) + (message.maxTokens ?? 1500);
    let attempts = 0;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      attempts++;
      await this.limiters[provider].acquire(estTokens);

      try {
        if (provider === "gemini") {
          const rawText = await this.invokeGemini(message);
          return { rawText, model: this.geminiModel, attempts };
        } else {
          const rawText = await this.invokeGroq(message);
          return { rawText, model: this.groqModel, attempts };
        }
      } catch (err) {
        const isHttp = err instanceof ProviderHttpError;
        const retryable =
          !isHttp || err.status === 429 || (err.status >= 500 && err.status < 600);

        if (!retryable || attempt === this.maxRetries) {
          throw err;
        }

        const baseBackoff = Math.min(30_000, 1500 * Math.pow(2, attempt));
        const jitter = Math.floor(Math.random() * 600);
        const waitMs = Math.max(baseBackoff + jitter, isHttp && err.retryAfterMs ? err.retryAfterMs : 0);
        await sleep(Math.min(waitMs, 45_000));
      }
    }

    throw new Error(`PROVIDER_EXHAUSTED: ${provider} retries exhausted`);
  }

  private async invokeGemini(message: LlmMessage): Promise<string> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.geminiModel
    )}:generateContent?key=${encodeURIComponent(this.geminiApiKey)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: message.system }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: message.user }],
          },
        ],
        generationConfig: {
          temperature: message.temperature ?? 0.2,
          maxOutputTokens: message.maxTokens ?? 4096,
          responseMimeType: "application/json",
        },
      }),
    });

    const bodyText = await response.text();
    if (!response.ok) {
      const retryAfterMs = parseRetryAfterMs(response, bodyText);
      throw new ProviderHttpError(
        `Gemini HTTP ${response.status}: ${bodyText.slice(0, 300)}`,
        response.status,
        retryAfterMs
      );
    }

    const payload = JSON.parse(bodyText) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error("Gemini returned empty response candidates");
    }
    return text;
  }

  private async invokeGroq(message: LlmMessage): Promise<string> {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.groqApiKey}`,
      },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model: this.groqModel,
        temperature: message.temperature ?? 0.2,
        max_tokens: message.maxTokens ?? 4096,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: message.system },
          { role: "user", content: message.user },
        ],
      }),
    });

    const bodyText = await response.text();
    if (!response.ok) {
      const retryAfterMs = parseRetryAfterMs(response, bodyText);
      throw new ProviderHttpError(
        `Groq HTTP ${response.status}: ${bodyText.slice(0, 300)}`,
        response.status,
        retryAfterMs
      );
    }

    const payload = JSON.parse(bodyText) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = payload.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error("Groq returned empty completion");
    }
    return text;
  }
}
