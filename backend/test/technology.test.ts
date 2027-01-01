import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import {
  documents,
  extractions,
  initiativeEvents,
  initiatives,
  type NewInitiative,
} from "../src/db/schema.ts";
import { HashEmbedder } from "../src/embed.ts";
import { extractPending } from "../src/extract/extractor.ts";
import { EvidenceSchema, parseTechnologyOutput } from "../src/extract/schema.ts";
import { FakeLLM, type FakeResponse } from "../src/llm.ts";
import { renderPrompt } from "../src/prompts.ts";
import { resolvePending } from "../src/resolve.ts";
import { scoreInitiatives } from "../src/score.ts";
import { KNOWN_TOOLS } from "../src/seed/loader.ts";
import { PROBLEMS, TECH_AREAS } from "../src/taxonomy.ts";
import { testDb } from "./helpers.ts";

const NOW = new Date("2026-12-25T03:00:00Z");
const PAGE =
  "Researchers at Example University built HomeSense, a radar device that notices falls at home. " +
  "In a trial, 40 older adults living alone used the device for three months. " +
  "The device found 92 per cent of falls without a camera. ".repeat(8);

function addDoc(db: Db, extra: Partial<typeof documents.$inferInsert> = {}): number {
  const n = db.select().from(documents).all().length;
  return db
    .insert(documents)
    .values({
      url: `https://ex.org/${n}`,
      language: "en",
      status: "fetched",
      fetched_at: NOW,
      text: PAGE,
      ...extra,
    })
    .returning({ id: documents.id })
    .get().id;
}

function technology(overrides: Record<string, unknown> = {}) {
  return {
    name: "HomeSense",
    developer: "Example University",
    country: null,
    tech_areas: ["home_sensing_robots", "made_up"],
    what_it_does: "A radar device that notices when someone falls at home.",
    readiness: "tested",
    evidence_level: "descriptive",
    supporting_quotes: {
      name: "built HomeSense, a radar device",
      developer: "Researchers at Example University",
      readiness: "40 older adults living alone used the device",
      evidence_level: "found 92 per cent of falls",
    },
    ...overrides,
  };
}

function assessment(overrides: Record<string, unknown> = {}) {
  return {
    problems: ["isolated_seniors", "not_a_problem"],
    relevance: { score: 5, reason: "Helps seniors living alone." },
    use_idea: "Befriending services could offer it to seniors who live alone.",
    transferability: { score: 4, reason: "Suits flats." },
    risk_level: "medium",
    ...overrides,
  };
}

function addInitiative(db: Db, values: NewInitiative) {
  return db.insert(initiatives).values(values).returning().get();
}

async function extractOne(reply: FakeResponse) {
  const db = testDb();
  const id = addDoc(db);
  const llm = new FakeLLM([reply]);
  await extractPending(db, llm, { limit: 10, concurrency: 1 });
  const doc = db.select().from(documents).where(eq(documents.id, id)).get()!;
  return { db, llm, doc, rows: db.select().from(extractions).all() };
}

describe("technology prompts", () => {
  it("fills in every problem and technology area", () => {
    const extract = renderPrompt("extract_v2");
    const assess = renderPrompt("assess_v2");
    for (const code of Object.keys(PROBLEMS)) {
      expect(extract).toContain(`- ${code}: `);
      expect(assess).toContain(`- ${code}: `);
    }
    for (const code of Object.keys(TECH_AREAS)) expect(extract).toContain(`- ${code}: `);
    expect(extract + assess).not.toContain("{{");
  });
});

describe("technology extraction", () => {
  it("stores what a page says about a technology", async () => {
    const { llm, doc, rows } = await extractOne({ technologies: [technology()] });
    expect(llm.calls[0][0]).toBe(renderPrompt("extract_v2"));
    expect(doc.status).toBe("extracted");
    expect(rows).toHaveLength(1);
    expect(rows[0].prompt_version).toBe("extract_v2");
    expect(rows[0].data).toMatchObject({
      initiative_name: "HomeSense",
      implementing_org: "Example University",
      readiness: "tested",
      tech_areas: ["home_sensing_robots"],
    });
  });

  it("drops concepts", async () => {
    const { doc, rows } = await extractOne({ technologies: [technology({ readiness: "concept" })] });
    expect(rows).toHaveLength(0);
    expect(doc.status).toBe("not_initiative");
    expect(doc.status_detail).toBe("Earlier than a working prototype");
  });

  it("drops technologies whose readiness has no quote on the page", async () => {
    const quotes = { name: "built HomeSense, a radar device", readiness: "zzzz qqqq xxxx wwww vvvv" };
    const { doc, rows } = await extractOne({ technologies: [technology({ supporting_quotes: quotes })] });
    expect(rows).toHaveLength(0);
    expect(doc.status_detail).toBe("No quote shows a working prototype");
  });

  it("skips pages more than a year old", async () => {
    const db = testDb();
    const old = addDoc(db, { published_at: new Date("2016-12-03T00:00:00Z") });
    const llm = new FakeLLM([]);
    await extractPending(db, llm, { limit: 10, concurrency: 1 });
    expect(llm.calls).toHaveLength(0);
    expect(db.select().from(documents).where(eq(documents.id, old)).get()).toMatchObject({
      status: "rejected",
      status_detail: "Published more than a year ago",
    });
  });
});

