import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import OpenAI from "openai";
import type { FetchFn } from "./util.ts";

export type LLMResult = { data: Record<string, unknown>; model: string; input_tokens: number; output_tokens: number };

export class LLMError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LLMError";
  }
}

export interface LLMClient {
  readonly model: string;
  completeJson(req: { system: string; user: string; maxTokens?: number }): Promise<LLMResult>;
}

export class DeepSeekClient implements LLMClient {
  readonly model: string;
  private client: OpenAI;

  constructor(opts: { apiKey: string; baseUrl: string; model: string; timeoutS?: number; fetch?: FetchFn }) {
    this.model = opts.model;
    this.client = new OpenAI({
      apiKey: opts.apiKey,
      baseURL: opts.baseUrl,
      timeout: (opts.timeoutS ?? 120) * 1000,
      maxRetries: 2,
      fetch: opts.fetch,
      // OpenCode Go rejects requests without a session id; other OpenAI-compatible APIs ignore it.
      defaultHeaders: { "x-opencode-session": `techscan-${randomUUID()}` },
    });
  }

  async completeJson(req: { system: string; user: string; maxTokens?: number }): Promise<LLMResult> {
    let resp;
    try {
      resp = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.user },
        ],
        temperature: 0,
        response_format: { type: "json_object" },
        reasoning_effort: "low",
        max_tokens: req.maxTokens ?? 8000,
      });
    } catch (err) {
      if (err instanceof OpenAI.APIError) throw new LLMError(err.message);
      throw err;
    }
    const choice = resp.choices[0];
    if (choice?.finish_reason === "length") throw new LLMError("Reply cut off at max_tokens");
    const content = choice?.message.content;
    if (content == null || content.trim() === "") throw new LLMError("Empty reply from model");
    let data: unknown;
    try {
      data = JSON.parse(content);
    } catch {
      throw new LLMError("Invalid JSON from model: " + content.slice(0, 200));
    }
    if (data === null || typeof data !== "object" || Array.isArray(data)) {
      throw new LLMError("Invalid JSON from model: " + content.slice(0, 200));
    }
    return {
      data: data as Record<string, unknown>,
      model: resp.model,
      input_tokens: resp.usage?.prompt_tokens ?? 0,
      output_tokens: resp.usage?.completion_tokens ?? 0,
    };
  }
}

export type FakeResponse = Record<string, unknown> | Error | ((system: string, user: string) => Record<string, unknown>);

/** Returns queued responses in order. An Error is thrown instead of returned; a function is called with
 *  (system, user) and its return value used. Returns { data, model: "fake-llm", input_tokens: 10, output_tokens: 5 };
 *  throws LLMError("FakeLLM has no responses left") when the queue is empty. */
export class FakeLLM implements LLMClient {
  readonly model = "fake-llm";
  readonly calls: [system: string, user: string][] = [];
  private responses: FakeResponse[];

  constructor(responses: FakeResponse[]) {
    this.responses = [...responses];
  }

  async completeJson(req: { system: string; user: string; maxTokens?: number }): Promise<LLMResult> {
    this.calls.push([req.system, req.user]);
    const next = this.responses.shift();
    if (next === undefined) throw new LLMError("FakeLLM has no responses left");
    if (next instanceof Error) throw next;
    const data = typeof next === "function" ? next(req.system, req.user) : next;
    return { data, model: "fake-llm", input_tokens: 10, output_tokens: 5 };
  }
}

export function loadPrompt(name: string): string {
  return readFileSync(new URL(`./prompts/${name}.md`, import.meta.url), "utf8");
}
