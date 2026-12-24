import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createApp } from "../src/api/app.ts";
import { createUser } from "../src/auth.ts";
import type { Settings } from "../src/config.ts";
import type { Db } from "../src/db/index.ts";
import { documents, extractions, initiatives, queueItems, runs, sources, queries } from "../src/db/schema.ts";
import { HashEmbedder, type Embedder } from "../src/embed.ts";
import { Fetcher } from "../src/fetch/http.ts";
import { FakeLLM, loadPrompt } from "../src/llm.ts";
import { runPipeline, type PipelineDeps } from "../src/pipeline.ts";
import { weekStartFor } from "../src/queue.ts";
import { seededRandom } from "../src/util.ts";
import { fakeFetch, testDb, testSettings, type Handler } from "./helpers.ts";

const NOW = new Date("2026-12-24T06:00:00Z");

function makeFetcher(handler: Handler): Fetcher {
  return new Fetcher({
    userAgent: "TechScan/0.1 (test)",
    fetch: fakeFetch(handler),
    sleep: async () => {},
    clock: () => 100,
  });
}

function quietDeps(overrides: Partial<PipelineDeps> = {}): PipelineDeps {
  return {
    fetcher: makeFetcher(() => new Response("missing", { status: 404 })),
    llm: new FakeLLM([]),
    embedder: new HashEmbedder(),
    nowFn: () => NOW,
    rng: seededRandom(0),
    skipDiscover: true,
    ...overrides,
  };
}

