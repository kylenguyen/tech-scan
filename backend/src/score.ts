import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./db/index.ts";
import { extractions, initiatives, llmCalls, type Initiative } from "./db/schema.ts";
import { LLMError, type LLMClient, type LLMResult } from "./llm.ts";
import { renderPrompt } from "./prompts.ts";
import { KNOWN_TOOLS } from "./seed/loader.ts";
import { CHECKLIST_ANSWERS, CHECKLIST_ITEMS, PROBLEMS, RISK_LEVELS, codes } from "./taxonomy.ts";
import { mapLimit } from "./util.ts";

export const ASSESS_PROMPT_VERSION = "assess_v2";
/** New technologies are early by nature, so fit with a problem counts most and proof counts less. */
export const WEIGHTS = { relevance: 0.4, novelty: 0.15, evidence: 0.1, maturity: 0.1, transferability: 0.25 };
export const READINESS_SCORE: Record<string, number> = { prototype: 2, tested: 3, on_market: 4, in_use: 5 };
export const EVIDENCE_SCORE: Record<string, number> = {
  none: 1,
  anecdote: 2,
  descriptive: 3,
  quasi_experimental: 4,
  rct: 5,
  systematic_review: 5,
};
export const NEW_DAYS = 14;

const ScoreWithReason = z.object({ score: z.number().int().min(1).max(5), reason: z.string() });
const AssessmentSchema = z.object({
  relevance: ScoreWithReason,
  transferability: ScoreWithReason,
  checklist: z
    .array(
      z.object({
        item: z.enum(codes(CHECKLIST_ITEMS)),
        answer: z.enum(CHECKLIST_ANSWERS),
        note: z.string().default(""),
      }),
    )
    .default([]),
  risk_level: z.enum(codes(RISK_LEVELS)),
  risk_reasons: z.array(z.string()).default([]),
  problems: z.preprocess(
    (v) => (Array.isArray(v) ? [...new Set(v.filter((c) => typeof c === "string" && c in PROBLEMS))].slice(0, 3) : []),
    z.array(z.enum(codes(PROBLEMS))),
  ),
  use_idea: z.string().nullable().default(null),
  already_in_singapore: z.string().nullable().default(null),
});
type Assessment = z.infer<typeof AssessmentSchema>;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function day(date: Date): string {
  const month = MONTHS[date.getUTCMonth()];
  return `${String(date.getUTCDate()).padStart(2, "0")} ${month} ${date.getUTCFullYear()}`;
}

export function evidenceComponent(level: string | null): [number, string] {
  return [EVIDENCE_SCORE[level ?? ""] ?? 1, `Evidence level: ${level ?? "not stated"}`];
}

export function readinessComponent(readiness: string | null): [number, string] {
  return [READINESS_SCORE[readiness ?? ""] ?? 1, `Readiness: ${readiness?.replaceAll("_", " ") ?? "not stated"}`];
}

/** `sgTool` is the Singapore tool that already does the same job, if any. */
export function noveltyComponent(firstSeenAt: Date, sgTool: string | null, now: Date): [number, string] {
  if (sgTool !== null) return [1, `Similar to '${sgTool}' in Singapore`];
  if (now.getTime() - firstSeenAt.getTime() <= NEW_DAYS * 86_400_000) {
    return [5, `First seen ${day(firstSeenAt)}`];
  }
  return [3, `Tracked since ${day(firstSeenAt)}`];
}

export function priority(scores: Record<string, number>): number {
  let sum = 0;
  for (const [key, weight] of Object.entries(WEIGHTS)) sum += weight * (scores[key] ?? 0);
  return Math.round(sum * 100) / 100;
}

/** The priority from which an entry is suggested for the shortlist. */
export const SHORTLIST_FROM = 3.5;

export function suggestLabel(
  scores: Record<string, number>,
  reasons: Record<string, string>,
  prio: number,
): [label: string, confidence: number, reason: string] {
  if (scores.novelty === 1) return ["known_in_sg", 0.9, reasons.novelty];
  if (scores.relevance <= 2) return ["not_relevant", 0.85, `Low relevance: ${reasons.relevance}`];
  const confidence = Math.round(Math.min(0.95, 0.5 + Math.abs(prio - SHORTLIST_FROM) / 2) * 100) / 100;
  const side = prio >= SHORTLIST_FROM ? "at or above" : "below";
  return [
    prio >= SHORTLIST_FROM ? "shortlist" : "file",
    confidence,
    `Priority ${prio.toFixed(2)} is ${side} ${SHORTLIST_FROM.toFixed(1)}`,
  ];
}

