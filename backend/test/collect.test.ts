import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { collect } from "../src/collect.ts";
import type { Db } from "../src/db/index.ts";
import { feeds, publications, publishers } from "../src/db/schema.ts";
import { Fetcher } from "../src/fetch/http.ts";
import { textKey } from "../src/util.ts";
import { fakeFetch, testDb, type Handler } from "./helpers.ts";

const NOW = new Date("2026-12-24T06:00:00.000Z");
const LONG_DESCRIPTION =
  "Researchers at the institute said the quantum link held for thirty days without error, bringing practical " +
  "quantum networks closer to use in cities.";

function makeFetcher(handler: Handler) {
  const fetch = fakeFetch((req) => {
    if (new URL(req.url).pathname === "/robots.txt") return new Response("", { status: 404 });
    return handler(req);
  });
  const fetcher = new Fetcher({ userAgent: "test", fetch, sleep: async () => {}, clock: () => 100 });
  return { fetcher, fetch };
}

function rssFeed(
  items: Array<{ title?: string; link?: string; date?: string; description?: string }>,
): string {
  const body = items
    .map(
      (item) =>
        `<item>` +
        `${item.title !== undefined ? `<title>${item.title}</title>` : ""}` +
        `${item.link !== undefined ? `<link>${item.link}</link>` : ""}` +
        `${item.date !== undefined ? `<pubDate>${item.date}</pubDate>` : ""}` +
        `${item.description !== undefined ? `<description>${item.description}</description>` : ""}` +
        `</item>`,
    )
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>` +
    `<title>Example</title><link>https://example.org</link><description>Example</description>${body}` +
    `</channel></rss>`
  );
}

function rssResponse(xml: string, headers: Record<string, string> = {}): Response {
  return new Response(xml, { status: 200, headers: { "Content-Type": "application/rss+xml", ...headers } });
}

function addPublisher(db: Db, overrides: Partial<typeof publishers.$inferInsert> = {}) {
  return db
    .insert(publishers)
    .values({
      name: "Test Institute",
      homepage: "https://example.org",
      type: "research_institute",
      country: "SG",
      language: "en",
      ...overrides,
    })
    .returning()
    .get();
}

function addFeed(db: Db, publisherId: number, overrides: Partial<typeof feeds.$inferInsert> = {}) {
  return db
    .insert(feeds)
    .values({
      publisher_id: publisherId,
      url: "https://feeds.example/feed.xml",
      kind: "feed",
      ...overrides,
    })
    .returning()
    .get();
}

function getFeed(db: Db, id: number) {
  return db.select().from(feeds).where(eq(feeds.id, id)).get()!;
}

