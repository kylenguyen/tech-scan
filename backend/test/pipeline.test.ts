import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { listEntries, publications, runs } from "../src/db/schema.ts";
import type { Db } from "../src/db/index.ts";
import { Fetcher } from "../src/fetch/http.ts";
import { FakeLLM, LLMError, type LLMClient } from "../src/llm.ts";
import { runPipeline, type PipelineDeps } from "../src/pipeline.ts";
import { loadRegister } from "../src/seed/register.ts";
import { fakeWorld, WORLD_REGISTER, type FakeWorld } from "./fake-world.ts";
import { fakeFetch, testDb, testSettings, type Handler } from "./helpers.ts";

const BASE = new Date("2027-01-06T02:00:00Z");
const EARLIER = new Date("2026-12-30T02:00:00Z");

function makeFetcher(handler: Handler): Fetcher {
  return new Fetcher({
    userAgent: "TechScan/0.1 (test)",
    fetch: fakeFetch(handler),
    sleep: async () => {},
    clock: () => 100,
  });
}

function worldFetcher(world: FakeWorld): Fetcher {
  return new Fetcher({
    userAgent: "test",
    fetch: world.fetch,
    sleep: async () => {},
    clock: () => 100,
  });
}

function runWorld(db: Db, world: FakeWorld, overrides: Partial<PipelineDeps> = {}) {
  return runPipeline(db, testSettings(), {
    fetcher: worldFetcher(world),
    llm: world.llm,
    nowFn: () => world.now,
    ...overrides,
  });
}

function quietDeps(overrides: Partial<PipelineDeps> = {}): PipelineDeps {
  return {
    fetcher: makeFetcher(() => new Response("missing", { status: 404 })),
    llm: new FakeLLM([]),
    nowFn: () => BASE,
    skipCollect: true,
    ...overrides,
  };
}

function listedRows(db: Db, week: string) {
  return db
    .select({ title: publications.title, score: publications.score, read_from: publications.read_from })
    .from(listEntries)
    .innerJoin(publications, eq(listEntries.publication_id, publications.id))
    .where(eq(listEntries.week_start, week))
    .orderBy(asc(listEntries.position))
    .all();
}

describe("pipeline run", () => {
  it("makes a list each week from a made-up web", async () => {
    const db = testDb();
    loadRegister(db, WORLD_REGISTER);
    const world = fakeWorld(BASE);
    world.now = EARLIER;

    const first = await runWorld(db, world);
    expect(first.status).toBe("success");
    expect(first.stats).toMatchObject({
      feeds_read: 6,
      feeds_failed: 1,
      new_publications: 2,
      pages_opened: 1,
      list_week: "2026-12-28",
      listed: 2,
    });
    expect(listedRows(db, "2026-12-28").map((row) => row.title)).toEqual([
      "Quantum link holds for 30 days across 40 km of city fibre",
      "Battery-free ring reads heart rhythm in a six-week home trial",
    ]);

    world.now = BASE;
    const second = await runWorld(db, world);
    expect(second.status).toBe("success");
    expect(second.stats).toMatchObject({
      new_publications: 7,
      sorted: 7,
      emerging: 6,
      list_week: "2027-01-04",
      listed: 5,
      checked: 6,
      check_failed: 1,
      labelled: 2,
    });
    const rows = listedRows(db, "2027-01-04");
    expect(rows.map((row) => row.title)).toEqual([
      "Robot arm learns to help people dress from ten demonstrations",
      "National plan for moving to post-quantum encryption",
      "Agent sandbox blocks tool misuse in company test",
      "Tactile display lets blind readers feel moving graphics",
      "City opens robot guide service at metro stations",
    ]);
    expect(rows.map((row) => row.score)).toEqual([72, 70, 57, 54, 53]);
    expect(rows[3].read_from).toBe("summary");
  });

  it("records a failed source and goes on", async () => {
    const db = testDb();
    loadRegister(db, WORLD_REGISTER);
    const world = fakeWorld(BASE);

    const summary = await runWorld(db, world);

    expect(summary.status).toBe("success");
    expect(summary.stats.errors).toEqual(["Closed Agency: HTTP 403 for https://closed.example/rss.xml"]);
  });

  it("succeeds when labelling fails", async () => {
    const db = testDb();
    loadRegister(db, WORLD_REGISTER);
    const world = fakeWorld(BASE);
    const llm: LLMClient = {
      model: world.llm.model,
      async completeJson(req) {
        if (req.system.startsWith("You describe")) throw new LLMError("no labels");
        return world.llm.completeJson(req);
      },
    };

    const summary = await runWorld(db, world, { llm });

    expect(summary.status).toBe("success");
    const errors = summary.stats.errors as string[];
    expect(errors.some((text) => text.startsWith("Labelling failed:"))).toBe(true);
    expect(db.select().from(listEntries).all().length).toBeGreaterThan(0);
  });

  it("records a failed run", async () => {
    const db = testDb();
    loadRegister(db, WORLD_REGISTER);
    const world = fakeWorld(BASE);
    const llm: LLMClient = {
      model: "fake-llm",
      async completeJson() {
        throw new LLMError("boom");
      },
    };

    const summary = await runWorld(db, world, { llm });

    expect(summary.status).toBe("failed");
    expect(summary.error).toContain("Sorting failed: boom");
    expect(summary.run_id).not.toBeNull();
    const row = db.select().from(runs).where(eq(runs.id, summary.run_id as number)).get();
    expect(row?.status).toBe("failed");
    expect(row?.finished_at).not.toBeNull();
  });

  it("fails without an API key", async () => {
    const db = testDb();
    const summary = await runPipeline(db, testSettings({ deepseekApiKey: "" }), {
      fetcher: makeFetcher(() => new Response("missing", { status: 404 })),
      nowFn: () => BASE,
    });

    expect(summary.status).toBe("failed");
    expect(summary.error).toContain("DEEPSEEK_API_KEY is not set");
    expect(summary.run_id).not.toBeNull();
    const row = db.select().from(runs).where(eq(runs.id, summary.run_id as number)).get();
    expect(row?.status).toBe("failed");
    expect(row?.error).toContain("DEEPSEEK_API_KEY is not set");
  });

  it("skips reading the sources when asked", async () => {
    const db = testDb();
    const fetch = fakeFetch(() => new Response("unexpected request", { status: 500 }));
    const fetcher = new Fetcher({
      userAgent: "TechScan/0.1 (test)",
      fetch,
      sleep: async () => {},
      clock: () => 100,
    });

    const summary = await runPipeline(db, testSettings(), {
      fetcher,
      llm: new FakeLLM([]),
      nowFn: () => BASE,
      skipCollect: true,
    });

    expect(summary.status).toBe("success");
    expect(fetch.requests).toHaveLength(0);
    expect(summary.stats.feeds_read).toBe(0);
  });

  it("skips while another run is running", async () => {
    const db = testDb();
    db.insert(runs)
      .values({ status: "running", started_at: new Date(BASE.getTime() - 3_600_000) })
      .run();
    const skipped = await runPipeline(db, testSettings(), quietDeps());
    expect(skipped.status).toBe("skipped");
    expect(skipped.run_id).toBeNull();
    expect(skipped.stats).toEqual({});
    expect(skipped.error).toBe("Another run is in progress");

    const other = testDb();
    other
      .insert(runs)
      .values({ status: "running", started_at: new Date(BASE.getTime() - 7 * 3_600_000) })
      .run();
    const summary = await runPipeline(other, testSettings(), quietDeps());
    expect(summary.status).toBe("success");
    expect(summary.run_id).not.toBeNull();
  });
});