function collectQuotes(db: Db, initiativeId: number): { field: string; quote: string }[] {
  const rows = db
    .select({ data: extractions.data })
    .from(extractions)
    .where(eq(extractions.initiative_id, initiativeId))
    .orderBy(desc(extractions.created_at), desc(extractions.id))
    .all();
  const quotes: { field: string; quote: string }[] = [];
  for (const row of rows) {
    const support = row.data.supporting_quotes;
    if (support === null || typeof support !== "object" || Array.isArray(support)) continue;
    for (const [field, quote] of Object.entries(support as Record<string, unknown>)) {
      if (typeof quote !== "string") continue;
      quotes.push({ field, quote });
      if (quotes.length >= 10) return quotes;
    }
  }
  return quotes;
}

type Outcome = { initiative: Initiative; input_tokens: number; output_tokens: number } & (
  | { assessment: Assessment; error?: undefined }
  | { assessment?: undefined; error: string }
);

function scoreFields(initiative: Initiative, assessment: Assessment, now: Date) {
  const { relevance, transferability } = assessment;
  const sgTool = KNOWN_TOOLS.find((tool) => tool.name === assessment.already_in_singapore)?.name ?? null;
  const novelty = noveltyComponent(initiative.first_seen_at, sgTool, now);
  const evidence = evidenceComponent(initiative.evidence_level);
  const maturity = readinessComponent(initiative.readiness);
  // Without a problem to help with, a technology is not relevant whatever score came back.
  const helps = assessment.problems.length > 0;
  const scores = {
    relevance: helps ? relevance.score : Math.min(relevance.score, 2),
    novelty: novelty[0],
    evidence: evidence[0],
    maturity: maturity[0],
    transferability: transferability.score,
  };
  const reasons = {
    relevance: relevance.reason,
    novelty: novelty[1],
    evidence: evidence[1],
    maturity: maturity[1],
    transferability: transferability.reason,
  };
  const prio = priority(scores);
  const [label, confidence, reason] = suggestLabel(scores, reasons, prio);
  return {
    scores,
    score_reasons: reasons,
    priority: prio,
    suggested_label: label,
    suggested_confidence: confidence,
    suggested_reason: reason,
    checklist: assessment.checklist,
    risk_level: assessment.risk_level,
    risk_reasons: assessment.risk_reasons,
    problems: assessment.problems,
    use_idea: helps ? assessment.use_idea : null,
  };
}

export async function scoreInitiatives(
  db: Db,
  llm: LLMClient,
  now: Date,
  concurrency = 8,
): Promise<number> {
  const pending = db
    .select()
    .from(initiatives)
    .where(eq(initiatives.needs_scoring, true))
    .orderBy(initiatives.id)
    .all();
  const system = renderPrompt(ASSESS_PROMPT_VERSION);

  const outcomes = await mapLimit(pending, concurrency, async (initiative): Promise<Outcome> => {
    const payload = {
      name: initiative.name,
      country: initiative.country,
      implementing_org: initiative.implementing_org,
      tech_areas: initiative.tech_areas,
      target_population: initiative.target_population,
      problem_addressed: initiative.problem_addressed,
      summary: initiative.summary,
      readiness: initiative.readiness,
      evidence_level: initiative.evidence_level,
      scale: initiative.scale,
      funding: initiative.funding,
      outcomes_claimed: initiative.outcomes_claimed,
      risks: initiative.risks,
      quotes: collectQuotes(db, initiative.id),
      singapore_tools: KNOWN_TOOLS.map(({ name, summary }) => ({ name, summary })),
    };

    let result: LLMResult;
    try {
      result = await llm.completeJson({ system, user: JSON.stringify(payload, null, 2) });
    } catch (err) {
      if (!(err instanceof LLMError)) throw err;
      return { initiative, error: err.message, input_tokens: 0, output_tokens: 0 };
    }
    const tokens = { input_tokens: result.input_tokens, output_tokens: result.output_tokens };
    const parsed = AssessmentSchema.safeParse(result.data);
    return parsed.success
      ? { initiative, assessment: parsed.data, ...tokens }
      : { initiative, error: parsed.error.message, ...tokens };
  });

  let scored = 0;
  for (const { initiative, assessment, error, ...tokens } of outcomes) {
    db.transaction((tx) => {
      if (assessment !== undefined) {
        tx.update(initiatives)
          .set({ ...scoreFields(initiative, assessment, now), needs_scoring: false, updated_at: now })
          .where(eq(initiatives.id, initiative.id))
          .run();
        scored++;
      }
      tx.insert(llmCalls)
        .values({
          purpose: "assess",
          model: llm.model,
          prompt_version: ASSESS_PROMPT_VERSION,
          ...tokens,
          ok: assessment !== undefined,
          error: error?.slice(0, 2000) ?? null,
          initiative_id: initiative.id,
        })
        .run();
    });
  }
  return scored;
}
