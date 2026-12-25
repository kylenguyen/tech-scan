import { asc, eq, inArray } from "drizzle-orm";
import { ZodError } from "zod";
import type { Db } from "../db/index.ts";
import { documents, extractions, llmCalls, sources } from "../db/schema.ts";
import { documentsByLane, MAX_TECH_AGE_DAYS, shareByLane } from "../lanes.ts";
import { LLMError, loadPrompt, type LLMClient, type LLMResult } from "../llm.ts";
import { renderPrompt } from "../prompts.ts";
import type { Kind } from "../taxonomy.ts";
import { mapLimit, ymd } from "../util.ts";
import { prescreen } from "./prescreen.ts";
import { applyQuoteCheck } from "./quotecheck.ts";
import { ExtractionOutputSchema, parseTechnologyOutput, type Evidence, type QuotedField } from "./schema.ts";

export const PROMPT_VERSION = "extract_v1";
export const TECH_PROMPT_VERSION = "extract_tech_v1";
export const MAX_TEXT_CHARS = 30_000;

export type ExtractStats = {
  rejected: number;
  extracted: number;
  not_initiative: number;
  failed: number;
  evidence: number;
  input_tokens: number;
  output_tokens: number;
};

type ParsedOutput = { evidence: Evidence[]; tooEarly: number };
type Reader = { version: string; system: string; parse(data: unknown): ParsedOutput };

type CallOutcome =
  | { output: ParsedOutput; error?: undefined; results: LLMResult[] }
  | { output?: undefined; error: unknown; results: LLMResult[] };

function errorText(err: unknown): string {
  if (err instanceof ZodError) {
    return err.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

function userMessage(
  doc: typeof documents.$inferSelect,
  sourceName: string,
): string {
  const text = (doc.text ?? "").slice(0, MAX_TEXT_CHARS);
  return [
    `Source: ${sourceName}`,
    `URL: ${doc.url}`,
    `Title: ${doc.title ?? "unknown"}`,
    `Published: ${doc.published_at ? ymd(doc.published_at) : "unknown"}`,
    `Language: ${doc.language ?? "unknown"}`,
    "",
    "Page text:",
    text,
  ].join("\n");
}

function tooOld(doc: typeof documents.$inferSelect): boolean {
  if (doc.published_at === null || doc.fetched_at === null) return false;
  return doc.fetched_at.getTime() - doc.published_at.getTime() > MAX_TECH_AGE_DAYS * 86_400_000;
}

function readers(): Record<Kind, Reader> {
  return {
    initiative: {
      version: PROMPT_VERSION,
      system: loadPrompt(PROMPT_VERSION),
      parse: (data) => ({ evidence: ExtractionOutputSchema.parse(data).initiatives, tooEarly: 0 }),
    },
    technology: {
      version: TECH_PROMPT_VERSION,
      system: renderPrompt(TECH_PROMPT_VERSION),
      parse: parseTechnologyOutput,
    },
  };
}

async function callModel(
  llm: LLMClient,
  reader: Reader,
  baseUser: string,
): Promise<CallOutcome> {
  const results: LLMResult[] = [];
  let user = baseUser;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await llm.completeJson({ system: reader.system, user });
      results.push(result);
      const output = reader.parse(result.data);
      return { output, results };
    } catch (err) {
      const retryable = err instanceof LLMError || err instanceof ZodError;
      if (!retryable || attempt === 1) return { error: err, results };
      user =
        baseUser +
        "\n\nYour previous reply was invalid: " +
        errorText(err).slice(0, 500) +
        "\nReply again with one valid JSON object only.";
    }
  }
  return { error: new Error("Extraction retry loop ended"), results };
}

