import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import { documents, queries } from "../src/db/schema.ts";
import {
  FAILURE_LIMIT,
  discoverQueries,
  openalexSearch,
  reconstructAbstract,
  rotateDaily,
} from "../src/discover/search.ts";
import { Fetcher } from "../src/fetch/http.ts";
import { fakeFetch, testDb, type Handler } from "./helpers.ts";

function makeFetcher(handler: Handler) {
  const fetch = fakeFetch(handler);
  const fetcher = new Fetcher({
    userAgent: "TechScan/0.1 (test)",
    fetch,
    sleep: async () => {},
    clock: () => 100,
  });
  return { fetcher, fetch };
}

function addQuery(db: Db, overrides: Partial<typeof queries.$inferInsert> = {}) {
  return db
    .insert(queries)
    .values({
      text: "family benefits",
      language: "en",
      ...overrides,
    })
    .returning()
    .get();
}

const OPENALEX_BODY = JSON.stringify({
  meta: { count: 2, page: 1, per_page: 25 },
  results: [
    {
      id: "https://openalex.org/W1",
      doi: "https://doi.org/10.1234/example",
      title: "AI in social work case notes",
      publication_date: "2026-11-11",
      language: "en",
      primary_location: { landing_page_url: "https://journal.example/w1", pdf_url: null },
      abstract_inverted_index: { This: [0], study: [1, 4], examines: [2], AI: [3] },
    },
    {
      id: "https://openalex.org/W2",
      doi: null,
      title: "No abstract",
      publication_date: "2026-11-12",
      language: "en",
      primary_location: { landing_page_url: "https://example.org/w2", pdf_url: null },
      abstract_inverted_index: null,
    },
  ],
});

const OPENALEX_ONE = JSON.stringify({
  meta: { count: 1, page: 1, per_page: 25 },
  results: [
    {
      id: "https://openalex.org/W3",
      doi: null,
      title: "Paper title",
      publication_date: "2026-11-11",
      language: "en",
      primary_location: { landing_page_url: "https://example.org/paper", pdf_url: null },
      abstract_inverted_index: { Hello: [0], world: [1] },
    },
  ],
});

describe("search discovery", () => {
  it("rebuilds abstracts", () => {
    expect(reconstructAbstract({ world: [1], Hello: [0], again: [2] })).toBe("Hello world again");
    expect(reconstructAbstract(null)).toBe("");
    expect(reconstructAbstract(undefined)).toBe("");
    expect(reconstructAbstract({})).toBe("");
  });

  it("searches OpenAlex", async () => {
    const { fetcher, fetch } = makeFetcher(() => new Response(OPENALEX_BODY, { status: 200 }));
    const hits = await openalexSearch(fetcher, "ai social work", "2026-09-25");
    expect(hits).toHaveLength(1);
    expect(hits[0].url).toBe("https://journal.example/w1");
    expect(hits[0].title).toBe("AI in social work case notes");
    expect(hits[0].published_at).toEqual(new Date(Date.UTC(2026, 10, 11)));
    expect(hits[0].language).toBe("en");
    expect(hits[0].text?.startsWith("AI in social work case notes")).toBe(true);
    expect(hits[0].text).toContain("This study examines AI study");
    expect(fetch.requests).toHaveLength(1);
    const url = new URL(fetch.requests[0].url);
    expect(url.origin + url.pathname).toBe("https://api.openalex.org/works");
    expect(url.searchParams.get("search")).toBe("ai social work");
    expect(url.searchParams.get("filter")).toBe("from_publication_date:2026-09-25");
    expect(url.searchParams.get("per-page")).toBe("25");
    expect(url.searchParams.get("select")).toBe(
      "id,doi,title,publication_date,language,primary_location,abstract_inverted_index",
    );
    expect(url.searchParams.has("mailto")).toBe(false);
    expect(fetch.requests[0].url).not.toContain("mailto");
  });

  it("creates documents from queries", async () => {
    const db = testDb();
    const now = new Date("2026-12-24T00:00:00Z");
    const query = addQuery(db);
    const { fetcher, fetch } = makeFetcher(() => new Response(OPENALEX_ONE, { status: 200 }));
    expect(await discoverQueries(db, fetcher, now)).toEqual({
      sources_polled: 0,
      queries_run: 1,
      new_documents: 1,
      errors: [],
    });
    expect(db.select().from(documents).all()).toMatchObject([
      {
        url: "https://example.org/paper",
        query_id: query.id,
        title: "Paper title",
        text: "Paper title\n\nHello world",
        published_at: new Date(Date.UTC(2026, 10, 11)),
        language: "en",
        status: "new",
        discovered_at: now,
      },
    ]);
    expect(new URL(fetch.requests[0].url).searchParams.get("filter")).toBe("from_publication_date:2026-09-25");

    const later = new Date(now.getTime() + 21 * 3_600_000);
    expect(await discoverQueries(db, fetcher, later)).toMatchObject({ queries_run: 1, new_documents: 0, errors: [] });
    expect(db.select().from(queries).where(eq(queries.id, query.id)).get()?.last_run_at).toEqual(later);
  });

  it("stops searching when every query is refused", async () => {
    const db = testDb();
    for (let i = 0; i < 7; i++) addQuery(db, { text: `query ${i}` });
    const { fetcher, fetch } = makeFetcher(() => new Response("Too many requests", { status: 429 }));
    const stats = await discoverQueries(db, fetcher, new Date("2026-12-24T00:00:00Z"));
    expect(fetch.requests).toHaveLength(FAILURE_LIMIT * 3);
    expect(stats.queries_run).toBe(FAILURE_LIMIT);
    expect(stats.errors).toHaveLength(FAILURE_LIMIT + 1);
    expect(stats.errors.at(-1)).toBe("Search stopped for this run after 4 failures in a row");
  });

  it("starts at a different query each day", () => {
    const items = [0, 1, 2, 3, 4];
    const day1 = rotateDaily(items, new Date("2026-12-24T01:00:00Z"));
    const day2 = rotateDaily(items, new Date("2026-12-25T01:00:00Z"));
    expect(day1[0]).not.toBe(day2[0]);
    expect([...day1].sort()).toEqual(items);
    expect(rotateDaily([], new Date())).toEqual([]);
  });

  it("sends the OpenAlex key only when there is one", async () => {
    const { fetcher, fetch } = makeFetcher(() => new Response(OPENALEX_BODY, { status: 200 }));
    await openalexSearch(fetcher, "x", "2026-09-25");
    await openalexSearch(fetcher, "x", "2026-09-25", 25, "k1");
    expect(new URL(fetch.requests[0].url).searchParams.has("api_key")).toBe(false);
    expect(new URL(fetch.requests[1].url).searchParams.get("api_key")).toBe("k1");
  });

  it("continues after a query error", async () => {
    const db = testDb();
    addQuery(db, { text: "refused" });
    addQuery(db, { text: "answered" });
    const handler: Handler = (req) =>
      new URL(req.url).searchParams.get("search") === "refused"
        ? new Response("Too many requests", { status: 429 })
        : new Response(OPENALEX_ONE, { status: 200 });
    const stats = await discoverQueries(db, makeFetcher(handler).fetcher, new Date("2026-12-24T00:00:00Z"));
    expect(stats.errors).toEqual(["Query 'refused': OpenAlex rate limited"]);
    expect(stats.queries_run).toBe(2);
    expect(stats.new_documents).toBe(1);
  });
});
