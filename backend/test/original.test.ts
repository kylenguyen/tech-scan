import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import { listEntries, publications, publishers } from "../src/db/schema.ts";
import type { PageContent } from "../src/fetch/pages.ts";
import { Fetcher } from "../src/fetch/http.ts";
import { FakeLLM } from "../src/llm.ts";
import { findOriginal } from "../src/original.ts";
import { scoreOf } from "../src/sort.ts";
import { textKey } from "../src/util.ts";
import { fakeFetch, testDb, type Handler } from "./helpers.ts";

const BODY =
  "The institute said on Monday that the quantum link held for thirty days without error, a result that " +
  "researchers said brings practical quantum networks closer to use in cities.";

const NOW = new Date(Date.UTC(2026, 11, 20, 0, 0, 0));

function makeFetcher(handler: Handler) {
  const fetch = fakeFetch((req) => {
    if (new URL(req.url).pathname === "/robots.txt") return new Response("", { status: 404 });
    return handler(req);
  });
  const fetcher = new Fetcher({ userAgent: "test", fetch, sleep: async () => {}, clock: () => 100 });
  return { fetcher, fetch };
}

function articleHtml(title: string, date?: string): string {
  const meta = date ? `<meta property="article:published_time" content="${date}">` : "";
  return (
    `<html><head><title>${title}</title>${meta}</head><body>` +
    `<article><h1>${title}</h1><p>${BODY}</p><p>${BODY}</p><p>${BODY}</p></article>` +
    `</body></html>`
  );
}

function htmlResponse(html: string): Response {
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html" } });
}

function addStory(db: Db, overrides: Partial<typeof publications.$inferInsert> = {}) {
  const title = overrides.title ?? "Institute reports a quantum sensing breakthrough";
  return db
    .insert(publications)
    .values({
      url: "https://news.example/story",
      publisher_name: "Daily News",
      publisher_type: "media",
      title,
      title_key: textKey(title),
      summary: "A news story about a report.",
      published_at: new Date(Date.UTC(2026, 11, 10)),
      date_kind: "published",
      status: "sorted",
      field: "quantum",
      stage: "prototype",
      advance: 4,
      movement: 3,
      reach: 2,
      finding: "A longer quantum link was tested in a city.",
      ...overrides,
    })
    .returning()
    .get();
}

function newsPage(url: string, links: PageContent["links"]): PageContent {
  return {
    url,
    title: "Institute reports a quantum sensing breakthrough",
    text: "The story says the institute published a report on quantum sensing.",
    published_at: new Date(Date.UTC(2026, 11, 10)),
    links,
  };
}