export async function extractPending(
  db: Db,
  llm: LLMClient,
  opts: { limit: number; concurrency: number; techShare?: number },
): Promise<ExtractStats> {
  const stats: ExtractStats = {
    rejected: 0,
    extracted: 0,
    not_initiative: 0,
    failed: 0,
    evidence: 0,
    input_tokens: 0,
    output_tokens: 0,
  };

  const order = [asc(documents.fetched_at), asc(documents.id)];
  const chosen = shareByLane(documentsByLane(db, "fetched", order), opts.limit, opts.techShare ?? 0);
  const laneById = new Map(chosen.map((doc) => [doc.id, doc.lane]));
  const docs = db
    .select()
    .from(documents)
    .where(inArray(documents.id, [...laneById.keys()]))
    .orderBy(...order)
    .all();

  const pending: (typeof documents.$inferSelect)[] = [];
  for (const doc of docs) {
    const old = laneById.get(doc.id) === "technology" && tooOld(doc);
    const reason = old ? "Published more than a year ago" : prescreen(doc.title, doc.text ?? "", doc.language);
    if (reason !== null) {
      db.transaction((tx) => {
        tx.update(documents)
          .set({ status: "rejected", status_detail: reason })
          .where(eq(documents.id, doc.id))
          .run();
      });
      stats.rejected += 1;
    } else {
      pending.push(doc);
    }
  }

  const byLane = readers();
  const sourceNames = new Map(
    db
      .select({ id: sources.id, name: sources.name })
      .from(sources)
      .all()
      .map((s) => [s.id, s.name]),
  );

  const tasks = pending.map((doc) => ({
    doc,
    reader: byLane[laneById.get(doc.id) ?? "initiative"],
    user: userMessage(doc, (doc.source_id !== null ? sourceNames.get(doc.source_id) : undefined) ?? "search result"),
  }));

  const outcomes = await mapLimit(tasks, opts.concurrency, (task) =>
    callModel(llm, task.reader, task.user),
  );

  for (let i = 0; i < tasks.length; i++) {
    const { doc, reader } = tasks[i];
    const outcome = outcomes[i];
    db.transaction((tx) => {
      for (const result of outcome.results) {
        tx.insert(llmCalls)
          .values({
            purpose: "extract",
            model: llm.model,
            prompt_version: reader.version,
            input_tokens: result.input_tokens,
            output_tokens: result.output_tokens,
            ok: true,
            document_id: doc.id,
          })
          .run();
        stats.input_tokens += result.input_tokens;
        stats.output_tokens += result.output_tokens;
      }

      if (outcome.output === undefined) {
        const message = errorText(outcome.error).slice(0, 2000);
        tx.insert(llmCalls)
          .values({
            purpose: "extract",
            model: llm.model,
            prompt_version: reader.version,
            input_tokens: 0,
            output_tokens: 0,
            ok: false,
            error: message,
            document_id: doc.id,
          })
          .run();
        tx.update(documents)
          .set({ status: "extract_failed", status_detail: message })
          .where(eq(documents.id, doc.id))
          .run();
        stats.failed += 1;
        return;
      }

      const { evidence, tooEarly } = outcome.output;
      const kept: { evidence: Evidence; dropped: QuotedField[] }[] = [];
      let noReadiness = 0;
      for (const ev of evidence) {
        const checked = applyQuoteCheck(ev, doc.text ?? "");
        if (checked.evidence === null) continue;
        // A technology is kept only when the page itself shows that something working exists.
        if (ev.kind === "technology" && checked.evidence.readiness === null) {
          noReadiness += 1;
          continue;
        }
        kept.push({ evidence: checked.evidence, dropped: checked.dropped });
      }
      let detail: string | null = null;
      if (noReadiness > 0) detail = "No quote shows a working prototype";
      else if (evidence.length > 0) detail = "All initiatives failed the quote check";
      else if (tooEarly > 0) detail = "Earlier than a working prototype";

      for (const item of kept) {
        tx.insert(extractions)
          .values({
            document_id: doc.id,
            data: item.evidence,
            dropped_fields: item.dropped,
            model: llm.model,
            prompt_version: reader.version,
          })
          .run();
      }

      if (kept.length > 0) {
        tx.update(documents)
          .set({ status: "extracted" })
          .where(eq(documents.id, doc.id))
          .run();
        stats.extracted += 1;
        stats.evidence += kept.length;
      } else {
        tx.update(documents)
          .set({
            status: "not_initiative",
            ...(detail !== null ? { status_detail: detail } : {}),
          })
          .where(eq(documents.id, doc.id))
          .run();
        stats.not_initiative += 1;
      }
    });
  }

  return stats;
}