function rssFeed(items: Array<{ title: string; link: string }>): string {
  const body = items
    .map((item) => `<item><title>${item.title}</title><link>${item.link}</link></item>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Example</title><link>https://feeds.example</link><description>Example feed</description>${body}</channel></rss>`;
}

function articleHtml(name: string): string {
  const text =
    `The ${name} is a pilot programme in the United Kingdom that helps families with young children. ` +
    "It is run by a public agency and reaches households across the country. ";
  return (
    `<html><head><title>${name}</title></head><body><article><p>` +
    text.repeat(4) +
    `</p></article></body></html>`
  );
}

describe("pipeline run", () => {
  it("runs offline end to end", async () => {
    const db: Db = testDb();
    const settings: Settings = testSettings();

    db.insert(sources)
      .values({
        name: "Example feed",
        url: "https://feeds.example/rss.xml",
        kind: "rss",
        country: "SG",
        language: "en",
        tier: 1,
        pillars: ["A"],
      })
      .run();
    db.insert(queries)
      .values({
        text: "family support",
        pillar: "A",
        language: "en",
        engines: ["gdelt"],
      })
      .run();

    const feed = rssFeed([
      { title: "Family Support App pilot", link: "https://news.example/a" },
      { title: "School Meals Programme pilot", link: "https://news.example/b" },
    ]);
    const handler: Handler = (req) => {
      const url = new URL(req.url);
      if (url.pathname === "/robots.txt") return new Response("missing", { status: 404 });
      if (url.hostname === "feeds.example") {
        return new Response(feed, { status: 200, headers: { "Content-Type": "application/rss+xml" } });
      }
      if (url.hostname === "api.gdeltproject.org") {
        return new Response(JSON.stringify({ articles: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.pathname === "/a") {
        return new Response(articleHtml("Family Support App"), {
          status: 200,
          headers: { "Content-Type": "text/html" },
        });
      }
      if (url.pathname === "/b") {
        return new Response(articleHtml("School Meals Programme"), {
          status: 200,
          headers: { "Content-Type": "text/html" },
        });
      }
      return new Response("not found", { status: 404 });
    };

    const reply = (system: string, user: string): Record<string, unknown> => {
      if (system === loadPrompt("extract_v1")) {
        const name = user.includes("School Meals Programme")
          ? "School Meals Programme"
          : "Family Support App";
        return {
          initiatives: [
            {
              initiative_name: name,
              country: "GB",
              pillars: ["A"],
              what_it_does: `${name} is a pilot programme that helps families with young children.`,
              stage: "pilot",
              supporting_quotes: {
                initiative_name: name,
                country: "United Kingdom",
                stage: "pilot",
              },
            },
          ],
        };
      }
      if (system === loadPrompt("merge_v1")) {
        return { same: false, reason: "x" };
      }
      if (system === loadPrompt("assess_v1")) {
        return {
          relevance: { score: 5, reason: "r" },
          transferability: { score: 4, reason: "t" },
          checklist: [],
          risk_level: "low",
          risk_reasons: [],
        };
      }
      throw new Error("unexpected prompt");
    };

    const summary = await runPipeline(db, settings, {
      fetcher: makeFetcher(handler),
      llm: new FakeLLM(Array(50).fill(reply)),
      embedder: new HashEmbedder(),
      nowFn: () => NOW,
      rng: seededRandom(0),
    });

    expect(summary.status).toBe("success");
    expect(summary.run_id).not.toBeNull();
    const allInitiatives = db.select().from(initiatives).all();
    expect(allInitiatives.length).toBeGreaterThan(0);
    const week = weekStartFor(NOW, settings.timezone);
    const queued = db.select().from(queueItems).where(eq(queueItems.week_start, week)).all();
    expect(queued.length).toBeGreaterThan(0);

    createUser(db, "kyle", "longenough1", "reviewer");
    const app = await createApp(settings, db, () => NOW);
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { username: "kyle", password: "longenough1" },
      });
      expect(login.statusCode).toBe(200);
      const rawCookie = login.headers["set-cookie"];
      const cookieHeader = Array.isArray(rawCookie) ? rawCookie[0] : rawCookie;
      const token = /ts_session=([^;]+)/.exec(cookieHeader ?? "")?.[1];
      expect(token).toBeTruthy();

      const res = await app.inject({
        method: "GET",
        url: "/api/review/queue",
        cookies: { ts_session: token ?? "" },
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.week_start).toBe(week);
      expect(body.items.length).toBeGreaterThanOrEqual(queued.length);
      expect(body.items.length).toBeGreaterThan(0);
    } finally {
      await app.close();
    }
  });

  it("skips while another run is running", async () => {
    const db = testDb();
    db.insert(runs)
      .values({ status: "running", started_at: new Date(NOW.getTime() - 3_600_000) })
      .run();
    const skipped = await runPipeline(db, testSettings(), quietDeps());
    expect(skipped.status).toBe("skipped");
    expect(skipped.run_id).toBeNull();
    expect(skipped.stats).toEqual({});
    expect(skipped.error).toBe("Another run is in progress");

    const other = testDb();
    other
      .insert(runs)
      .values({ status: "running", started_at: new Date(NOW.getTime() - 7 * 3_600_000) })
      .run();
    const summary = await runPipeline(other, testSettings(), quietDeps());
    expect(summary.status).toBe("success");
    expect(summary.run_id).not.toBeNull();
  });

  it("records a failed run", async () => {
    const db = testDb();
    const doc = db
      .insert(documents)
      .values({
        url: "https://example.com/doc",
        title: "Family support programme",
        language: "en",
        status: "extracted",
        fetched_at: NOW,
        text: "The Family Support App is a pilot programme in the United Kingdom.",
      })
      .returning()
      .get();
    db.insert(extractions)
      .values({
        document_id: doc.id,
        data: {
          initiative_name: "Family Support App",
          country: "GB",
          pillars: ["A"],
          what_it_does: "A mobile app that helps families find support.",
        },
        model: "fake-llm",
        prompt_version: "extract_v1",
      })
      .run();

    const embedder: Embedder = {
      dim: 4,
      async embed() {
        throw new Error("boom");
      },
    };

    const summary = await runPipeline(
      db,
      testSettings(),
      quietDeps({ embedder, llm: new FakeLLM([]) }),
    );

    expect(summary.status).toBe("failed");
    expect(summary.error).toContain("boom");
    expect(summary.run_id).not.toBeNull();
    const row = db.select().from(runs).where(eq(runs.id, summary.run_id as number)).get();
    expect(row?.status).toBe("failed");
    expect(row?.error).toContain("boom");
    expect(row?.finished_at).not.toBeNull();
    expect(Object.keys(row?.stats ?? {})).toContain("llm_input_tokens");
  });

  it("fails without an API key", async () => {
    const db = testDb();
    const summary = await runPipeline(db, testSettings({ deepseekApiKey: "" }), {
      fetcher: makeFetcher(() => new Response("missing", { status: 404 })),
      embedder: new HashEmbedder(),
      nowFn: () => NOW,
      rng: seededRandom(0),
      skipDiscover: true,
    });

    expect(summary.status).toBe("failed");
    expect(summary.error).toContain("DEEPSEEK_API_KEY is not set");
    expect(summary.run_id).not.toBeNull();
    const row = db.select().from(runs).where(eq(runs.id, summary.run_id as number)).get();
    expect(row?.status).toBe("failed");
    expect(row?.error).toContain("DEEPSEEK_API_KEY is not set");
  });

  it("skips discovery when asked", async () => {
    const db = testDb();
    db.insert(sources)
      .values({
        name: "Example feed",
        url: "https://feeds.example/rss.xml",
        kind: "rss",
        country: "SG",
        language: "en",
        tier: 1,
        pillars: ["A"],
      })
      .run();
    db.insert(queries)
      .values({
        text: "family support",
        pillar: "A",
        language: "en",
        engines: ["gdelt"],
      })
      .run();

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
      embedder: new HashEmbedder(),
      nowFn: () => NOW,
      rng: seededRandom(0),
      skipDiscover: true,
    });

    expect(summary.status).toBe("success");
    expect(fetch.requests).toHaveLength(0);
    expect(summary.stats.sources_polled).toBe(0);
    expect(summary.stats.queries_run).toBe(0);
  });
});
