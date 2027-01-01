import { ZodError } from "zod";
import type { Db } from "./db/index.ts";
import { llmCalls } from "./db/schema.ts";
import { LLMError, type LLMClient, type LLMResult } from "./llm.ts";

export type Purpose = "sort" | "check" | "original" | "label";

/** Thrown when the model gave no usable reply twice. */
export class ModelError extends Error {}

function errorText(err: unknown): string {
  if (err instanceof ZodError) {
    return err.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

function retryUser(baseUser: string, reason: string): string {
  return (
    baseUser +
    "\n\nYour previous reply was invalid: " +
    reason.slice(0, 500) +
    "\nReply again with one valid JSON object only."
  );
}

/** One question, asked again once after an LLMError or a ZodError from `parse`. Every call is saved in llm_calls. */
export async function askModel<T>(
  db: Db,
  llm: LLMClient,
  req: {
    purpose: Purpose;
    prompt: string;
    system: string;
    user: string;
    maxTokens?: number;
    parse: (data: unknown) => T;
  },
): Promise<T> {
  let user = req.user;
  for (let attempt = 0; attempt < 2; attempt++) {
    let result: LLMResult;
    try {
      result = await llm.completeJson({ system: req.system, user, maxTokens: req.maxTokens });
    } catch (err) {
      const reason = errorText(err);
      db.insert(llmCalls)
        .values({
          purpose: req.purpose,
          model: llm.model,
          prompt_version: req.prompt,
          input_tokens: 0,
          output_tokens: 0,
          ok: false,
          error: reason,
        })
        .run();
      if (!(err instanceof LLMError)) throw err;
      if (attempt === 1) throw new ModelError(reason);
      user = retryUser(req.user, reason);
      continue;
    }

    try {
      const value = req.parse(result.data);
      db.insert(llmCalls)
        .values({
          purpose: req.purpose,
          model: llm.model,
          prompt_version: req.prompt,
          input_tokens: result.input_tokens,
          output_tokens: result.output_tokens,
          ok: true,
          error: null,
        })
        .run();
      return value;
    } catch (err) {
      const reason = errorText(err);
      db.insert(llmCalls)
        .values({
          purpose: req.purpose,
          model: llm.model,
          prompt_version: req.prompt,
          input_tokens: result.input_tokens,
          output_tokens: result.output_tokens,
          ok: false,
          error: reason,
        })
        .run();
      if (!(err instanceof ZodError)) throw err;
      if (attempt === 1) throw new ModelError(reason);
      user = retryUser(req.user, reason);
    }
  }
  throw new ModelError("No usable reply");
}
