import { describe, expect, it } from "vitest";
import { DeepSeekClient, FakeLLM, LLMError, loadPrompt } from "../src/llm.ts";
import { fakeFetch } from "./helpers.ts";

function completion(content: string | null, finishReason = "stop") {
  return {
    id: "x",
    object: "chat.completion",
    created: 0,
    model: "deepseek-flash",
    choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: finishReason }],
    usage: { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17 },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("llm", () => {
  it("fake LLM plays its queue", async () => {
    const boom = new Error("boom");
    const llm = new FakeLLM([
      { ok: true },
      (system, user) => ({ echo: `${system}|${user}` }),
      boom,
    ]);
    const first = await llm.completeJson({ system: "s1", user: "u1" });
    expect(first).toEqual({ data: { ok: true }, model: "fake-llm", input_tokens: 10, output_tokens: 5 });
    const second = await llm.completeJson({ system: "s2", user: "u2" });
    expect(second.data).toEqual({ echo: "s2|u2" });
    await expect(llm.completeJson({ system: "s3", user: "u3" })).rejects.toBe(boom);
    const empty = await llm.completeJson({ system: "s4", user: "u4" }).catch((err) => err);
    expect(empty).toBeInstanceOf(LLMError);
    expect(empty.message).toBe("FakeLLM has no responses left");
    expect(llm.calls).toEqual([
      ["s1", "u1"],
      ["s2", "u2"],
      ["s3", "u3"],
      ["s4", "u4"],
    ]);
  });

  it("DeepSeek client success", async () => {
    let captured: unknown;
    const fetch = fakeFetch(async (req) => {
      captured = await req.json();
      return jsonResponse(completion('{"ok": true}'));
    });
    const llm = new DeepSeekClient({
      apiKey: "k",
      baseUrl: "https://api.deepseek.com",
      model: "deepseek-flash",
      fetch,
    });
    const result = await llm.completeJson({ system: "sys", user: "usr" });
    expect(result.data).toEqual({ ok: true });
    expect(result.model).toBe("deepseek-flash");
    expect(result.input_tokens).toBe(12);
    expect(result.output_tokens).toBe(5);
    expect(fetch.requests[0].url).toBe("https://api.deepseek.com/chat/completions");
    expect(fetch.requests[0].headers.get("x-opencode-session")).toMatch(/^techscan-[0-9a-f-]{36}$/);
    expect(captured).toMatchObject({
      model: "deepseek-flash",
      temperature: 0,
      response_format: { type: "json_object" },
      reasoning_effort: "low",
      max_tokens: 8000,
    });
  });

  it("DeepSeek client rejects invalid JSON", async () => {
    const fetch = fakeFetch(() => jsonResponse(completion("not json")));
    const llm = new DeepSeekClient({
      apiKey: "k",
      baseUrl: "https://api.deepseek.com",
      model: "deepseek-flash",
      fetch,
    });
    const err = await llm.completeJson({ system: "sys", user: "usr" }).catch((e) => e);
    expect(err).toBeInstanceOf(LLMError);
    expect(err.message.startsWith("Invalid JSON from model")).toBe(true);
  });

  it("DeepSeek client rejects a cut-off reply", async () => {
    const fetch = fakeFetch(() => jsonResponse(completion('{"ok": true}', "length")));
    const llm = new DeepSeekClient({
      apiKey: "k",
      baseUrl: "https://api.deepseek.com",
      model: "deepseek-flash",
      fetch,
    });
    const err = await llm.completeJson({ system: "sys", user: "usr" }).catch((e) => e);
    expect(err).toBeInstanceOf(LLMError);
    expect(err.message).toBe("Reply cut off at max_tokens");
  });

  it("DeepSeek client wraps API errors", async () => {
    const fetch = fakeFetch(() => jsonResponse({ error: { message: "bad" } }, 400));
    const llm = new DeepSeekClient({
      apiKey: "k",
      baseUrl: "https://api.deepseek.com",
      model: "deepseek-flash",
      fetch,
    });
    const err = await llm.completeJson({ system: "sys", user: "usr" }).catch((e) => e);
    expect(err).toBeInstanceOf(LLMError);
  });

  it("loads prompts", () => {
    const label = loadPrompt("label_v1");
    expect(label.startsWith("You describe emerging technologies")).toBe(true);
    expect(label).toContain("JSON");
    for (const name of ["check_v1", "label_v1", "original_v1", "sort_v1"]) {
      expect(loadPrompt(name)).toContain("JSON");
    }
  });
});
