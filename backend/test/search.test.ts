import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import { documents, queries } from "../src/db/schema.ts";
import {
  ENGINE_FAILURE_LIMIT,
  discoverQueries,
  gdeltSearch,
  openalexSearch,
  reconstructAbstract,
  rotateDaily,
} from "../src/discover/search.ts";
import { FetchError, Fetcher } from "../src/fetch/http.ts";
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
      pillar: "A",
      language: "en",
      engines: ["gdelt", "openalex"],
      ...overrides,
    })
    .returning()
    .get();
}

const GDELT_BODY = JSON.stringify({
  articles: [
    {
      url: "https://news.example/a",
      url_mobile: "",
      title: "Family benefit pilot",
      seendate: "20261224T053000Z",
      socialimage: "",
      domain: "news.example",
      language: "English",
      sourcecountry: "United States",
    },
    {
      url: "https://news.example/b",
      url_mobile: "",
      title: "Second article",
      seendate: "20261224T053000Z",
      socialimage: "",
      domain: "news.example",
      language: "English",
      sourcecountry: "United States",
    },
  ],
});

const GDELT_ONE = JSON.stringify({
  articles: [
    {
      url: "https://news.example/a?utm_source=x",
      url_mobile: "",
      title: "Family benefit pilot",
      seendate: "20261224T053000Z",
      socialimage: "",
      domain: "news.example",
      language: "English",
      sourcecountry: "United States",
    },
  ],
});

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
  it("parses GDELT articles", async () => {
    const { fetcher, fetch } = makeFetcher(() => new Response(GDELT_BODY, { status: 200 }));
    const hits = await gdeltSearch(fetcher, "family benefits", "en");
    expect(hits).toHaveLength(2);
    expect(hits[0]).toEqual({
      url: "https://news.example/a",
      title: "Family benefit pilot",
      published_at: new Date("2026-12-24T05:30:00Z"),
      language: "en",
      text: null,
    });
    expect(hits[1].url).toBe("https://news.example/b");
    expect(hits[1].published_at).toEqual(new Date("2026-12-24T05:30:00Z"));
    expect(fetch.requests).toHaveLength(1);
    const url = new URL(fetch.requests[0].url);
    expect(url.origin + url.pathname).toBe("https://api.gdeltproject.org/api/v2/doc/doc");
    expect(url.searchParams.get("query")).toBe("family benefits sourcelang:english");
    expect(url.searchParams.get("query")?.endsWith(" sourcelang:english")).toBe(true);
    expect(url.searchParams.get("mode")).toBe("artlist");
    expect(url.searchParams.get("format")).toBe("json");
    expect(url.searchParams.get("maxrecords")).toBe("50");
    expect(url.searchParams.get("timespan")).toBe("7d");
    expect(url.searchParams.get("sort")).toBe("datedesc");
  });

  it("handles an empty GDELT reply", async () => {
    const { fetcher } = makeFetcher(() => new Response("{}", { status: 200 }));
    expect(await gdeltSearch(fetcher, "family benefits", "en")).toEqual([]);
  });

  it("detects GDELT rate limiting", async () => {
    const statusLimited = await gdeltSearch(
      makeFetcher(() => new Response("Too many requests", { status: 429 })).fetcher,
      "family benefits",
      "en",
    ).catch((err: unknown) => err);
    expect(statusLimited).toBeInstanceOf(FetchError);
    expect((statusLimited as Error).message).toBe("GDELT rate limited");

    const bodyLimited = await gdeltSearch(
      makeFetcher(() => new Response("Please limit requests to one every 5 seconds", { status: 200 })).fetcher,
      "family benefits",
      "en",
    ).catch((err: unknown) => err);
    expect(bodyLimited).toBeInstanceOf(FetchError);
    expect((bodyLimited as Error).message).toBe("GDELT rate limited");
  });

  it("rejects GDELT non-JSON", async () => {
    const err = await gdeltSearch(
      makeFetcher(
        () => new Response("Your search contained a keyword that was too short.", { status: 200 }),
      ).fetcher,
      "ai",
      "en",
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FetchError);
    expect((err as Error).message.startsWith("GDELT returned non-JSON:")).toBe(true);
  });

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
    const handler: Handler = (req) => {
      const host = new URL(req.url).hostname;
      if (host === "api.gdeltproject.org") return new Response(GDELT_ONE, { status: 200 });
      if (host === "api.openalex.org") return new Response(OPENALEX_ONE, { status: 200 });
      return new Response("not found", { status: 404 });
    };
    const { fetcher, fetch } = makeFetcher(handler);
    const stats = await discoverQueries(db, fetcher, now);
    expect(stats).toEqual({ sources_polled: 0, queries_run: 1, new_documents: 2, errors: [] });
    const docs = db.select().from(documents).orderBy(asc(documents.id)).all();
    expect(docs).toHaveLength(2);
    expect(docs.every((doc) => doc.query_id === query.id)).toBe(true);
    expect(docs.every((doc) => doc.status === "new")).toBe(true);
    expect(docs.every((doc) => doc.discovered_at.getTime() === now.getTime())).toBe(true);
    const gdeltDoc = docs.find((doc) => doc.url === "https://news.example/a");
    expect(gdeltDoc).toBeDefined();
    expect(gdeltDoc?.title).toBe("Family benefit pilot");
    expect(gdeltDoc?.text).toBeNull();
    expect(gdeltDoc?.language).toBe("en");
    const openalexDoc = docs.find((doc) => doc.url === "https://example.org/paper");
    expect(openalexDoc).toBeDefined();
    expect(openalexDoc?.title).toBe("Paper title");
    expect(openalexDoc?.text).toBe("Paper title\n\nHello world");
    expect(openalexDoc?.published_at).toEqual(new Date(Date.UTC(2026, 10, 11)));
    expect(openalexDoc?.language).toBe("en");
    const updated = db.select().from(queries).where(eq(queries.id, query.id)).get();
    expect(updated?.last_run_at).toEqual(now);
    const gdeltRequests = () =>
      fetch.requests.filter((req) => new URL(req.url).hostname === "api.gdeltproject.org");
    const openalexRequests = () =>
      fetch.requests.filter((req) => new URL(req.url).hostname === "api.openalex.org");
    expect(new URL(gdeltRequests()[0].url).searchParams.get("timespan")).toBe("30d");
    expect(new URL(openalexRequests()[0].url).searchParams.get("filter")).toBe(
      "from_publication_date:2026-09-25",
    );

    const later = new Date(now.getTime() + 21 * 3_600_000);
    const second = await discoverQueries(db, fetcher, later);
    expect(second.queries_run).toBe(1);
    expect(second.new_documents).toBe(0);
    expect(second.errors).toEqual([]);
    expect(gdeltRequests()).toHaveLength(2);
    expect(new URL(gdeltRequests()[1].url).searchParams.get("timespan")).toBe("7d");
    const updatedAgain = db.select().from(queries).where(eq(queries.id, query.id)).get();
    expect(updatedAgain?.last_run_at).toEqual(later);
  });

  it("stops asking an engine that keeps refusing", async () => {
    const db = testDb();
    for (let i = 0; i < 7; i++) addQuery(db, { text: `query ${i}` });
    const handler: Handler = (req) => {
      const host = new URL(req.url).hostname;
      if (host === "api.gdeltproject.org") return new Response("Too many requests", { status: 429 });
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    };
    const { fetcher, fetch } = makeFetcher(handler);
    const stats = await discoverQueries(db, fetcher, new Date("2026-12-24T00:00:00Z"));
    const hosts = fetch.requests.map((req) => new URL(req.url).hostname);
    expect(hosts.filter((host) => host === "api.gdeltproject.org")).toHaveLength(ENGINE_FAILURE_LIMIT * 3);
    expect(hosts.filter((host) => host === "api.openalex.org")).toHaveLength(7);
    expect(stats.queries_run).toBe(7);
    expect(stats.errors).toHaveLength(ENGINE_FAILURE_LIMIT + 1);
    expect(stats.errors.at(-1)).toBe("gdelt: skipped for the rest of this run after 4 failures in a row");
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
    const now = new Date("2026-12-24T00:00:00Z");
    const query = addQuery(db, { text: "social work ai" });
    const handler: Handler = (req) => {
      const host = new URL(req.url).hostname;
      if (host === "api.gdeltproject.org") return new Response("Too many requests", { status: 429 });
      return new Response(OPENALEX_ONE, { status: 200 });
    };
    const stats = await discoverQueries(db, makeFetcher(handler).fetcher, now);
    expect(stats.errors).toEqual(["Query 'social work ai' (gdelt): GDELT rate limited"]);
    expect(stats.queries_run).toBe(1);
    expect(stats.new_documents).toBe(1);
    const docs = db.select().from(documents).all();
    expect(docs).toHaveLength(1);
    expect(docs[0].query_id).toBe(query.id);
    expect(docs[0].url).toBe("https://example.org/paper");
    expect(docs[0].text).toBe("Paper title\n\nHello world");
    const updated = db.select().from(queries).where(eq(queries.id, query.id)).get();
    expect(updated?.last_run_at).toEqual(now);
  });
});
