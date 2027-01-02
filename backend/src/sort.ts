import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { askModel, ModelError } from "./ask.ts";
import type { Db } from "./db/index.ts";
import { publications, type Publication } from "./db/schema.ts";
import { loadPrompt, type LLMClient } from "./llm.ts";
import { codeNamed, FIELDS, STAGES } from "./taxonomy.ts";
import { findTechnology, promptWithTechnologies } from "./technologies.ts";
import { mapLimit, ymd } from "./util.ts";

const BATCH_SIZE = 12;
const MAX_TEXT_CHARS = 900;
const MAX_TOKENS = 12_000;
const PROMPT_VERSION = "sort_v1";

export function sourcePoints(publisherType: string): number {
  return publisherType === "company_research" || publisherType === "state_media" ? 5 : 10;
}

export type Points = { advance: number; movement: number; reach: number; source: number };

/** The points behind a score. They add up to it. */
export function pointsOf(
  parts: { advance: number; movement: number; reach: number },
  publisherType: string,
): Points {
  return {
    advance: parts.advance * 8,
    movement: parts.movement * 6,
    reach: parts.reach * 4,
    source: sourcePoints(publisherType),
  };
}

export function scoreOf(parts: { advance: number; movement: number; reach: number }, publisherType: string): number {
  const points = pointsOf(parts, publisherType);
  return points.advance + points.movement + points.reach + points.source;
}

export type SortStats = { sorted: number; emerging: number; sort_failed: number };

const SortReply = z.object({ items: z.array(z.unknown()) });

type BatchOutcome = { items: unknown[] } | { error: string };

function sortText(pub: Publication): string {
  const page = pub.page_text ?? "";
  const summary = pub.summary;
  const longer = page.length > summary.length ? page : summary;
  return longer.slice(0, MAX_TEXT_CHARS);
}

function userMessage(batch: readonly Publication[]): string {
  return JSON.stringify(
    batch.map((pub, index) => ({
      id: index + 1,
      source: pub.publisher_name,
      title: pub.title,
      date: pub.published_at === null ? null : ymd(pub.published_at),
      text: sortText(pub),
    })),
  );
}

function nonBlank(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function clampScore(value: unknown): number {
  const number = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return Math.min(5, Math.max(0, Math.round(number)));
}

function findReplyItem(items: readonly unknown[], id: number): Record<string, unknown> | null {
  for (const item of items) {
    if (item !== null && typeof item === "object" && !Array.isArray(item)) {
      const record = item as Record<string, unknown>;
      if (record.id === id) return record;
    }
  }
  return null;
}

function validItem(item: Record<string, unknown> | null): item is Record<string, unknown> {
  if (item === null) return false;
  if (typeof item.emerging !== "boolean") return false;
  if (item.emerging && nonBlank(item.what) === null) return false;
  return true;
}

async function askBatch(
  db: Db,
  llm: LLMClient,
  system: string,
  batch: readonly Publication[],
): Promise<BatchOutcome> {
  try {
    const items = await askModel(db, llm, {
      purpose: "sort",
      prompt: PROMPT_VERSION,
      system,
      user: userMessage(batch),
      maxTokens: MAX_TOKENS,
      parse: (data) => SortReply.parse(data).items,
    });
    return { items };
  } catch (err) {
    if (err instanceof ModelError) return { error: err.message };
    throw err;
  }
}

export async function sortPending(db: Db, llm: LLMClient, concurrency: number): Promise<SortStats> {
  const waiting = db
    .select()
    .from(publications)
    .where(and(eq(publications.status, "new"), eq(publications.needs_page, false)))
    .orderBy(asc(publications.id))
    .all();

  const stats: SortStats = { sorted: 0, emerging: 0, sort_failed: 0 };
  if (waiting.length === 0) return stats;

  const batches: Publication[][] = [];
  for (let i = 0; i < waiting.length; i += BATCH_SIZE) {
    batches.push(waiting.slice(i, i + BATCH_SIZE));
  }

  const system = promptWithTechnologies(db, loadPrompt(PROMPT_VERSION));
  const outcomes = await mapLimit(batches, concurrency, (batch) => askBatch(db, llm, system, batch));

  const errors = outcomes.flatMap((outcome) => ("error" in outcome ? [outcome.error] : []));
  if (errors.length === outcomes.length) {
    throw new Error(`Sorting failed: ${errors[errors.length - 1]}`);
  }

  function recordFailure(pub: Publication): void {
    const attempts = pub.sort_attempts + 1;
    db.update(publications)
      .set(attempts >= 3 ? { sort_attempts: attempts, status: "sort_failed" } : { sort_attempts: attempts })
      .where(eq(publications.id, pub.id))
      .run();
    stats.sort_failed += 1;
  }

  for (let b = 0; b < batches.length; b++) {
    const batch = batches[b];
    const outcome = outcomes[b];
    if ("error" in outcome) {
      for (const pub of batch) recordFailure(pub);
      continue;
    }

    for (let i = 0; i < batch.length; i++) {
      const pub = batch[i];
      const item = findReplyItem(outcome.items, i + 1);
      if (!validItem(item)) {
        recordFailure(pub);
        continue;
      }

      if (!item.emerging) {
        db.update(publications).set({ status: "not_emerging" }).where(eq(publications.id, pub.id)).run();
        stats.sorted += 1;
        continue;
      }

      const advance = clampScore(item.advance);
      const movement = clampScore(item.stage_move);
      const reach = clampScore(item.reach);

      let field: string | null = codeNamed(FIELDS, typeof item.field === "string" ? item.field : null);
      let technologyId: number | null = null;
      let newTechnology: string | null = null;
      const candidate = nonBlank(item.watch) ?? nonBlank(item.new_technology);
      if (candidate !== null) {
        const technology = findTechnology(db, candidate);
        if (technology === undefined) {
          newTechnology = candidate;
        } else if (technology.enabled) {
          technologyId = technology.id;
          field = technology.field;
        }
      }

      db.update(publications)
        .set({
          status: "sorted",
          field,
          technology_id: technologyId,
          new_technology: newTechnology,
          stage: codeNamed(STAGES, typeof item.stage === "string" ? item.stage : null),
          advance,
          movement,
          reach,
          score: scoreOf({ advance, movement, reach }, pub.publisher_type),
          finding: item.what as string,
        })
        .where(eq(publications.id, pub.id))
        .run();
      stats.sorted += 1;
      stats.emerging += 1;
    }
  }

  return stats;
}
