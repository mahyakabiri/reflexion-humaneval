/**
 * Minimal client for any OpenAI-compatible Chat Completions endpoint.
 * Works with Ollama (`http://host.docker.internal:11434/v1`) and with hosted APIs.
 *
 * Uses Node's built-in fetch, so there is no SDK dependency.
 */
import type { LlmConfig } from "../config/env.ts";

export type Role = "system" | "user" | "assistant";

export interface ChatMessage {
  role: Role;
  content: string;
}

export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  /** Ollama and OpenAI accept a seed for (best-effort) reproducibility. */
  seed?: number;
  stop?: string[];
}

export interface ChatResult {
  content: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
}

export interface LlmClientOptions {
  /** Per-request timeout. Local 7B models can be slow on long prompts. */
  timeoutMs?: number;
  /** Retries on network errors, timeouts, 429 and 5xx. */
  maxRetries?: number;
  /** Injected for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
}

/** Usage counters, so a run can report how many tokens it spent. */
export interface UsageTotals {
  calls: number;
  promptTokens: number;
  completionTokens: number;
}

export class LlmClient {
  readonly model: string;
  readonly usage: UsageTotals = { calls: 0, promptTokens: 0, completionTokens: 0 };

  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: typeof fetch;

  constructor(config: LlmConfig, options: LlmClientOptions = {}) {
    this.baseUrl = config.baseUrl;
    this.apiKey = config.apiKey;
    this.model = config.model;
    this.timeoutMs = options.timeoutMs ?? 120_000;
    this.maxRetries = options.maxRetries ?? 3;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async chat(messages: ChatMessage[], options: ChatOptions = {}): Promise<ChatResult> {
    const body = {
      model: this.model,
      messages,
      temperature: options.temperature ?? 0,
      ...(options.maxTokens !== undefined && { max_tokens: options.maxTokens }),
      ...(options.seed !== undefined && { seed: options.seed }),
      ...(options.stop !== undefined && { stop: options.stop }),
      stream: false,
    };

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (attempt > 0) {
        // Exponential backoff: 1s, 2s, 4s, ...
        await sleep(1000 * 2 ** (attempt - 1));
      }
      const started = Date.now();
      try {
        const res = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(this.timeoutMs),
        });

        if (!res.ok) {
          const text = await res.text();
          const error = new LlmHttpError(res.status, text);
          if (isRetryableStatus(res.status)) {
            lastError = error;
            continue;
          }
          throw error;
        }

        const json = (await res.json()) as ChatCompletionResponse;
        const content = json.choices?.[0]?.message?.content ?? "";
        const promptTokens = json.usage?.prompt_tokens ?? 0;
        const completionTokens = json.usage?.completion_tokens ?? 0;

        this.usage.calls += 1;
        this.usage.promptTokens += promptTokens;
        this.usage.completionTokens += completionTokens;

        return { content, promptTokens, completionTokens, latencyMs: Date.now() - started };
      } catch (error) {
        if (error instanceof LlmHttpError) throw error; // non-retryable HTTP error
        lastError = error; // network error or timeout: retry
      }
    }
    throw new Error(`LLM request failed after ${this.maxRetries + 1} attempts: ${String(lastError)}`);
  }
}

export class LlmHttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`LLM HTTP ${status}: ${body.slice(0, 500)}`);
    this.name = "LlmHttpError";
  }
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: string } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
