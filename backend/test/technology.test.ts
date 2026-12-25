import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import {
  documents,
  extractions,
  initiatives,
  queries,
  queueItems,
  sources,
  type NewInitiative,
} from "../src/db/schema.ts";
import { HashEmbedder, toBlob } from "../src/embed.ts";
import { extractPending } from "../src/extract/extractor.ts";
import { EvidenceSchema, parseTechnologyOutput } from "../src/extract/schema.ts";
import { documentsByLane, shareByLane } from "../src/lanes.ts";
import { FakeLLM, type FakeResponse } from "../src/llm.ts";
import { renderPrompt } from "../src/prompts.ts";
import { buildQueue } from "../src/queue.ts";
import { resolvePending } from "../src/resolve.ts";
import { scoreInitiatives } from "../src/score.ts";
import { loadKnownTools } from "../src/seed/loader.ts";
import { PROBLEMS, TECH_AREAS } from "../src/taxonomy.ts";
import { seededRandom } from "../src/util.ts";
import { testDb } from "./helpers.ts";

const NOW = new Date("2026-12-25T03:00:00Z");
const PAGE =
  "Researchers at Example University built HomeSense, a radar device that notices falls at home. " +
  "In a trial, 40 older adults living alone used the device for three months. " +
  "The device found 92 per cent of falls without a camera. ".repeat(8);

function addSource(db: Db, lane: "initiative" | "technology"): number {
  return db
    .insert(sources)
    .values({ name: lane, url: `https://${lane}.example/feed`, country: "US", language: "en", tier: 6, pillars: ["A"], lane })
    .returning({ id: sources.id })
    .get().id;
}

