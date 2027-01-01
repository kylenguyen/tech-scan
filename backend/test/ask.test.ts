import { describe, expect, it } from "vitest";
import { z } from "zod";
import { askModel, ModelError } from "../src/ask.ts";
import { llmCalls } from "../src/db/schema.ts";
import { FakeLLM, LLMError } from "../src/llm.ts";
import { testDb } from "./helpers.ts";

describe("askModel", () => {
  it("returns the parsed reply and records the call", async () => {
    const db = testDb();
    const llm = new FakeLLM([{ value: 42 }]);

    const result = await askModel(db, llm, {
      purpose: "sort",
      prompt: "sort_v1",
      system: "system text",
      user: "user text",
      maxTokens: 1000,
      parse: (data) => z.object({ value: z.number() }).parse(data).value,
    });

    expect(result).toBe(42);
    expect(llm.calls).toEqual([["system text", "user text"]]);
    const rows = db.select().from(llmCalls).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      purpose: "sort",
      model: "fake-llm",
      prompt_version: "sort_v1",
      input_tokens: 10,
      output_tokens: 5,
      ok: true,
      error: null,
    });
  });

  it("asks again after an invalid reply", async () => {
    const db = testDb();
    const llm = new FakeLLM([{ value: "wrong" }, { value: 7 }]);

    const result = await askModel(db, llm, {
      purpose: "sort",
      prompt: "sort_v1",
      system: "system text",
      user: "base question",
      parse: (data) => z.object({ value: z.number() }).parse(data).value,
    });

    expect(result).toBe(7);
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[0][1]).toBe("base question");
    expect(llm.calls[1][1]).toContain("\n\nYour previous reply was invalid: ");
    expect(llm.calls[1][1].endsWith("\nReply again with one valid JSON object only.")).toBe(true);
    const rows = db.select().from(llmCalls).all();
    expect(rows).toHaveLength(2);
    expect(rows[0].ok).toBe(false);
    expect(rows[0].error).toBeTruthy();
    expect(rows[0].input_tokens).toBe(10);
    expect(rows[0].output_tokens).toBe(5);
    expect(rows[1].ok).toBe(true);
  });

  it("gives up after two failures", async () => {
    const db = testDb();
    const llm = new FakeLLM([new LLMError("first failure"), new LLMError("second failure")]);

    let caught: unknown;
    try {
      await askModel(db, llm, {
        purpose: "sort",
        prompt: "sort_v1",
        system: "system text",
        user: "user text",
        parse: (data) => data,
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ModelError);
    expect((caught as Error).message).toBe("second failure");
    const rows = db.select().from(llmCalls).all();
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.ok === false)).toBe(true);
    expect(rows[0].error).toBe("first failure");
    expect(rows[1].error).toBe("second failure");
  });
});
