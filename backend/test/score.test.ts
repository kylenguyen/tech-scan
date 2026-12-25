import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "../src/db/index.ts";
import { initiatives, llmCalls, type NewInitiative } from "../src/db/schema.ts";
import { toBlob } from "../src/embed.ts";
import { FakeLLM } from "../src/llm.ts";
import {
  evidenceComponent,
  maturityComponent,
  noveltyComponent,
  priority,
  scoreInitiatives,
  suggestLabel,
} from "../src/score.ts";
import { testDb } from "./helpers.ts";

function insertInitiative(db: Db, row: NewInitiative) {
  return db
    .insert(initiatives)
    .values(row)
    .returning()
    .all()[0];
}

function loadInitiative(db: Db, id: number) {
  return db.select().from(initiatives).where(eq(initiatives.id, id)).all()[0];
}

function assessCalls(db: Db) {
  return db.select().from(llmCalls).where(eq(llmCalls.purpose, "assess")).all();
}

describe("score", () => {
  it("computes components", () => {
    expect(evidenceComponent("rct")).toEqual([5, "Evidence level: rct"]);
    expect(evidenceComponent(null)).toEqual([1, "Evidence level: not stated"]);
    expect(maturityComponent("evaluated")).toEqual([4, "Stage: evaluated"]);
  });

  it("computes novelty", () => {
    const now = new Date("2026-12-06T12:00:00Z");
    const recent = new Date("2026-12-03T12:00:00Z");
    const old = new Date("2026-11-06T12:00:00Z");
    expect(noveltyComponent("SG", old, "Twin", now)).toEqual([1, "Singapore initiative (baseline)"]);
    expect(noveltyComponent("GB", old, "Twin", now)).toEqual([1, "Similar to 'Twin' in Singapore"]);
    expect(noveltyComponent("GB", recent, null, now)).toEqual([5, "First seen 03 Dec 2026"]);
    expect(noveltyComponent("GB", old, null, now)).toEqual([3, "Tracked since 06 Nov 2026"]);
  });

  it("computes priority", () => {
    const allFive = { relevance: 5, novelty: 5, evidence: 5, maturity: 5, transferability: 5 };
    expect(priority(allFive)).toBe(5);
    expect(priority({ relevance: 4, novelty: 5, evidence: 3, maturity: 3, transferability: 4 })).toBe(3.95);
  });

  it("suggests labels", () => {
    const scores = { relevance: 5, novelty: 3, evidence: 5, maturity: 5, transferability: 5 };
    const reasons = {
      relevance: "Fits well",
      novelty: "Tracked since 06 Nov 2026",
      evidence: "Evidence level: rct",
      maturity: "Stage: scaled",
      transferability: "Transfers well",
    };
    expect(suggestLabel("SG", scores, reasons, 4.2)).toEqual([
      "known_in_sg",
      0.9,
      "Tracked since 06 Nov 2026",
    ]);
    expect(suggestLabel("GB", { ...scores, relevance: 2 }, { ...reasons, relevance: "Off topic" }, 3.5)).toEqual([
      "not_relevant",
      0.85,
      "Low relevance: Off topic",
    ]);
    expect(suggestLabel("GB", scores, reasons, 4.4)).toEqual([
      "shortlist",
      0.7,
      "Priority 4.40 is at or above 4.0",
    ]);
    expect(suggestLabel("GB", scores, reasons, 3.0)).toEqual(["file", 0.95, "Priority 3.00 is below 4.0"]);
    expect(suggestLabel("GB", scores, reasons, 3.6)[0]).toBe("file");
    expect(suggestLabel("GB", scores, reasons, 3.6, "technology")).toEqual([
      "shortlist",
      0.55,
      "Priority 3.60 is at or above 3.5",
    ]);
    expect(suggestLabel("GB", scores, reasons, 3.4, "technology")[0]).toBe("file");
  });

  it("scores with the LLM", async () => {
    const db = testDb();
    const now = new Date("2026-12-20T00:00:00Z");
    const inserted = insertInitiative(db, {
      name: "Family Support Bot",
      country: "GB",
      implementing_org: "Helping Hands",
      summary: "A chatbot that helps families find support.",
      stage: "pilot",
      evidence_level: "descriptive",
      first_seen_at: new Date("2026-11-20T00:00:00Z"),
    });
    const reply = {
      relevance: { score: 5, reason: "Directly helps families." },
      transferability: { score: 4, reason: "Needs modest adaptation." },
      checklist: [
        { item: "population_scale", answer: "yes", note: "Small city-state fits." },
        { item: "legal_data", answer: "partly", note: "Needs PDPA review." },
        { item: "cultural_language", answer: "yes", note: "Multilingual ready." },
        { item: "cost_vendor", answer: "unknown", note: "No vendor info." },
        { item: "pillar_fit", answer: "yes", note: "Fits pillar A." },
      ],
      risk_level: "medium",
      risk_reasons: ["Privacy risk from client data."],
    };
    const llm = new FakeLLM([reply]);

    expect(await scoreInitiatives(db, llm, now)).toBe(1);

    const updated = loadInitiative(db, inserted.id);
    expect(updated.needs_scoring).toBe(false);
    expect(Object.keys(updated.scores)).toHaveLength(5);
    expect(updated.scores).toEqual({
      relevance: 5,
      novelty: 3,
      evidence: 3,
      maturity: 3,
      transferability: 4,
    });
    expect(updated.priority).toBe(3.9);
    expect(updated.checklist).toHaveLength(5);
    expect(updated.risk_level).toBe("medium");

    const calls = assessCalls(db);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      model: "fake-llm",
      prompt_version: "assess_v1",
      initiative_id: inserted.id,
      input_tokens: 10,
      output_tokens: 5,
      ok: true,
    });
    expect(llm.calls).toHaveLength(1);
    const payload = JSON.parse(llm.calls[0][1]);
    expect(payload.name).toBe("Family Support Bot");
  });

  it("skips the LLM for Singapore", async () => {
    const db = testDb();
    const now = new Date("2026-12-20T00:00:00Z");
    const inserted = insertInitiative(db, {
      name: "SG Family Portal",
      country: "SG",
      stage: "pilot",
      evidence_level: "rct",
      first_seen_at: new Date("2026-12-01T00:00:00Z"),
    });
    const llm = new FakeLLM([]);

    expect(await scoreInitiatives(db, llm, now)).toBe(1);

    const updated = loadInitiative(db, inserted.id);
    expect(updated.needs_scoring).toBe(false);
    expect(updated.scores.relevance).toBe(3);
    expect(updated.scores.transferability).toBe(3);
    expect(updated.score_reasons.relevance).toBe("Singapore baseline, not assessed");
    expect(updated.score_reasons.transferability).toBe("Singapore baseline, not assessed");
    expect(updated.checklist).toEqual([]);
    expect(updated.risk_level).toBeNull();
    expect(updated.suggested_label).toBe("known_in_sg");
    expect(updated.priority).toBeGreaterThan(0);
    expect(llm.calls).toHaveLength(0);
    expect(assessCalls(db)).toHaveLength(0);
  });

  it("marks Singapore twins", async () => {
    const db = testDb();
    const now = new Date("2026-12-20T00:00:00Z");
    const embedding = new Float32Array([1, 0, 0, 0]);
    insertInitiative(db, {
      name: "Singapore Family App",
      country: "SG",
      embedding: toBlob(embedding),
      needs_scoring: false,
    });
    const inserted = insertInitiative(db, {
      name: "Family App",
      country: "GB",
      embedding: toBlob(embedding),
      first_seen_at: new Date("2026-11-20T00:00:00Z"),
    });
    const llm = new FakeLLM([
      {
        relevance: { score: 4, reason: "Relevant to families." },
        transferability: { score: 4, reason: "Easily adapted." },
        risk_level: "low",
      },
    ]);

    expect(await scoreInitiatives(db, llm, now)).toBe(1);

    const updated = loadInitiative(db, inserted.id);
    expect(updated.needs_scoring).toBe(false);
    expect(updated.scores.novelty).toBe(1);
    expect(updated.score_reasons.novelty).toBe("Similar to 'Singapore Family App' in Singapore");
    expect(updated.suggested_label).toBe("known_in_sg");
    expect(updated.suggested_confidence).toBe(0.9);
    expect(updated.suggested_reason).toBe("Similar to 'Singapore Family App' in Singapore");
  });

  it("leaves invalid assessments for retry", async () => {
    const db = testDb();
    const now = new Date("2026-12-20T00:00:00Z");
    const inserted = insertInitiative(db, {
      name: "Incomplete Reply",
      country: "GB",
      first_seen_at: new Date("2026-11-20T00:00:00Z"),
    });
    const llm = new FakeLLM([
      {
        transferability: { score: 4, reason: "Easily adapted." },
        risk_level: "low",
      },
    ]);

    expect(await scoreInitiatives(db, llm, now)).toBe(0);

    const updated = loadInitiative(db, inserted.id);
    expect(updated.needs_scoring).toBe(true);

    const calls = assessCalls(db);
    expect(calls).toHaveLength(1);
    expect(calls[0].ok).toBe(false);
    expect(calls[0].error).toBeTruthy();
    expect(calls[0].initiative_id).toBe(inserted.id);
    expect(calls[0].input_tokens).toBe(10);
    expect(calls[0].output_tokens).toBe(5);
  });
});