function addDoc(db: Db, sourceId: number | null, extra: Partial<typeof documents.$inferInsert> = {}): number {
  const n = db.select().from(documents).all().length;
  return db
    .insert(documents)
    .values({
      url: `https://ex.org/${n}`,
      source_id: sourceId,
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
    pillars: ["A"],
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
  const id = addDoc(db, addSource(db, "technology"));
  const llm = new FakeLLM([reply]);
  await extractPending(db, llm, { limit: 10, concurrency: 1, techShare: 0.3 });
  const doc = db.select().from(documents).where(eq(documents.id, id)).get()!;
  return { db, llm, doc, rows: db.select().from(extractions).all() };
}

describe("technology prompts", () => {
  it("fills in every problem and technology area", () => {
    const extract = renderPrompt("extract_tech_v1");
    const assess = renderPrompt("assess_tech_v1");
    for (const code of Object.keys(PROBLEMS)) {
      expect(extract).toContain(`- ${code}: `);
      expect(assess).toContain(`- ${code}: `);
    }
    for (const code of Object.keys(TECH_AREAS)) expect(extract).toContain(`- ${code}: `);
    expect(extract + assess).not.toContain("{{");
  });
});

describe("technology extraction", () => {
  it("reads technology pages with the technology prompt", async () => {
    const { llm, doc, rows } = await extractOne({ technologies: [technology()] });
    expect(llm.calls[0][0]).toBe(renderPrompt("extract_tech_v1"));
    expect(doc.status).toBe("extracted");
    expect(rows).toHaveLength(1);
    expect(rows[0].prompt_version).toBe("extract_tech_v1");
    expect(rows[0].data).toMatchObject({
      kind: "technology",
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

  it("skips technology pages more than a year old, but not old programme pages", async () => {
    const db = testDb();
    const published = { published_at: new Date("2016-12-03T00:00:00Z") };
    const old = addDoc(db, addSource(db, "technology"), published);
    addDoc(db, addSource(db, "initiative"), published);
    const llm = new FakeLLM([{ initiatives: [] }]);
    await extractPending(db, llm, { limit: 10, concurrency: 1, techShare: 0.3 });
    expect(llm.calls).toHaveLength(1);
    expect(db.select().from(documents).where(eq(documents.id, old)).get()).toMatchObject({
      status: "rejected",
      status_detail: "Published more than a year ago",
    });
  });

  it("keeps using the initiative prompt for other pages", async () => {
    const db = testDb();
    addDoc(db, addSource(db, "initiative"));
    const llm = new FakeLLM([{ initiatives: [] }]);
    await extractPending(db, llm, { limit: 10, concurrency: 1, techShare: 0.3 });
    expect(llm.calls[0][0]).toContain('"initiatives"');
    expect(llm.calls[0][0]).not.toContain('"technologies"');
  });
});

describe("lanes", () => {
  it("takes the lane from the source or the query", () => {
    const db = testDb();
    const queryId = db
      .insert(queries)
      .values({ text: "q", pillar: "A", language: "en", lane: "technology" })
      .returning({ id: queries.id })
      .get().id;
    const a = addDoc(db, addSource(db, "technology"));
    const b = addDoc(db, null, { query_id: queryId });
    const c = addDoc(db, addSource(db, "initiative"));
    const d = addDoc(db, null);
    const lanes = new Map(documentsByLane(db, "fetched", []).map((doc) => [doc.id, doc.lane]));
    expect([a, b, c, d].map((id) => lanes.get(id))).toEqual(["technology", "technology", "initiative", "initiative"]);
  });

  it("keeps a share for technology and passes on unused places", () => {
    const items = (lane: "initiative" | "technology", n: number) => Array.from({ length: n }, () => ({ lane }));
    const count = (initiative: number, tech: number, limit: number) => {
      const chosen = shareByLane([...items("initiative", initiative), ...items("technology", tech)], limit, 0.3);
      const techCount = chosen.filter((item) => item.lane === "technology").length;
      return [chosen.length - techCount, techCount];
    };
    expect(count(100, 100, 10)).toEqual([7, 3]);
    expect(count(100, 1, 10)).toEqual([9, 1]);
    expect(count(2, 100, 10)).toEqual([2, 8]);
    expect(count(2, 3, 10)).toEqual([2, 3]);
    expect(count(5, 5, 0)).toEqual([0, 0]);
  });
});

describe("technology entries", () => {
  function addEvidence(db: Db, data: Record<string, unknown>) {
    db.insert(extractions)
      .values({ document_id: addDoc(db, null), data: EvidenceSchema.parse(data), model: "fake", prompt_version: "x" })
      .run();
  }
  const base = { initiative_name: "HomeSense", pillars: ["A"], what_it_does: "A radar device that notices falls." };

  it("stay apart from a programme of the same name, and keep the furthest readiness", async () => {
    const db = testDb();
    addEvidence(db, { ...base, stage: "pilot" });
    addEvidence(db, { ...base, kind: "technology", readiness: "tested", tech_areas: ["home_sensing_robots"] });
    addEvidence(db, { ...base, kind: "technology", readiness: "prototype", tech_areas: ["assistive"] });
    const stats = await resolvePending(db, new HashEmbedder(), new FakeLLM([]), NOW);
    expect(stats).toMatchObject({ new: 2, merged: 1 });
    const rows = db.select().from(initiatives).orderBy(initiatives.id).all();
    expect(rows.map((row) => row.kind)).toEqual(["initiative", "technology"]);
    expect(rows[1].readiness).toBe("tested");
    expect(rows[1].tech_areas).toEqual(["home_sensing_robots", "assistive"]);
  });

  const tech: NewInitiative = {
    kind: "technology",
    name: "HomeSense",
    summary: "A radar device that notices falls.",
    pillars: ["A"],
    readiness: "tested",
    evidence_level: "descriptive",
    first_seen_at: NOW,
    embedding: toBlob(new Float32Array([1, 0])),
  };
  const load = (db: Db, id: number) => db.select().from(initiatives).where(eq(initiatives.id, id)).get()!;

  it("are scored on problem fit and readiness", async () => {
    const db = testDb();
    const row = addInitiative(db, { ...tech, country: "SG" });
    const llm = new FakeLLM([assessment()]);
    await scoreInitiatives(db, llm, NOW);
    const scored = load(db, row.id);
    expect(llm.calls[0][0]).toBe(renderPrompt("assess_tech_v1"));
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
    addInitiative(db, {
      name: "Scribe",
      country: "SG",
      summary: "Case notes.",
      needs_scoring: false,
      embedding: toBlob(new Float32Array([0, 1])),
    });
    const same = addInitiative(db, tech);
    const invented = addInitiative(db, { ...tech, name: "Other" });
    const llm = new FakeLLM([
      assessment({ already_in_singapore: "Scribe" }),
      assessment({ already_in_singapore: "Not in the list" }),
    ]);
    await scoreInitiatives(db, llm, NOW, 1);
    expect(JSON.parse(llm.calls[0][1]).singapore_tools).toEqual([{ name: "Scribe", summary: "Case notes." }]);
    expect(load(db, same.id)).toMatchObject({
      suggested_label: "known_in_sg",
      suggested_reason: "Similar to 'Scribe' in Singapore",
    });
    expect(load(db, invented.id).suggested_label).toBe("shortlist");
  });
});

describe("review queue split", () => {
  function fill(db: Db, programmes: number, technologies: number) {
    for (let i = 0; i < programmes + technologies; i++) {
      addInitiative(db, { name: `i${i}`, kind: i < programmes ? "initiative" : "technology", priority: 4, suggested_label: "file" });
    }
  }
  function kinds(db: Db) {
    return db
      .select({ kind: initiatives.kind })
      .from(queueItems)
      .innerJoin(initiatives, eq(initiatives.id, queueItems.initiative_id))
      .orderBy(queueItems.position)
      .all()
      .map((row) => row.kind);
  }

  it.each([
    [60, 60, 25, 10],
    [60, 4, 31, 4],
    [5, 60, 5, 30],
  ])("with %i initiatives and %i technologies waiting", (programmes, technologies, wantProgrammes, wantTech) => {
    const db = testDb();
    fill(db, programmes, technologies);
    expect(buildQueue(db, "2026-12-21", 35, seededRandom(1), false, 10)).toBe(35);
    const all = kinds(db);
    expect(all.filter((kind) => kind === "initiative")).toHaveLength(wantProgrammes);
    expect(all.filter((kind) => kind === "technology")).toHaveLength(wantTech);
  });

  it("mixes both kinds from the start of the week", () => {
    const db = testDb();
    fill(db, 60, 60);
    buildQueue(db, "2026-12-21", 35, seededRandom(1), false, 10);
    expect(new Set(kinds(db).slice(0, 7))).toEqual(new Set(["initiative", "technology"]));
  });
});

describe("known Singapore tools", () => {
  it("are added once, with their source page", () => {
    const db = testDb();
    expect(loadKnownTools(db)).toBe(7);
    expect(loadKnownTools(db)).toBe(0);
    const scribe = db.select().from(initiatives).where(eq(initiatives.name, "Scribe")).get()!;
    expect(scribe).toMatchObject({ country: "SG", kind: "initiative", needs_scoring: true });
    const evidence = db.select().from(extractions).where(eq(extractions.initiative_id, scribe.id)).all();
    expect(evidence).toHaveLength(1);
    expect(db.select().from(documents).all().every((doc) => doc.url.startsWith("https://www.msf.gov.sg/"))).toBe(true);
  });

  it("get an embedding on the next run", async () => {
    const db = testDb();
    loadKnownTools(db);
    await resolvePending(db, new HashEmbedder(), new FakeLLM([]), NOW);
    expect(db.select().from(initiatives).all().every((row) => row.embedding !== null)).toBe(true);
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