describe("findOriginal", () => {
  it("follows a link to an official publication", async () => {
    const db = testDb();
    const story = addStory(db);
    const page = newsPage(story.url, [{ text: "the report", url: "https://agency.example/report" }]);
    const llm = new FakeLLM([
      { link: 1, publisher: "National Agency", publisher_type: "government" },
    ]);
    const { fetcher } = makeFetcher((req) => {
      if (new URL(req.url).hostname === "agency.example") {
        return htmlResponse(articleHtml("Quantum sensing report for cities", "2026-12-05"));
      }
      return new Response("missing", { status: 404 });
    });

    const result = await findOriginal(db, fetcher, llm, story, page, NOW);

    expect(result.kind).toBe("found");
    if (result.kind !== "found") return;
    const pub = result.publication;
    expect(pub.url).toBe("https://agency.example/report");
    expect(pub.via_id).toBe(story.id);
    expect(pub.publisher_id).toBeNull();
    expect(pub.publisher_name).toBe("National Agency");
    expect(pub.publisher_type).toBe("government");
    expect(pub.country).toBeNull();
    expect(pub.language).toBeNull();
    expect(pub.score).toBe(scoreOf({ advance: 4, movement: 3, reach: 2 }, "government"));
    expect(pub.title).toBe("Quantum sensing report for cities");
    expect(pub.title_key).toBe(textKey("Quantum sensing report for cities"));
    expect(pub.page_text).toContain("quantum link held for thirty days");
    expect(pub.published_at).toEqual(new Date(Date.UTC(2026, 11, 5)));
    expect(pub.date_kind).toBe("published");
    expect(pub.discovered_at).toEqual(NOW);
    expect(pub.status).toBe("sorted");
    expect(pub.needs_page).toBe(false);
    expect(pub.field).toBe(story.field);
    expect(pub.technology_id).toBe(story.technology_id);
    expect(pub.new_technology).toBe(story.new_technology);
    expect(pub.stage).toBe(story.stage);
    expect(pub.advance).toBe(story.advance);
    expect(pub.movement).toBe(story.movement);
    expect(pub.reach).toBe(story.reach);
    expect(pub.finding).toBe(story.finding);
    expect(pub.check_passed).toBeNull();
    expect(pub.check_reason).toBeNull();
    expect(pub.checked_at).toBeNull();
    expect(pub.read_from).toBeNull();
    expect(pub.whats_new).toBeNull();
    expect(pub.application).toBeNull();
    expect(pub.main_limit).toBeNull();
    expect(pub.title_english).toBeNull();
    expect(result.content.url).toBe("https://agency.example/report");
    expect(JSON.parse(llm.calls[0][1])).toEqual({
      title: story.title,
      story: page.text.slice(0, 6000),
      links: [{ n: 1, text: "the report", url: "https://agency.example/report" }],
    });
  });

  it("uses the register for a known publisher", async () => {
    const db = testDb();
    db.insert(publishers)
      .values({
        name: "Old Bureau",
        homepage: "https://bureau.example",
        type: "government",
        country: "US",
        language: "en",
        enabled: false,
      })
      .run();
    const publisher = db
      .insert(publishers)
      .values({
        name: "Bureau of Measurement",
        homepage: "https://www.bureau.example",
        type: "research_institute",
        country: "SG",
        language: "en",
      })
      .returning()
      .get();
    const story = addStory(db);
    const page = newsPage(story.url, [{ text: "the report", url: "https://bureau.example/report" }]);
    const llm = new FakeLLM([
      { link: 1, publisher: "Wrong Name", publisher_type: "university" },
    ]);
    const { fetcher } = makeFetcher(() =>
      htmlResponse(articleHtml("Bureau measurement report on quantum", "2026-12-05")),
    );

    const result = await findOriginal(db, fetcher, llm, story, page, NOW);

    expect(result.kind).toBe("found");
    if (result.kind !== "found") return;
    const pub = result.publication;
    expect(pub.publisher_id).toBe(publisher.id);
    expect(pub.publisher_name).toBe("Bureau of Measurement");
    expect(pub.publisher_type).toBe("research_institute");
    expect(pub.country).toBe("SG");
    expect(pub.language).toBe("en");
    expect(pub.score).toBe(scoreOf({ advance: 4, movement: 3, reach: 2 }, "research_institute"));
  });

  it("never follows excluded sites", async () => {
    const db = testDb();
    const story = addStory(db);
    const page = newsPage(story.url, [{ text: "the paper", url: "https://export.arxiv.org/abs/1" }]);
    const llm = new FakeLLM([]);
    const { fetcher, fetch } = makeFetcher(() => new Response("missing", { status: 404 }));

    const result = await findOriginal(db, fetcher, llm, story, page, NOW);

    expect(result).toEqual({ kind: "none" });
    expect(llm.calls).toHaveLength(0);
    expect(fetch.requests).toHaveLength(0);
  });

  it("ignores publishers of other types", async () => {
    const db = testDb();
    const story = addStory(db);
    const page = newsPage(story.url, [{ text: "the report", url: "https://agency.example/report" }]);
    const llm = new FakeLLM([
      { link: 1, publisher: "National Agency", publisher_type: "other" },
    ]);
    const { fetcher, fetch } = makeFetcher(() =>
      htmlResponse(articleHtml("Quantum sensing report for cities", "2026-12-05")),
    );

    const result = await findOriginal(db, fetcher, llm, story, page, NOW);

    expect(result).toEqual({ kind: "none" });
    expect(llm.calls).toHaveLength(1);
    expect(fetch.requests).toHaveLength(0);
  });

  it("keeps the story when the original cannot be opened", async () => {
    const db = testDb();
    const story = addStory(db);
    const page = newsPage(story.url, [{ text: "the report", url: "https://agency.example/report" }]);
    const llm = new FakeLLM([
      { link: 1, publisher: "National Agency", publisher_type: "government" },
    ]);
    const { fetcher } = makeFetcher(() => new Response("missing", { status: 404 }));

    const result = await findOriginal(db, fetcher, llm, story, page, NOW);

    expect(result).toEqual({ kind: "none" });
    expect(db.select().from(publications).all()).toHaveLength(1);
  });

  it("reports an original that is already listed", async () => {
    const db = testDb();
    const story = addStory(db);
    const existing = db
      .insert(publications)
      .values({
        url: "https://agency.example/report",
        publisher_name: "National Agency",
        publisher_type: "government",
        title: "An existing record of the quantum report",
        title_key: textKey("An existing record of the quantum report"),
        date_kind: "published",
        status: "sorted",
        check_passed: true,
      })
      .returning()
      .get();
    db.insert(listEntries)
      .values({ week_start: "2026-12-14", position: 1, publication_id: existing.id })
      .run();
    const page = newsPage(story.url, [
      { text: "the report", url: "https://agency.example/report/?utm_source=news#top" },
    ]);
    const llm = new FakeLLM([
      { link: 1, publisher: "National Agency", publisher_type: "government" },
    ]);
    const { fetcher } = makeFetcher(() =>
      htmlResponse(articleHtml("Quantum sensing report for cities", "2026-12-05")),
    );

    const result = await findOriginal(db, fetcher, llm, story, page, NOW);

    expect(result).toEqual({ kind: "listed" });
    const rows = db.select().from(publications).where(eq(publications.id, existing.id)).all();
    expect(rows).toHaveLength(1);
    expect(rows[0].check_passed).toBe(true);
    expect(db.select().from(publications).all()).toHaveLength(2);
  });

  it("asks only about news stories", async () => {
    const db = testDb();
    const story = addStory(db, {
      publisher_type: "university",
      url: "https://news.example/university-story",
    });
    const page = newsPage(story.url, [{ text: "the report", url: "https://agency.example/report" }]);
    const llm = new FakeLLM([]);
    const { fetcher, fetch } = makeFetcher(() =>
      htmlResponse(articleHtml("Quantum sensing report for cities", "2026-12-05")),
    );

    const result = await findOriginal(db, fetcher, llm, story, page, NOW);

    expect(result).toEqual({ kind: "none" });
    expect(llm.calls).toHaveLength(0);
    expect(fetch.requests).toHaveLength(0);
  });
});