describe("technology entries", () => {
  function addEvidence(db: Db, data: Record<string, unknown>) {
    db.insert(extractions)
      .values({ document_id: addDoc(db), data: EvidenceSchema.parse(data), model: "fake", prompt_version: "x" })
      .run();
  }
  const base = { initiative_name: "HomeSense", what_it_does: "A radar device that notices falls." };

  it("keep the furthest readiness and record the move", async () => {
    const db = testDb();
    addEvidence(db, { ...base, readiness: "tested", tech_areas: ["home_sensing_robots"] });
    addEvidence(db, { ...base, readiness: "prototype", tech_areas: ["assistive"] });
    addEvidence(db, { ...base, readiness: "on_market" });
    const stats = await resolvePending(db, new HashEmbedder(), new FakeLLM([]), NOW);
    expect(stats).toMatchObject({ new: 1, merged: 2 });
    const row = db.select().from(initiatives).get()!;
    expect(row.readiness).toBe("on_market");
    expect(row.tech_areas).toEqual(["home_sensing_robots", "assistive"]);
    const moves = db.select().from(initiativeEvents).where(eq(initiativeEvents.kind, "readiness_change")).all();
    expect(moves).toMatchObject([{ from_readiness: "tested", to_readiness: "on_market" }]);
  });

  const tech: NewInitiative = {
    name: "HomeSense",
    summary: "A radar device that notices falls.",
    readiness: "tested",
    evidence_level: "descriptive",
    first_seen_at: NOW,
  };
  const load = (db: Db, id: number) => db.select().from(initiatives).where(eq(initiatives.id, id)).get()!;

  it("are scored on problem fit and readiness", async () => {
    const db = testDb();
    const row = addInitiative(db, { ...tech, country: "SG" });
    const llm = new FakeLLM([assessment()]);
    await scoreInitiatives(db, llm, NOW);
    const scored = load(db, row.id);
    expect(llm.calls[0][0]).toBe(renderPrompt("assess_v2"));
    expect(scored.problems).toEqual(["isolated_seniors"]);
    expect(scored.use_idea).toContain("Befriending");
    expect(scored.scores).toEqual({ relevance: 5, novelty: 5, evidence: 3, maturity: 3, transferability: 4 });
    expect(scored.score_reasons.maturity).toBe("Readiness: tested");
    expect(scored.priority).toBe(4.35);
    // From a Singapore lab, yet not marked as already in Singapore.
    expect(scored.suggested_label).toBe("shortlist");
  });

  it("are not relevant when they fit no problem", async () => {
    const db = testDb();
    const row = addInitiative(db, tech);
    await scoreInitiatives(db, new FakeLLM([assessment({ problems: [] })]), NOW);
    expect(load(db, row.id)).toMatchObject({ suggested_label: "not_relevant", problems: [], use_idea: null });
  });

  it("are known when a listed Singapore tool does the same job", async () => {
    const db = testDb();
    const same = addInitiative(db, tech);
    const invented = addInitiative(db, { ...tech, name: "Other" });
    const llm = new FakeLLM([
      assessment({ already_in_singapore: "Scribe" }),
      assessment({ already_in_singapore: "Not in the list" }),
    ]);
    await scoreInitiatives(db, llm, NOW, 1);
    const shown = JSON.parse(llm.calls[0][1]).singapore_tools;
    expect(shown.map((tool: { name: string }) => tool.name)).toEqual(KNOWN_TOOLS.map((tool) => tool.name));
    expect(load(db, same.id)).toMatchObject({
      suggested_label: "known_in_sg",
      suggested_reason: "Similar to 'Scribe' in Singapore",
    });
    expect(load(db, invented.id).suggested_label).toBe("shortlist");
  });
});

describe("problem text", () => {
  const problem = (text: string | null) =>
    parseTechnologyOutput({ technologies: [technology({ problem_addressed: text })] }).evidence[0].problem_addressed;

  it("drops problem codes the model copied from its instructions", () => {
    expect(problem("Autism found late (child_development)")).toBe("Autism found late");
    expect(problem("Falls at home (isolated_seniors, early_needs) go unseen")).toBe("Falls at home go unseen");
  });

  it("keeps ordinary brackets", () => {
    expect(problem("Falls (one in three seniors a year)")).toBe("Falls (one in three seniors a year)");
    expect(problem(null)).toBeNull();
  });
});
