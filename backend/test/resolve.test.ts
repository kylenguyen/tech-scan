import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "../src/db/index.ts";
import {
  documents,
  extractions,
  initiativeEvents,
  initiatives,
  llmCalls,
  type Initiative,
  type NewInitiative,
} from "../src/db/schema.ts";
import { HashEmbedder, toBlob, type Embedder } from "../src/embed.ts";
import { EvidenceSchema } from "../src/extract/schema.ts";
import { FakeLLM, LLMError, loadPrompt } from "../src/llm.ts";
import {
  MERGE_PROMPT_VERSION,
  initiativeText,
  nameKey,
  resolvePending,
} from "../src/resolve.ts";
import { testDb } from "./helpers.ts";

const NOW = new Date("2026-12-21T03:00:00Z");

function evidence(overrides: Record<string, unknown> = {}) {
  return EvidenceSchema.parse({
    initiative_name: "FamilyLink",
    country: "GB",
    pillars: ["A"],
    what_it_does: "A digital family support service for parents.",
    ...overrides,
  });
}

function addDocument(db: Db, url = "https://example.com/a"): number {
  return db
    .insert(documents)
    .values({ url })
    .returning({ id: documents.id })
    .get().id;
}

function addExtraction(db: Db, documentId: number, data: Record<string, unknown>): number {
  return db
    .insert(extractions)
    .values({ document_id: documentId, data, model: "fake-llm", prompt_version: "extract_v1" })
    .returning({ id: extractions.id })
    .get().id;
}

function addInitiative(db: Db, values: NewInitiative): Initiative {
  return db.insert(initiatives).values(values).returning().get();
}

function allInitiatives(db: Db): Initiative[] {
  return db.select().from(initiatives).orderBy(initiatives.id).all();
}

function eventsFor(db: Db, initiativeId: number) {
  return db
    .select()
    .from(initiativeEvents)
    .where(eq(initiativeEvents.initiative_id, initiativeId))
    .orderBy(initiativeEvents.id)
    .all();
}

function stubEmbedder(vectors: Float32Array[]): Embedder {
  const queue = [...vectors];
  return {
    dim: vectors[0]?.length ?? 2,
    async embed(texts: string[]): Promise<Float32Array[]> {
      return texts.map(() => {
        const vector = queue.shift();
        if (!vector) throw new Error("stub embedder ran out of vectors");
        return vector;
      });
    },
  };
}

function unit(cosine: number): Float32Array {
  return Float32Array.from([cosine, Math.sqrt(1 - cosine * cosine)]);
}