describe("collect", () => {
  it("saves new items from a feed once", async () => {
    const db = testDb();
    const publisher = addPublisher(db, { name: "Quantum Institute", type: "research_institute" });
    const feed = addFeed(db, publisher.id);
    const xml = rssFeed([
      {
        title: "Quantum link holds for 30 days",
        link: "https://news.example/a?utm_source=x",
        date: "Tue, 23 Dec 2026 10:00:00 GMT",
        description: LONG_DESCRIPTION,
      },
      {
        title: "Stable qubits at room temperature",
        link: "https://news.example/b",
        date: "Wed, 24 Dec 2026 05:00:00 GMT",
        description: LONG_DESCRIPTION,
      },
    ]);
    const { fetcher } = makeFetcher(() => rssResponse(xml, { ETag: '"v1"' }));

    const stats = await collect(db, fetcher, NOW);

    expect(stats).toEqual({ feeds_read: 1, feeds_failed: 0, new_publications: 2, errors: [] });
    const rows = db.select().from(publications).orderBy(asc(publications.id)).all();
    expect(rows.map((row) => row.url)).toEqual(["https://news.example/a", "https://news.example/b"]);
    expect(rows.map((row) => row.title_key)).toEqual([
      textKey("Quantum link holds for 30 days"),
      textKey("Stable qubits at room temperature"),
    ]);
    for (const row of rows) {
      expect(row.publisher_name).toBe("Quantum Institute");
      expect(row.publisher_type).toBe("research_institute");
      expect(row.country).toBe("SG");
      expect(row.language).toBe("en");
      expect(row.date_kind).toBe("published");
      expect(row.needs_page).toBe(false);
      expect(row.discovered_at).toEqual(NOW);
    }
    const updated = getFeed(db, feed.id);
    expect(updated.etag).toBe('"v1"');
    expect(updated.last_polled_at).toEqual(NOW);
    expect(updated.last_new_at).toEqual(NOW);
    expect(updated.last_error).toBeNull();

    const later = new Date(NOW.getTime() + 24 * 3_600_000);
    const second = await collect(db, fetcher, later);
    expect(second).toEqual({ feeds_read: 1, feeds_failed: 0, new_publications: 0, errors: [] });
    expect(db.select().from(publications).all()).toHaveLength(2);
    expect(getFeed(db, feed.id).last_new_at).toEqual(NOW);
  });

  it("skips items that are old or repeat a title", async () => {
    const db = testDb();
    const existingTitle = "An existing publication about quantum networks";
    db.insert(publications)
      .values({
        url: "https://news.example/existing",
        publisher_name: "Existing Publisher",
        publisher_type: "journal",
        title: existingTitle,
        title_key: textKey(existingTitle),
        date_kind: "published",
        published_at: new Date("2026-12-01T00:00:00.000Z"),
      })
      .run();
    const publisher = addPublisher(db);
    addFeed(db, publisher.id);
    const oldDate = new Date(NOW.getTime() - 8 * 86_400_000).toUTCString();
    const xml = rssFeed([
      {
        title: "An old story that should not be saved at all",
        link: "https://news.example/old",
        date: oldDate,
      },
      {
        title: existingTitle,
        link: "https://news.example/existing-copy",
        date: "Tue, 23 Dec 2026 10:00:00 GMT",
      },
      {
        title: "Repeated headline about a quantum breakthrough",
        link: "https://news.example/repeat-1",
        date: "Tue, 23 Dec 2026 10:00:00 GMT",
      },
      {
        title: "Repeated headline about a quantum breakthrough!",
        link: "https://news.example/repeat-2",
        date: "Tue, 23 Dec 2026 10:00:00 GMT",
      },
    ]);
    const { fetcher } = makeFetcher(() => rssResponse(xml));

    const stats = await collect(db, fetcher, NOW);

    expect(stats.new_publications).toBe(1);
    const urls = db
      .select({ url: publications.url })
      .from(publications)
      .orderBy(asc(publications.id))
      .all()
      .map((row) => row.url);
    expect(urls).toEqual(["https://news.example/existing", "https://news.example/repeat-1"]);
  });

  it("reads a news page", async () => {
    const db = testDb();
    const publisher = addPublisher(db, { name: "Quantum News", type: "media", country: "GB" });
    const feed = addFeed(db, publisher.id, {
      url: "https://q.example/news",
      kind: "page",
      links: "/news/\\d+",
    });
    const pageHtml = `<html><body>
      <div><a href="/news/1"><h3>Quantum link holds for 30 days</h3></a><span>18 December 2026</span></div>
      <div><a href="/news/2">Second quantum story without any date</a></div>
    </body></html>`;
    const { fetcher } = makeFetcher(
      () => new Response(pageHtml, { status: 200, headers: { "Content-Type": "text/html" } }),
    );

    const stats = await collect(db, fetcher, NOW);

    expect(stats).toEqual({ feeds_read: 1, feeds_failed: 0, new_publications: 2, errors: [] });
    const rows = db.select().from(publications).orderBy(asc(publications.id)).all();
    expect(rows.map((row) => row.url)).toEqual(["https://q.example/news/1", "https://q.example/news/2"]);
    for (const row of rows) {
      expect(row.needs_page).toBe(true);
      expect(row.summary).toBe("");
      expect(row.publisher_name).toBe("Quantum News");
    }
    expect(rows[0].published_at).toEqual(new Date("2026-12-18T00:00:00.000Z"));
    expect(rows[0].date_kind).toBe("published");
    expect(rows[1].published_at).toBeNull();
    expect(rows[1].date_kind).toBe("unknown");
    expect(getFeed(db, feed.id).last_new_at).toEqual(NOW);
  });

  it("saves a paper under its journal and country", async () => {
    const db = testDb();
    const publisher = addPublisher(db, { name: "Science Publisher", type: "journal", country: "US" });
    const feed = addFeed(db, publisher.id, {
      url: "https://pubmed.ncbi.nlm.nih.gov/",
      kind: "pubmed",
      name: "PNAS",
      country: "KR",
    });
    const articleXml =
      `<PubmedArticleSet><PubmedArticle><MedlineCitation><Article>` +
      `<ArticleTitle>Quantum devices work.</ArticleTitle>` +
      `<Abstract><AbstractText>First part.</AbstractText><AbstractText>Second part.</AbstractText></Abstract>` +
      `<Affiliation>RIKEN, Wako, Japan.</Affiliation>` +
      `<Journal><Title>Science (New York, N.Y.)</Title><JournalIssue><PubDate><Year>2026</Year><Month>Dec</Month></PubDate></JournalIssue></Journal>` +
      `<ArticleDate><Year>2026</Year><Month>12</Month><Day>19</Day></ArticleDate>` +
      `</Article></MedlineCitation>` +
      `<PubmedData><ArticleIdList><ArticleId IdType="doi">10.1/abc</ArticleId></ArticleIdList></PubmedData>` +
      `</PubmedArticle></PubmedArticleSet>`;
    const { fetcher, fetch } = makeFetcher((req) => {
      if (req.url.includes("esearch.fcgi")) {
        return new Response(JSON.stringify({ esearchresult: { idlist: ["1"] } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (req.url.includes("efetch.fcgi")) {
        return new Response(articleXml, { status: 200, headers: { "Content-Type": "application/xml" } });
      }
      return new Response("", { status: 404 });
    });

    const stats = await collect(db, fetcher, NOW);

    expect(stats).toEqual({ feeds_read: 1, feeds_failed: 0, new_publications: 1, errors: [] });
    const row = db.select().from(publications).get()!;
    expect(row.url).toBe("https://doi.org/10.1/abc");
    expect(row.publisher_name).toBe("Science");
    expect(row.country).toBe("JP");
    expect(row.publisher_type).toBe("journal");
    expect(row.language).toBe("en");
    expect(row.title).toBe("Quantum devices work");
    expect(row.summary).toBe("First part. Second part.");
    expect(row.published_at).toEqual(new Date("2026-12-19T00:00:00.000Z"));
    expect(row.date_kind).toBe("published");
    expect(row.needs_page).toBe(true);
    const updated = getFeed(db, feed.id);
    expect(updated.last_new_at).toEqual(NOW);
    const search = fetch.requests.find((req) => req.url.includes("esearch.fcgi"));
    expect(new URL(search!.url).searchParams.get("mindate")).toBe("2026/12/17");
  });

  it("dates an undated item only after the first reading", async () => {
    const db = testDb();
    const publisher = addPublisher(db);
    addFeed(db, publisher.id);
    let items = [
      { title: "Undated discovery one", link: "https://news.example/one" },
    ];
    const { fetcher } = makeFetcher(() => rssResponse(rssFeed(items)));

    await collect(db, fetcher, NOW);

    const first = db
      .select()
      .from(publications)
      .where(eq(publications.url, "https://news.example/one"))
      .get()!;
    expect(first.date_kind).toBe("unknown");
    expect(first.published_at).toBeNull();
    expect(first.needs_page).toBe(true);
    expect(first.status).toBe("new");

    const later = new Date(NOW.getTime() + 24 * 3_600_000);
    items = [
      ...items,
      { title: "Undated discovery two", link: "https://news.example/two" },
    ];
    const stats = await collect(db, fetcher, later);

    expect(stats.new_publications).toBe(1);
    const second = db
      .select()
      .from(publications)
      .where(eq(publications.url, "https://news.example/two"))
      .get()!;
    expect(second.date_kind).toBe("found");
    expect(second.published_at).toEqual(later);
    expect(second.needs_page).toBe(true);
    expect(db.select().from(publications).all()).toHaveLength(2);
  });

  it("records a failed feed and reads the rest", async () => {
    const db = testDb();
    const brokenPublisher = addPublisher(db, { name: "Broken Publisher", homepage: "https://broken.example" });
    const brokenFeed = addFeed(db, brokenPublisher.id, { url: "https://broken.example/feed.xml" });
    const workingPublisher = addPublisher(db, { name: "Working Publisher", homepage: "https://working.example" });
    const workingFeed = addFeed(db, workingPublisher.id, { url: "https://working.example/feed.xml" });
    let brokenWorks = false;
    const { fetcher } = makeFetcher((req) => {
      if (new URL(req.url).hostname === "broken.example") {
        if (!brokenWorks) return new Response("forbidden", { status: 403 });
        return rssResponse(rssFeed([]));
      }
      return rssResponse(
        rssFeed([
          {
            title: "Working story about quantum links",
            link: "https://working.example/story",
            date: "Tue, 23 Dec 2026 10:00:00 GMT",
            description: LONG_DESCRIPTION,
          },
        ]),
      );
    });

    const stats = await collect(db, fetcher, NOW);

    expect(stats).toEqual({
      feeds_read: 1,
      feeds_failed: 1,
      new_publications: 1,
      errors: [`Broken Publisher: HTTP 403 for https://broken.example/feed.xml`],
    });
    const firstFeed = getFeed(db, brokenFeed.id);
    expect(firstFeed.last_error).toBe("HTTP 403 for https://broken.example/feed.xml");
    expect(firstFeed.last_polled_at).toEqual(NOW);
    expect(getFeed(db, workingFeed.id).last_error).toBeNull();
    const rows = db.select().from(publications).all();
    expect(rows.map((row) => row.url)).toEqual(["https://working.example/story"]);

    brokenWorks = true;
    const later = new Date(NOW.getTime() + 24 * 3_600_000);
    const second = await collect(db, fetcher, later);
    expect(second.feeds_failed).toBe(0);
    expect(second.errors).toEqual([]);
    expect(getFeed(db, brokenFeed.id).last_error).toBeNull();
    expect(getFeed(db, brokenFeed.id).last_polled_at).toEqual(later);
  });

  it("does not read a feed again within 20 hours", async () => {
    const db = testDb();
    const publisher = addPublisher(db);
    addFeed(db, publisher.id);
    const xml = rssFeed([
      {
        title: "A recent item that will be saved",
        link: "https://news.example/recent",
        date: "Tue, 23 Dec 2026 10:00:00 GMT",
        description: LONG_DESCRIPTION,
      },
    ]);
    const { fetcher, fetch } = makeFetcher(() => rssResponse(xml));

    const first = await collect(db, fetcher, NOW);
    expect(first.feeds_read).toBe(1);
    const requestsAfterFirst = fetch.requests.length;
    expect(requestsAfterFirst).toBeGreaterThan(0);

    const later = new Date(NOW.getTime() + 3_600_000);
    const second = await collect(db, fetcher, later);

    expect(second).toEqual({ feeds_read: 0, feeds_failed: 0, new_publications: 0, errors: [] });
    expect(fetch.requests).toHaveLength(requestsAfterFirst);
    expect(db.select().from(publications).all()).toHaveLength(1);
  });

  it("sends the saved etag and accepts 304", async () => {
    const db = testDb();
    const publisher = addPublisher(db);
    const feed = addFeed(db, publisher.id, {
      url: "https://cached.example/feed.xml",
      etag: '"v1"',
      last_modified: "Wed, 23 Dec 2026 00:00:00 GMT",
    });
    const { fetcher, fetch } = makeFetcher(() => new Response(null, { status: 304 }));

    const stats = await collect(db, fetcher, NOW);

    expect(stats).toEqual({ feeds_read: 1, feeds_failed: 0, new_publications: 0, errors: [] });
    expect(db.select().from(publications).all()).toHaveLength(0);
    const request = fetch.requests.find((req) => req.url === feed.url);
    expect(request?.headers.get("if-none-match")).toBe('"v1"');
    expect(request?.headers.get("if-modified-since")).toBe("Wed, 23 Dec 2026 00:00:00 GMT");
    const updated = getFeed(db, feed.id);
    expect(updated.last_polled_at).toEqual(NOW);
    expect(updated.last_error).toBeNull();
    expect(updated.etag).toBe('"v1"');
  });
});
