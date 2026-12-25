import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import { documents, sources } from "../src/db/schema.ts";
import { discoverFeeds } from "../src/discover/feeds.ts";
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

function rssFeed(items: Array<{ title?: string; link?: string; date?: string }>): string {
  const body = items
    .map(
      (item) =>
        `<item>${item.title !== undefined ? `<title>${item.title}</title>` : ""}` +
        `${item.link !== undefined ? `<link>${item.link}</link>` : ""}` +
        `${item.date !== undefined ? `<pubDate>${item.date}</pubDate>` : ""}</item>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Example</title><link>https://example.org</link><description>Example feed</description>${body}</channel></rss>`;
}

function feedHandler(xml: string, headers: Record<string, string> = {}): Handler {
  return (req) => {
    if (req.url.endsWith("/robots.txt")) return new Response("", { status: 404 });
    return new Response(xml, { status: 200, headers: { "Content-Type": "application/rss+xml", ...headers } });
  };
}

function addSource(db: Db, overrides: Partial<typeof sources.$inferInsert> = {}) {
  return db
    .insert(sources)
    .values({
      name: "Example feed",
      url: "https://example.org/feed.xml",
      kind: "rss",
      country: "SG",
      language: "en",
      tier: 1,
      pillars: ["A"],
      ...overrides,
    })
    .returning()
    .get();
}

const FEED = rssFeed([
  { title: "Pilot one", link: "https://example.org/news/a?utm_source=x", date: "Thu, 24 Dec 2026 05:30:00 GMT" },
  { title: "Pilot two", link: "https://example.org/news/b/", date: "Thu, 24 Dec 2026 05:30:00 GMT" },
  { title: "Pilot three", link: "https://example.org/news/c", date: "Thu, 24 Dec 2026 05:30:00 GMT" },
]);

describe("feed discovery", () => {
  it("takes the newest items of a technology feed and leaves out old ones", async () => {
    const xml = rssFeed([
      { title: "Old", link: "https://example.org/old", date: "Sat, 03 Dec 2016 05:30:00 GMT" },
      { title: "Older", link: "https://example.org/nov", date: "Sun, 01 Nov 2026 05:30:00 GMT" },
      { title: "Newer", link: "https://example.org/dec", date: "Tue, 01 Dec 2026 05:30:00 GMT" },
      { title: "Undated", link: "https://example.org/undated" },
    ]);
    const urls = async (lane: "initiative" | "technology", limit: number) => {
      const db = testDb();
      addSource(db, { lane });
      await discoverFeeds(db, makeFetcher(feedHandler(xml)).fetcher, new Date("2026-12-24T06:00:00Z"), limit);
      return db.select().from(documents).orderBy(asc(documents.id)).all().map((doc) => doc.url.split("/").at(-1));
    };
    expect(await urls("technology", 20)).toEqual(["dec", "nov", "undated"]);
    expect(await urls("technology", 1)).toEqual(["dec"]);
    expect(await urls("initiative", 20)).toEqual(["old", "nov", "dec", "undated"]);
  });

  it("creates documents from a feed", async () => {
    const db = testDb();
    const now = new Date("2026-12-24T06:00:00Z");
    const source = addSource(db);
    const { fetcher } = makeFetcher(
      feedHandler(FEED, { ETag: '"v1"', "Last-Modified": "Thu, 24 Dec 2026 05:00:00 GMT" }),
    );
    const stats = await discoverFeeds(db, fetcher, now, 20);
    expect(stats).toEqual({ sources_polled: 1, queries_run: 0, new_documents: 3, errors: [] });
    const docs = db.select().from(documents).orderBy(asc(documents.id)).all();
    expect(docs.map((doc) => doc.url)).toEqual([
      "https://example.org/news/a",
      "https://example.org/news/b",
      "https://example.org/news/c",
    ]);
    expect(docs.map((doc) => doc.title)).toEqual(["Pilot one", "Pilot two", "Pilot three"]);
    for (const doc of docs) {
      expect(doc.published_at).toEqual(new Date("2026-12-24T05:30:00Z"));
      expect(doc.language).toBe("en");
      expect(doc.source_id).toBe(source.id);
      expect(doc.status).toBe("new");
    }
    const updated = db.select().from(sources).where(eq(sources.id, source.id)).get();
    expect(updated?.etag).toBe('"v1"');
    expect(updated?.last_modified).toBe("Thu, 24 Dec 2026 05:00:00 GMT");
    expect(updated?.last_polled_at).toEqual(now);
  });

  it("skips known URLs", async () => {
    const db = testDb();
    const now = new Date("2026-12-24T06:00:00Z");
    addSource(db);
    const { fetcher } = makeFetcher(feedHandler(FEED));
    const first = await discoverFeeds(db, fetcher, now, 20);
    expect(first.new_documents).toBe(3);
    const later = new Date(now.getTime() + 21 * 3_600_000);
    const second = await discoverFeeds(db, fetcher, later, 20);
    expect(second.sources_polled).toBe(1);
    expect(second.new_documents).toBe(0);
    expect(second.errors).toEqual([]);
    expect(db.select().from(documents).all()).toHaveLength(3);
  });

  it("respects the poll interval", async () => {
    const db = testDb();
    const now = new Date("2026-12-24T06:00:00Z");
    addSource(db, { last_polled_at: new Date(now.getTime() - 2 * 3_600_000) });
    const { fetcher, fetch } = makeFetcher(feedHandler(FEED));
    const stats = await discoverFeeds(db, fetcher, now, 20);
    expect(stats.sources_polled).toBe(0);
    expect(stats.new_documents).toBe(0);
    expect(fetch.requests).toHaveLength(0);
  });

  it("handles not modified", async () => {
    const db = testDb();
    const now = new Date("2026-12-24T06:00:00Z");
    const source = addSource(db, { etag: '"v1"', last_modified: "Wed, 23 Dec 2026 00:00:00 GMT" });
    const { fetcher, fetch } = makeFetcher((req) => {
      if (req.url.endsWith("/robots.txt")) return new Response("", { status: 404 });
      return new Response(null, { status: 304 });
    });
    const stats = await discoverFeeds(db, fetcher, now, 20);
    expect(stats.sources_polled).toBe(1);
    expect(stats.new_documents).toBe(0);
    expect(stats.errors).toEqual([]);
    expect(db.select().from(documents).all()).toHaveLength(0);
    const updated = db.select().from(sources).where(eq(sources.id, source.id)).get();
    expect(updated?.last_polled_at).toEqual(now);
    expect(updated?.etag).toBe('"v1"');
    const feedReq = fetch.requests.find((req) => req.url === source.url);
    expect(feedReq?.headers.get("if-none-match")).toBe('"v1"');
    expect(feedReq?.headers.get("if-modified-since")).toBe("Wed, 23 Dec 2026 00:00:00 GMT");
  });

  it("records feed errors", async () => {
    const db = testDb();
    const now = new Date("2026-12-24T06:00:00Z");
    const source = addSource(db);
    const { fetcher } = makeFetcher((req) => {
      if (req.url.endsWith("/robots.txt")) return new Response("", { status: 404 });
      return new Response("boom", { status: 500 });
    });
    const stats = await discoverFeeds(db, fetcher, now, 20);
    expect(stats.sources_polled).toBe(1);
    expect(stats.new_documents).toBe(0);
    expect(stats.errors).toEqual([`Source Example feed: HTTP 500 for ${source.url}`]);
    const updated = db.select().from(sources).where(eq(sources.id, source.id)).get();
    expect(updated?.last_polled_at).toEqual(now);
  });

  it("caps items and skips disabled sources", async () => {
    const db = testDb();
    const now = new Date("2026-12-24T06:00:00Z");
    addSource(db);
    addSource(db, { name: "Disabled feed", url: "https://disabled.example/feed.xml", enabled: false });
    const xml = rssFeed(
      Array.from({ length: 30 }, (_, i) => ({
        title: `Item ${i}`,
        link: `https://example.org/item/${i}`,
        date: "Thu, 24 Dec 2026 05:30:00 GMT",
      })),
    );
    const { fetcher, fetch } = makeFetcher(feedHandler(xml));
    const stats = await discoverFeeds(db, fetcher, now, 20);
    expect(stats.sources_polled).toBe(1);
    expect(stats.new_documents).toBe(20);
    expect(db.select().from(documents).all()).toHaveLength(20);
    expect(fetch.requests.some((req) => req.url.includes("disabled.example"))).toBe(false);
  });
});