describe("resolve", () => {
  it("creates a new initiative", async () => {
    const db = testDb();
    const embedder = new HashEmbedder(256);
    const llm = new FakeLLM([]);
    const docId = addDocument(db);
    const ev = EvidenceSchema.parse({
      initiative_name: "FamilyLink",
      country: "GB",
      implementing_org: "NHS Family Trust",
      partners: ["Partner A"],
      vendors: ["Vendor A"],
      funders: ["Funder A"],
      pillars: ["A", "B"],
      areas: ["early_childhood"],
      professional_tasks: ["case_management"],
      ecosystem_mechanisms: ["grants_funds"],
      tech_types: ["genai"],
      target_population: "Parents of young children",
      problem_addressed: "Families struggle to find support.",
      what_it_does: "A digital family support service for parents.",
      stage: "pilot",
      start_date: "2024-03",
      scale: "500 families",
      funding: "S$1m",
      outcomes_claimed: "Faster referrals",
      evidence_level: "descriptive",
      risks_noted: ["privacy"],
      extraction_confidence: 0.8,
    });
    const exId = addExtraction(db, docId, ev);

    const stats = await resolvePending(db, embedder, llm, NOW);
    expect(stats).toEqual({ new: 1, merged: 0, llm_decisions: 0 });

    const all = allInitiatives(db);
    expect(all).toHaveLength(1);
    const row = all[0];
    expect(row.name).toBe(ev.initiative_name);
    expect(row.country).toBe("GB");
    expect(row.implementing_org).toBe("NHS Family Trust");
    expect(row.summary).toBe(ev.what_it_does);
    expect(row.problem_addressed).toBe(ev.problem_addressed);
    expect(row.target_population).toBe(ev.target_population);
    expect(row.pillars).toEqual(["A", "B"]);
    expect(row.areas).toEqual(["early_childhood"]);
    expect(row.professional_tasks).toEqual(["case_management"]);
    expect(row.ecosystem_mechanisms).toEqual(["grants_funds"]);
    expect(row.tech_types).toEqual(["genai"]);
    expect(row.partners).toEqual(["Partner A"]);
    expect(row.vendors).toEqual(["Vendor A"]);
    expect(row.funders).toEqual(["Funder A"]);
    expect(row.risks).toEqual(["privacy"]);
    expect(row.stage).toBe("pilot");
    expect(row.evidence_level).toBe("descriptive");
    expect(row.start_date).toBe("2024-03");
    expect(row.scale).toBe("500 families");
    expect(row.funding).toBe("S$1m");
    expect(row.outcomes_claimed).toBe("Faster referrals");
    expect(row.first_seen_at).toEqual(NOW);
    expect(row.updated_at).toEqual(NOW);
    expect(row.needs_scoring).toBe(true);

    const expectedVec = (await embedder.embed([initiativeText(ev.initiative_name, ev.what_it_does, ev.country)]))[0];
    expect(row.embedding).toEqual(toBlob(expectedVec));

    const events = eventsFor(db, row.id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: "first_seen",
      from_stage: null,
      to_stage: "pilot",
      document_id: docId,
      occurred_at: NOW,
    });

    const linked = db.select().from(extractions).where(eq(extractions.id, exId)).get();
    expect(linked?.initiative_id).toBe(row.id);
    expect(llm.calls).toHaveLength(0);
  });

  it("merges an exact name", async () => {
    const db = testDb();
    const llm = new FakeLLM([]);
    const docId = addDocument(db);
    addExtraction(db, docId, evidence({ initiative_name: "FamilyLink", country: "GB" }));
    addExtraction(db, docId, evidence({ initiative_name: "Family-Link", country: "GB" }));

    const stats = await resolvePending(db, new HashEmbedder(256), llm, NOW);
    expect(stats).toEqual({ new: 1, merged: 1, llm_decisions: 0 });

    const all = allInitiatives(db);
    expect(all).toHaveLength(1);
    expect(llm.calls).toHaveLength(0);
    const exs = db.select().from(extractions).orderBy(extractions.id).all();
    expect(exs.map((ex) => ex.initiative_id)).toEqual([all[0].id, all[0].id]);
    expect(eventsFor(db, all[0].id).map((event) => event.kind)).toEqual(["first_seen", "evidence_added"]);
  });

  it("keeps exact names in different countries apart", async () => {
    const db = testDb();
    const llm = new FakeLLM([]);
    const docId = addDocument(db);
    addExtraction(
      db,
      docId,
      evidence({
        initiative_name: "FamilyLink",
        country: "GB",
        what_it_does: "Free school meals for children across the region.",
      }),
    );
    addExtraction(
      db,
      docId,
      evidence({
        initiative_name: "FamilyLink",
        country: "NZ",
        what_it_does: "Housing advice and tenancy support for older people.",
      }),
    );

    const stats = await resolvePending(db, new HashEmbedder(256), llm, NOW);
    expect(stats).toEqual({ new: 2, merged: 0, llm_decisions: 0 });
    expect(allInitiatives(db)).toHaveLength(2);
    expect(llm.calls).toHaveLength(0);
  });

  it("merges high similarity", async () => {
    const db = testDb();
    const existing = addInitiative(db, {
      name: "FamilyLink",
      country: "GB",
      summary: "Old summary",
      embedding: toBlob(new Float32Array([1, 0])),
    });
    const docId = addDocument(db);
    addExtraction(db, docId, evidence({ initiative_name: "Family Connect", country: "GB" }));
    const llm = new FakeLLM([]);

    const stats = await resolvePending(db, stubEmbedder([unit(0.95)]), llm, NOW);
    expect(stats).toEqual({ new: 0, merged: 1, llm_decisions: 0 });
    expect(allInitiatives(db)).toHaveLength(1);
    expect(llm.calls).toHaveLength(0);
    expect(eventsFor(db, existing.id).map((event) => event.kind)).toEqual(["evidence_added"]);
  });

  it("asks the LLM in the grey zone", async () => {
    const db = testDb();
    const existing = addInitiative(db, {
      name: "FamilyLink",
      country: "GB",
      implementing_org: "Org A",
      summary: "Existing summary",
      embedding: toBlob(new Float32Array([1, 0])),
    });
    const docId = addDocument(db);
    addExtraction(
      db,
      docId,
      evidence({
        initiative_name: "Family Connect",
        country: "GB",
        implementing_org: null,
        what_it_does: "Another family programme for parents.",
      }),
    );
    const llm = new FakeLLM([{ same: true, reason: "x" }]);

    const stats = await resolvePending(db, stubEmbedder([unit(0.85)]), llm, NOW);
    expect(stats).toEqual({ new: 0, merged: 1, llm_decisions: 1 });
    expect(allInitiatives(db)).toHaveLength(1);
    expect(llm.calls).toHaveLength(1);
    expect(llm.calls[0][0]).toBe(loadPrompt("merge_v1"));
    expect(llm.calls[0][1]).toBe(
      [
        "Description 1 (new evidence)",
        "Name: Family Connect",
        "Country: GB",
        "Organisation: unknown",
        "What it does: Another family programme for parents.",
        "",
        "Description 2 (existing initiative)",
        "Name: FamilyLink",
        "Country: GB",
        "Organisation: Org A",
        "What it does: Existing summary",
      ].join("\n"),
    );

    const calls = db.select().from(llmCalls).all();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      purpose: "merge",
      model: "fake-llm",
      prompt_version: MERGE_PROMPT_VERSION,
      input_tokens: 10,
      output_tokens: 5,
      ok: true,
      initiative_id: existing.id,
    });
    expect(eventsFor(db, existing.id).map((event) => event.kind)).toEqual(["evidence_added"]);
  });

  it("creates when the LLM says different", async () => {
    const db = testDb();
    const existing = addInitiative(db, {
      name: "FamilyLink",
      country: "GB",
      summary: "Existing summary",
      embedding: toBlob(new Float32Array([1, 0])),
    });
    const docId = addDocument(db);
    addExtraction(db, docId, evidence({ initiative_name: "Family Connect", country: "GB" }));
    const llm = new FakeLLM([{ same: false, reason: "x" }]);

    const stats = await resolvePending(db, stubEmbedder([unit(0.85)]), llm, NOW);
    expect(stats).toEqual({ new: 1, merged: 0, llm_decisions: 1 });
    const all = allInitiatives(db);
    expect(all).toHaveLength(2);
    expect(all[0].id).toBe(existing.id);
    expect(all[0].summary).toBe("Existing summary");
    expect(all[1].name).toBe("Family Connect");
    const calls = db.select().from(llmCalls).all();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ purpose: "merge", ok: true, initiative_id: existing.id });
  });

  it("treats LLM errors as different", async () => {
    const db = testDb();
    const existing = addInitiative(db, {
      name: "FamilyLink",
      country: "GB",
      summary: "Existing summary",
      embedding: toBlob(new Float32Array([1, 0])),
    });
    const docId = addDocument(db);
    addExtraction(db, docId, evidence({ initiative_name: "Family Connect", country: "GB" }));
    const llm = new FakeLLM([new LLMError("boom")]);

    const stats = await resolvePending(db, stubEmbedder([unit(0.85)]), llm, NOW);
    expect(stats).toEqual({ new: 1, merged: 0, llm_decisions: 1 });
    expect(allInitiatives(db)).toHaveLength(2);
    const calls = db.select().from(llmCalls).all();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      purpose: "merge",
      model: "fake-llm",
      prompt_version: MERGE_PROMPT_VERSION,
      input_tokens: 0,
      output_tokens: 0,
      ok: false,
      error: "boom",
      initiative_id: existing.id,
    });
  });

  it("merges fields and moves the stage forward", async () => {
    const db = testDb();
    const existingBlob = toBlob(new Float32Array([1, 0]));
    const existing = addInitiative(db, {
      name: "FamilyLink",
      country: "GB",
      stage: "pilot",
      evidence_level: "descriptive",
      funding: null,
      tech_types: ["genai"],
      risks: ["privacy"],
      needs_scoring: false,
      embedding: existingBlob,
      updated_at: new Date("2026-01-01T00:00:00Z"),
    });
    const docId = addDocument(db);
    addExtraction(
      db,
      docId,
      evidence({
        initiative_name: "Family-Link",
        country: "GB",
        stage: "scaled",
        evidence_level: "rct",
        funding: "S$2m",
        tech_types: ["chatbots", "genai"],
        risks_noted: ["bias"],
        implementing_org: "New Org",
      }),
    );

    const stats = await resolvePending(
      db,
      stubEmbedder([new Float32Array([0, 1])]),
      new FakeLLM([]),
      NOW,
    );
    expect(stats).toEqual({ new: 0, merged: 1, llm_decisions: 0 });

    const row = allInitiatives(db)[0];
    expect(row.stage).toBe("scaled");
    expect(row.funding).toBe("S$2m");
    expect(row.tech_types).toEqual(["genai", "chatbots"]);
    expect(row.risks).toEqual(["privacy", "bias"]);
    expect(row.evidence_level).toBe("rct");
    expect(row.implementing_org).toBe("New Org");
    expect(row.needs_scoring).toBe(true);
    expect(row.updated_at).toEqual(NOW);
    expect(row.embedding).toEqual(existingBlob);

    const events = eventsFor(db, existing.id);
    expect(events).toHaveLength(2);
    const stageEvent = events.find((event) => event.kind === "stage_change");
    expect(stageEvent).toMatchObject({
      from_stage: "pilot",
      to_stage: "scaled",
      document_id: docId,
      occurred_at: NOW,
    });
    expect(events.some((event) => event.kind === "evidence_added")).toBe(true);
  });

  it("never moves the stage back", async () => {
    const db = testDb();
    const existing = addInitiative(db, {
      name: "FamilyLink",
      country: "GB",
      stage: "scaled",
      embedding: toBlob(new Float32Array([1, 0])),
    });
    const docId = addDocument(db);
    addExtraction(
      db,
      docId,
      evidence({ initiative_name: "Family-Link", country: "GB", stage: "pilot" }),
    );

    const stats = await resolvePending(
      db,
      stubEmbedder([new Float32Array([0, 1])]),
      new FakeLLM([]),
      NOW,
    );
    expect(stats).toEqual({ new: 0, merged: 1, llm_decisions: 0 });
    const row = allInitiatives(db)[0];
    expect(row.stage).toBe("scaled");
    expect(eventsFor(db, existing.id).map((event) => event.kind)).toEqual(["evidence_added"]);
  });

  it("merges within one batch", async () => {
    const db = testDb();
    const llm = new FakeLLM([]);
    const docId = addDocument(db);
    addExtraction(db, docId, evidence({ initiative_name: "FamilyLink", country: "GB" }));
    addExtraction(db, docId, evidence({ initiative_name: "Family-Link", country: "GB" }));

    const stats = await resolvePending(db, new HashEmbedder(256), llm, NOW);
    expect(stats).toEqual({ new: 1, merged: 1, llm_decisions: 0 });
    const all = allInitiatives(db);
    expect(all).toHaveLength(1);
    expect(llm.calls).toHaveLength(0);
    const exs = db.select().from(extractions).orderBy(extractions.id).all();
    expect(exs).toHaveLength(2);
    expect(exs.map((ex) => ex.initiative_id)).toEqual([all[0].id, all[0].id]);
    expect(eventsFor(db, all[0].id).map((event) => event.kind)).toEqual(["first_seen", "evidence_added"]);
  });

  it("helpers", () => {
    expect(nameKey("Family-Link 2.0")).toBe("familylink20");
    expect(initiativeText("X", null, null)).toBe("X.  (unknown country)");
  });
});
