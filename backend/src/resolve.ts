import { eq, isNull } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { initiatives, extractions, initiativeEvents, llmCalls, type Initiative } from "./db/schema.ts";
import { type Embedder, toBlob, fromBlob, cosineTopK } from "./embed.ts";
import { type LLMClient, LLMError, loadPrompt } from "./llm.ts";
import { EvidenceSchema, type Evidence } from "./extract/schema.ts";

export type ResolveStats = { new: number; merged: number; llm_decisions: number };

export const AUTO_MERGE = 0.92;
export const ASK_LLM_MIN = 0.8;
export const MERGE_PROMPT_VERSION = "merge_v1";
export const STAGE_ORDER: Record<string, number> = {
  idea: 0,
  announced: 1,
  pilot: 2,
  scaled: 3,
  evaluated: 3,
  discontinued: 4,
};
export const EVIDENCE_ORDER = ["none", "anecdote", "descriptive", "quasi_experimental", "rct", "systematic_review"];

export function initiativeText(name: string, summary: string | null, country: string | null): string {
  return `${name}. ${summary ?? ""} (${country ?? "unknown country"})`;
}

export function nameKey(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function compatible(a: string | null, b: string | null): boolean {
  return a === null || b === null || a === b;
}

function union(existing: string[], incoming: string[]): string[] {
  const out = [...existing];
  for (const item of incoming) {
    if (!out.includes(item)) out.push(item);
  }
  return out;
}

function orUnknown(value: string | null): string {
  return value ?? "unknown";
}

function mergeUserMessage(ev: Evidence, existing: Initiative): string {
  return `Description 1 (new evidence)
Name: ${ev.initiative_name}
Country: ${orUnknown(ev.country)}
Organisation: ${orUnknown(ev.implementing_org)}
What it does: ${ev.what_it_does}

Description 2 (existing initiative)
Name: ${existing.name}
Country: ${orUnknown(existing.country)}
Organisation: ${orUnknown(existing.implementing_org)}
What it does: ${orUnknown(existing.summary)}`;
}

function higherEvidence(current: string | null, incoming: string | null): string | null {
  if (!incoming) return current;
  if (!current) return incoming;
  return EVIDENCE_ORDER.indexOf(incoming) > EVIDENCE_ORDER.indexOf(current) ? incoming : current;
}

export async function resolvePending(db: Db, embedder: Embedder, llm: LLMClient, now: Date): Promise<ResolveStats> {
  const stats: ResolveStats = { new: 0, merged: 0, llm_decisions: 0 };

  const rows = db
    .select({
      id: initiatives.id,
      name: initiatives.name,
      country: initiatives.country,
      embedding: initiatives.embedding,
    })
    .from(initiatives)
    .orderBy(initiatives.id)
    .all();

  const ids: number[] = [];
  const keys: string[] = [];
  const countries: (string | null)[] = [];
  const vectors: Float32Array[] = [];
  for (const row of rows) {
    ids.push(row.id);
    keys.push(nameKey(row.name));
    countries.push(row.country);
    vectors.push(row.embedding ? fromBlob(row.embedding) : new Float32Array(embedder.dim));
  }

  const pending = db
    .select()
    .from(extractions)
    .where(isNull(extractions.initiative_id))
    .orderBy(extractions.id)
    .all();
  const system = loadPrompt("merge_v1");

  for (const ex of pending) {
    const ev = EvidenceSchema.parse(ex.data);
    const vec = (await embedder.embed([initiativeText(ev.initiative_name, ev.what_it_does, ev.country)]))[0];
    const key = nameKey(ev.initiative_name);

    let target = -1;
    for (let i = 0; i < ids.length; i++) {
      if (keys[i] === key && compatible(countries[i], ev.country)) {
        if (target === -1 || ids[i] < ids[target]) target = i;
      }
    }

    if (target === -1) {
      const matches = cosineTopK(vec, vectors, vectors.length);
      const auto = matches.find(([i, sim]) => compatible(countries[i], ev.country) && sim >= AUTO_MERGE);
      if (auto) {
        target = auto[0];
      } else {
        const candidates = matches
          .filter(([i, sim]) => compatible(countries[i], ev.country) && sim >= ASK_LLM_MIN)
          .slice(0, 3);
        for (const [i] of candidates) {
          const existing = db.select().from(initiatives).where(eq(initiatives.id, ids[i])).get();
          if (!existing) continue;
          try {
            const result = await llm.completeJson({ system, user: mergeUserMessage(ev, existing) });
            stats.llm_decisions++;
            db.insert(llmCalls)
              .values({
                purpose: "merge",
                model: llm.model,
                prompt_version: MERGE_PROMPT_VERSION,
                input_tokens: result.input_tokens,
                output_tokens: result.output_tokens,
                ok: true,
                initiative_id: ids[i],
              })
              .run();
            if (result.data.same === true) {
              target = i;
              break;
            }
          } catch (err) {
            if (!(err instanceof LLMError)) throw err;
            stats.llm_decisions++;
            db.insert(llmCalls)
              .values({
                purpose: "merge",
                model: llm.model,
                prompt_version: MERGE_PROMPT_VERSION,
                input_tokens: 0,
                output_tokens: 0,
                ok: false,
                error: err.message,
                initiative_id: ids[i],
              })
              .run();
          }
        }
      }
    }

    if (target === -1) {
      let createdId = 0;
      db.transaction((tx) => {
        const created = tx
          .insert(initiatives)
          .values({
            name: ev.initiative_name,
            country: ev.country,
            implementing_org: ev.implementing_org,
            summary: ev.what_it_does,
            problem_addressed: ev.problem_addressed,
            target_population: ev.target_population,
            pillars: ev.pillars,
            areas: ev.areas,
            professional_tasks: ev.professional_tasks,
            ecosystem_mechanisms: ev.ecosystem_mechanisms,
            tech_types: ev.tech_types,
            partners: ev.partners,
            vendors: ev.vendors,
            funders: ev.funders,
            risks: ev.risks_noted,
            stage: ev.stage,
            evidence_level: ev.evidence_level,
            start_date: ev.start_date,
            scale: ev.scale,
            funding: ev.funding,
            outcomes_claimed: ev.outcomes_claimed,
            embedding: toBlob(vec),
            first_seen_at: now,
            updated_at: now,
            needs_scoring: true,
          })
          .returning({ id: initiatives.id })
          .get();
        createdId = created.id;
        tx.insert(initiativeEvents)
          .values({
            initiative_id: createdId,
            kind: "first_seen",
            to_stage: ev.stage,
            document_id: ex.document_id,
            occurred_at: now,
          })
          .run();
        tx.update(extractions)
          .set({ initiative_id: createdId })
          .where(eq(extractions.id, ex.id))
          .run();
      });
      ids.push(createdId);
      keys.push(key);
      countries.push(ev.country);
      vectors.push(vec);
      stats.new++;
      continue;
    }

    const existing = db.select().from(initiatives).where(eq(initiatives.id, ids[target])).get();
    if (!existing) throw new Error("Initiative not found: " + ids[target]);

    const country = existing.country ?? ev.country;
    let stage = existing.stage;
    let stageChange: { from_stage: string | null; to_stage: string } | null = null;
    if (ev.stage && (stage === null || STAGE_ORDER[ev.stage] > STAGE_ORDER[stage])) {
      stageChange = { from_stage: stage, to_stage: ev.stage };
      stage = ev.stage;
    }

    db.transaction((tx) => {
      tx.update(initiatives)
        .set({
          country,
          implementing_org: existing.implementing_org ?? ev.implementing_org,
          summary: existing.summary ?? ev.what_it_does,
          problem_addressed: existing.problem_addressed ?? ev.problem_addressed,
          target_population: existing.target_population ?? ev.target_population,
          pillars: union(existing.pillars, ev.pillars),
          areas: union(existing.areas, ev.areas),
          professional_tasks: union(existing.professional_tasks, ev.professional_tasks),
          ecosystem_mechanisms: union(existing.ecosystem_mechanisms, ev.ecosystem_mechanisms),
          tech_types: union(existing.tech_types, ev.tech_types),
          partners: union(existing.partners, ev.partners),
          vendors: union(existing.vendors, ev.vendors),
          funders: union(existing.funders, ev.funders),
          risks: union(existing.risks, ev.risks_noted),
          stage,
          evidence_level: higherEvidence(existing.evidence_level, ev.evidence_level),
          start_date: existing.start_date ?? ev.start_date,
          scale: existing.scale ?? ev.scale,
          funding: existing.funding ?? ev.funding,
          outcomes_claimed: existing.outcomes_claimed ?? ev.outcomes_claimed,
          needs_scoring: true,
          updated_at: now,
        })
        .where(eq(initiatives.id, existing.id))
        .run();
      tx.update(extractions)
        .set({ initiative_id: existing.id })
        .where(eq(extractions.id, ex.id))
        .run();
      if (stageChange) {
        tx.insert(initiativeEvents)
          .values({
            initiative_id: existing.id,
            kind: "stage_change",
            from_stage: stageChange.from_stage,
            to_stage: stageChange.to_stage,
            document_id: ex.document_id,
            occurred_at: now,
          })
          .run();
      }
      tx.insert(initiativeEvents)
        .values({
          initiative_id: existing.id,
          kind: "evidence_added",
          document_id: ex.document_id,
          occurred_at: now,
        })
        .run();
    });
    countries[target] = country;
    stats.merged++;
  }

  return stats;
}
