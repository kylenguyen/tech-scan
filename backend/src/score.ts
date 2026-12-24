import { and, desc, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./db/index.ts";
import { extractions, initiatives, llmCalls, type Initiative } from "./db/schema.ts";
import { cosineTopK, fromBlob } from "./embed.ts";
import { LLMError, loadPrompt, type LLMClient, type LLMResult } from "./llm.ts";
import { CHECKLIST_ANSWERS, CHECKLIST_ITEMS, RISK_LEVELS, codes } from "./taxonomy.ts";
import { mapLimit } from "./util.ts";

export const ASSESS_PROMPT_VERSION = "assess_v1";
export const WEIGHTS = { relevance: 0.35, novelty: 0.2, evidence: 0.15, maturity: 0.1, transferability: 0.2 };
export const EVIDENCE_SCORE: Record<string, number> = {
  none: 1,
  anecdote: 2,
  descriptive: 3,
  quasi_experimental: 4,
  rct: 5,
  systematic_review: 5,
};
export const MATURITY_SCORE: Record<string, number> = {
  idea: 1,
  announced: 2,
  pilot: 3,
  scaled: 5,
  evaluated: 4,
  discontinued: 2,
};
export const SG_TWIN_SIM = 0.8;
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

export function maturityComponent(stage: string | null): [number, string] {
  return [MATURITY_SCORE[stage ?? ""] ?? 1, `Stage: ${stage ?? "not stated"}`];
}

export function noveltyComponent(
  country: string | null,
  firstSeenAt: Date,
  sgTwinName: string | null,
  now: Date,
): [number, string] {
  if (country === "SG") return [1, "Singapore initiative (baseline)"];
  if (sgTwinName !== null) return [1, `Similar to '${sgTwinName}' in Singapore`];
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

export function suggestLabel(
  country: string | null,
  scores: Record<string, number>,
  reasons: Record<string, string>,
  prio: number,
): [label: string, confidence: number, reason: string] {
  if (country === "SG" || scores.novelty === 1) return ["known_in_sg", 0.9, reasons.novelty];
  if (scores.relevance <= 2) return ["not_relevant", 0.85, `Low relevance: ${reasons.relevance}`];
  const confidence = Math.round(Math.min(0.95, 0.5 + Math.abs(prio - 4.0) / 2) * 100) / 100;
  if (prio >= 4.0) return ["shortlist", confidence, `Priority ${prio.toFixed(2)} is at or above 4.0`];
  return ["file", confidence, `Priority ${prio.toFixed(2)} is below 4.0`];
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

type Outcome =
  | {
      kind: "scored";
      initiative: Initiative;
      assessment: Assessment;
      twinName: string | null;
      input_tokens: number;
      output_tokens: number;
    }
  | { kind: "sg"; initiative: Initiative }
  | { kind: "failed"; initiative: Initiative; message: string; input_tokens: number; output_tokens: number };

function scoreFields(
  initiative: Initiative,
  now: Date,
  twinName: string | null,
  relevance: [number, string],
  transferability: [number, string],
) {
  const novelty = noveltyComponent(initiative.country, initiative.first_seen_at, twinName, now);
  const evidence = evidenceComponent(initiative.evidence_level);
  const maturity = maturityComponent(initiative.stage);
  const scores = {
    relevance: relevance[0],
    novelty: novelty[0],
    evidence: evidence[0],
    maturity: maturity[0],
    transferability: transferability[0],
  };
  const reasons = {
    relevance: relevance[1],
    novelty: novelty[1],
    evidence: evidence[1],
    maturity: maturity[1],
    transferability: transferability[1],
  };
  const prio = priority(scores);
  const [label, confidence, reason] = suggestLabel(initiative.country, scores, reasons, prio);
  return {
    scores,
    score_reasons: reasons,
    priority: prio,
    suggested_label: label,
    suggested_confidence: confidence,
    suggested_reason: reason,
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
  if (pending.length === 0) return 0;

  const sgRows = db
    .select({ id: initiatives.id, name: initiatives.name, embedding: initiatives.embedding })
    .from(initiatives)
    .where(and(eq(initiatives.country, "SG"), isNotNull(initiatives.embedding)))
    .all()
    .filter((row): row is typeof row & { embedding: Uint8Array } => row.embedding !== null);
  const sgMatrix = sgRows.map((row) => fromBlob(row.embedding));

  function twinFor(initiative: Initiative): string | null {
    if (initiative.country === "SG" || initiative.embedding === null || sgMatrix.length === 0) return null;
    const query = fromBlob(initiative.embedding);
    for (const [index, similarity] of cosineTopK(query, sgMatrix, sgMatrix.length)) {
      if (sgRows[index].id === initiative.id) continue;
      return similarity >= SG_TWIN_SIM ? sgRows[index].name : null;
    }
    return null;
  }

  const system = loadPrompt("assess_v1");

  const outcomes = await mapLimit(pending, concurrency, async (initiative): Promise<Outcome> => {
    if (initiative.country === "SG") return { kind: "sg", initiative };

    const twinName = twinFor(initiative);
    const payload = {
      name: initiative.name,
      country: initiative.country,
      implementing_org: initiative.implementing_org,
      pillars: initiative.pillars,
      areas: initiative.areas,
      professional_tasks: initiative.professional_tasks,
      ecosystem_mechanisms: initiative.ecosystem_mechanisms,
      tech_types: initiative.tech_types,
      target_population: initiative.target_population,
      problem_addressed: initiative.problem_addressed,
      summary: initiative.summary,
      stage: initiative.stage,
      evidence_level: initiative.evidence_level,
      scale: initiative.scale,
      funding: initiative.funding,
      outcomes_claimed: initiative.outcomes_claimed,
      risks: initiative.risks,
      quotes: collectQuotes(db, initiative.id),
    };

    let result: LLMResult;
    try {
      result = await llm.completeJson({ system, user: JSON.stringify(payload, null, 2) });
    } catch (err) {
      if (err instanceof LLMError) {
        return {
          kind: "failed",
          initiative,
          message: err.message,
          input_tokens: 0,
          output_tokens: 0,
        };
      }
      throw err;
    }

    const parsed = AssessmentSchema.safeParse(result.data);
    if (!parsed.success) {
      return {
        kind: "failed",
        initiative,
        message: parsed.error.message,
        input_tokens: result.input_tokens,
        output_tokens: result.output_tokens,
      };
    }
    return {
      kind: "scored",
      initiative,
      assessment: parsed.data,
      twinName,
      input_tokens: result.input_tokens,
      output_tokens: result.output_tokens,
    };
  });

  let scored = 0;
  for (const outcome of outcomes) {
    if (outcome.kind === "failed") {
      db.transaction((tx) => {
        tx.insert(llmCalls)
          .values({
            purpose: "assess",
            model: llm.model,
            prompt_version: ASSESS_PROMPT_VERSION,
            input_tokens: outcome.input_tokens,
            output_tokens: outcome.output_tokens,
            ok: false,
            error: outcome.message.slice(0, 2000),
            initiative_id: outcome.initiative.id,
          })
          .run();
      });
      continue;
    }

    if (outcome.kind === "sg") {
      const fields = scoreFields(
        outcome.initiative,
        now,
        null,
        [3, "Singapore baseline, not assessed"],
        [3, "Singapore baseline, not assessed"],
      );
      db.transaction((tx) => {
        tx.update(initiatives)
          .set({
            ...fields,
            checklist: [],
            risk_level: null,
            risk_reasons: [],
            needs_scoring: false,
            updated_at: now,
          })
          .where(eq(initiatives.id, outcome.initiative.id))
          .run();
      });
      scored++;
      continue;
    }

    const fields = scoreFields(
      outcome.initiative,
      now,
      outcome.twinName,
      [outcome.assessment.relevance.score, outcome.assessment.relevance.reason],
      [outcome.assessment.transferability.score, outcome.assessment.transferability.reason],
    );
    db.transaction((tx) => {
      tx.update(initiatives)
        .set({
          ...fields,
          checklist: outcome.assessment.checklist,
          risk_level: outcome.assessment.risk_level,
          risk_reasons: outcome.assessment.risk_reasons,
          needs_scoring: false,
          updated_at: now,
        })
        .where(eq(initiatives.id, outcome.initiative.id))
        .run();
      tx.insert(llmCalls)
        .values({
          purpose: "assess",
          model: llm.model,
          prompt_version: ASSESS_PROMPT_VERSION,
          input_tokens: outcome.input_tokens,
          output_tokens: outcome.output_tokens,
          ok: true,
          initiative_id: outcome.initiative.id,
        })
        .run();
    });
    scored++;
  }
  return scored;
}
