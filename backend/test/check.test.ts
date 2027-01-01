import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { checkPublication } from "../src/check.ts";
import type { Db } from "../src/db/index.ts";
import { publications, technologies } from "../src/db/schema.ts";
import { Fetcher } from "../src/fetch/http.ts";
import { FakeLLM } from "../src/llm.ts";
import { technologyKey, textKey } from "../src/util.ts";
import { fakeFetch, testDb, type Handler } from "./helpers.ts";

const NOW = new Date(Date.UTC(2026, 11, 20, 0, 0, 0));

const PAGE_TITLE = "Quantum sensors reach early use in city networks";
const PAGE_BODY =
  "City engineers installed quantum sensors across the water network this month and now use them to catch leaks " +
  "within minutes. The trial showed the sensors work in real conditions, but the team said calibration still takes " +
  "two days and costs remain high. Officials plan to expand the network to two more districts next year.";

const OTHER_BODY =
  "This page is a notice about an upcoming conference on municipal finance and procurement. Registration closes at " +
  "the end of the month, and the organisers said online attendance is free for public officers. A full programme " +
  "will be published next week.";

const SUMMARY =
  "Researchers installed quantum sensors across the water network this month and now use them to catch leaks within " +
  "minutes. The trial showed the sensors work in real conditions, but calibration still takes two days and costs " +
  "remain high. The team said the next version will be smaller.";

const QUOTE_NEW = "installed quantum sensors across the water network this month";
const QUOTE_STAGE = "The trial showed the sensors work in real conditions";
const QUOTE_APP = "now use them to catch leaks within minutes";
const QUOTE_LIMIT = "calibration still takes two days and costs remain high";

let nextPublication = 0;

function makeFetcher(handler: Handler) {
  const fetch = fakeFetch((req) => {
    if (new URL(req.url).pathname === "/robots.txt") return new Response("", { status: 404 });
    return handler(req);
  });
  const fetcher = new Fetcher({ userAgent: "test", fetch, sleep: async () => {}, clock: () => 100 });
  return { fetcher, fetch };
}

function htmlResponse(html: string): Response {
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html" } });
}

function articleHtml(title: string, body: string): string {
  return `<html><head><title>${title}</title></head><body><article><h1>${title}</h1><p>${body}</p></article></body></html>`;
}

function articleHtmlWithLink(title: string, body: string, linkUrl: string): string {
  return (
    `<html><head><title>${title}</title></head><body><article><h1>${title}</h1><p>${body}</p>` +
    `<p><a href="${linkUrl}">the report</a></p></article></body></html>`
  );
}

function addPublication(db: Db, overrides: Partial<typeof publications.$inferInsert> = {}) {
  nextPublication += 1;
  const title = overrides.title ?? PAGE_TITLE;
  return db
    .insert(publications)
    .values({
      url: `https://example.com/publication-${nextPublication}`,
      publisher_name: "Example Press",
      publisher_type: "journal",
      summary: "",
      published_at: new Date(Date.UTC(2026, 11, 1)),
      date_kind: "published",
      status: "sorted",
      field: "quantum",
      finding: "A new sensor network.",
      title,
      title_key: textKey(title),
      ...overrides,
    })
    .returning()
    .get();
}

function addTechnology(db: Db, overrides: Partial<typeof technologies.$inferInsert> = {}) {
  const name = overrides.name ?? "Quantum sensors";
  return db
    .insert(technologies)
    .values({
      name,
      name_key: technologyKey(name),
      field: "quantum",
      stage: "lab",
      origin: "register",
      ...overrides,
    })
    .returning()
    .get();
}

function getPublication(db: Db, id: number) {
  return db.select().from(publications).where(eq(publications.id, id)).get()!;
}

function goodReply(overrides: Record<string, unknown> = {}) {
  return {
    same_publication: true,
    emerging: true,
    reason: "",
    title_english: null,
    technology: "Quantum sensors",
    new_technology: null,
    stage: "early use",
    stage_quote: QUOTE_STAGE,
    whats_new: "City engineers are using quantum sensors to find water leaks.",
    whats_new_quote: QUOTE_NEW,
    application: "Find leaks in city water networks quickly.",
    application_quote: QUOTE_APP,
    limit: "Calibration is slow and the sensors cost a lot.",
    limit_quote: QUOTE_LIMIT,
    ...overrides,
  };
}

describe("checkPublication", () => {
  it("passes a pick whose claims are on its page", async () => {
    const db = testDb();
    const tech = addTechnology(db, { name: "Quantum sensors", field: "networks" });
    const pub = addPublication(db, { field: "quantum", new_technology: "Old name", stage: "lab" });
    const llm = new FakeLLM([
      goodReply({ title_english: "Quantum sensors in city networks" }),
    ]);
    const { fetcher } = makeFetcher(() => htmlResponse(articleHtml(PAGE_TITLE, PAGE_BODY)));

    const outcome = await checkPublication(db, fetcher, llm, pub.id, NOW);

    expect(outcome).toBe("passed");
    const row = getPublication(db, pub.id);
    expect(row.check_passed).toBe(true);
    expect(row.check_reason).toBeNull();
    expect(row.checked_at).toEqual(NOW);
    expect(row.read_from).toBe("full");
    expect(row.stage).toBe("early_use");
    expect(row.whats_new).toBe("City engineers are using quantum sensors to find water leaks.");
    expect(row.application).toBe("Find leaks in city water networks quickly.");
    expect(row.main_limit).toBe("Calibration is slow and the sensors cost a lot.");
    expect(row.title_english).toBe("Quantum sensors in city networks");
    expect(row.technology_id).toBe(tech.id);
    expect(row.new_technology).toBeNull();
    expect(row.field).toBe("networks");
    expect(db.select().from(technologies).all()).toHaveLength(1);
  });

  it("asks again for quotes it cannot find", async () => {
    const db = testDb();
    addTechnology(db);
    const pub = addPublication(db);
    const llm = new FakeLLM([
      goodReply({ whats_new_quote: "this phrase is nowhere in the article at all" }),
      goodReply({ whats_new: "The second reply says what is new." }),
    ]);
    const { fetcher } = makeFetcher(() => htmlResponse(articleHtml(PAGE_TITLE, PAGE_BODY)));

    const outcome = await checkPublication(db, fetcher, llm, pub.id, NOW);

    expect(outcome).toBe("passed");
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1][1]).toContain("\n\nThese quotes were not found in the text: whats_new. ");
    expect(getPublication(db, pub.id).whats_new).toBe("The second reply says what is new.");
  });

  it("fails when what is new has no quote", async () => {
    const db = testDb();
    const pub = addPublication(db);
    const llm = new FakeLLM([
      goodReply({ technology: null, new_technology: "Neuromorphic chip", whats_new_quote: "not on the page" }),
      goodReply({ technology: null, new_technology: "Neuromorphic chip", whats_new_quote: "still not on the page" }),
    ]);
    const { fetcher } = makeFetcher(() => htmlResponse(articleHtml(PAGE_TITLE, PAGE_BODY)));

    const outcome = await checkPublication(db, fetcher, llm, pub.id, NOW);

    expect(outcome).toBe("failed");
    const row = getPublication(db, pub.id);
    expect(row.check_passed).toBe(false);
    expect(row.check_reason).toBe("No quote supports what is new");
    expect(row.checked_at).toEqual(NOW);
    expect(db.select().from(technologies).all()).toHaveLength(0);
  });

  it("drops an application and a limit without a quote", async () => {
    const db = testDb();
    addTechnology(db);
    const pub = addPublication(db);
    const llm = new FakeLLM([
      goodReply({ application_quote: "missing application quote", limit_quote: "missing limit quote" }),
      goodReply({ application_quote: "still missing application quote", limit_quote: "still missing limit quote" }),
    ]);
    const { fetcher } = makeFetcher(() => htmlResponse(articleHtml(PAGE_TITLE, PAGE_BODY)));

    const outcome = await checkPublication(db, fetcher, llm, pub.id, NOW);

    expect(outcome).toBe("passed");
    expect(llm.calls[1][1]).toContain("These quotes were not found in the text: application, limit.");
    const row = getPublication(db, pub.id);
    expect(row.check_passed).toBe(true);
    expect(row.application).toBeNull();
    expect(row.main_limit).toBeNull();
  });

  it("rejects a page with another title", async () => {
    const db = testDb();
    const pub = addPublication(db);
    const llm = new FakeLLM([]);
    const { fetcher } = makeFetcher(() =>
      htmlResponse(articleHtml("A completely different heading", OTHER_BODY)),
    );

    const outcome = await checkPublication(db, fetcher, llm, pub.id, NOW);

    expect(outcome).toBe("failed");
    const row = getPublication(db, pub.id);
    expect(row.check_passed).toBe(false);
    expect(row.check_reason).toBe("The page does not show this title");
    expect(llm.calls).toHaveLength(0);
  });

  it("reads the abstract when the page is refused", async () => {
    const db = testDb();
    addTechnology(db);
    const pub = addPublication(db, { summary: SUMMARY });
    const llm = new FakeLLM([goodReply()]);
    const { fetcher } = makeFetcher(() => new Response("Forbidden", { status: 403 }));

    const outcome = await checkPublication(db, fetcher, llm, pub.id, NOW);

    expect(outcome).toBe("passed");
    const row = getPublication(db, pub.id);
    expect(row.check_passed).toBe(true);
    expect(row.read_from).toBe("summary");
    expect(JSON.parse(llm.calls[0][1]).text).toBe(SUMMARY);
  });

  it("tries the summary when the page is a different text", async () => {
    const db = testDb();
    addTechnology(db);
    const pub = addPublication(db, { summary: SUMMARY });
    const llm = new FakeLLM([goodReply({ same_publication: false }), goodReply()]);
    const { fetcher } = makeFetcher(() => htmlResponse(articleHtml(PAGE_TITLE, OTHER_BODY)));

    const outcome = await checkPublication(db, fetcher, llm, pub.id, NOW);

    expect(outcome).toBe("passed");
    expect(llm.calls).toHaveLength(2);
    expect(JSON.parse(llm.calls[1][1]).text).toBe(SUMMARY);
    const row = getPublication(db, pub.id);
    expect(row.check_passed).toBe(true);
    expect(row.read_from).toBe("summary");
  });

  it("fails a pick that is not emerging", async () => {
    const db = testDb();
    addTechnology(db);
    const pub = addPublication(db);
    const llm = new FakeLLM([goodReply({ emerging: false, reason: "an ordinary product" })]);
    const { fetcher } = makeFetcher(() => htmlResponse(articleHtml(PAGE_TITLE, PAGE_BODY)));

    const outcome = await checkPublication(db, fetcher, llm, pub.id, NOW);

    expect(outcome).toBe("failed");
    const row = getPublication(db, pub.id);
    expect(row.check_passed).toBe(false);
    expect(row.check_reason).toBe("Not emerging: an ordinary product");
  });

  it("adds a new technology only when the pick passes", async () => {
    const db = testDb();
    const first = addPublication(db, { field: "hardware" });
    const second = addPublication(db, { field: "hardware", title: "Neuromorphic chips enter trials" });
    const llm = new FakeLLM([
      goodReply({ technology: null, new_technology: "Neuromorphic chip", stage: "trial" }),
      goodReply({ technology: null, new_technology: "Neuromorphic chips", stage: "trial" }),
    ]);
    const { fetcher } = makeFetcher((req) => {
      if (req.url === first.url) return htmlResponse(articleHtml(PAGE_TITLE, PAGE_BODY));
      return htmlResponse(articleHtml("Neuromorphic chips enter trials", PAGE_BODY));
    });

    const firstOutcome = await checkPublication(db, fetcher, llm, first.id, NOW);
    expect(firstOutcome).toBe("passed");
    const rows = db.select().from(technologies).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      name: "Neuromorphic chip",
      name_key: "neuromorphic chip",
      field: "hardware",
      stage: "trial",
      description: null,
      msf_link: null,
      origin: "scan",
      first_seen_at: NOW,
    });
    expect(getPublication(db, first.id).technology_id).toBe(rows[0].id);
    expect(getPublication(db, first.id).new_technology).toBeNull();

    const secondOutcome = await checkPublication(db, fetcher, llm, second.id, NOW);
    expect(secondOutcome).toBe("passed");
    expect(db.select().from(technologies).all()).toHaveLength(1);
    expect(getPublication(db, second.id).technology_id).toBe(rows[0].id);
  });

  it("fails a technology that was switched off", async () => {
    const db = testDb();
    const tech = addTechnology(db, { name: "Wearable sensors", enabled: false });
    const pub = addPublication(db);
    const llm = new FakeLLM([goodReply({ technology: "Wearable sensors" })]);
    const { fetcher } = makeFetcher(() => htmlResponse(articleHtml(PAGE_TITLE, PAGE_BODY)));

    const outcome = await checkPublication(db, fetcher, llm, pub.id, NOW);

    expect(outcome).toBe("failed");
    const row = getPublication(db, pub.id);
    expect(row.check_passed).toBe(false);
    expect(row.check_reason).toBe("Technology not followed");
    expect(row.technology_id).toBeNull();
    expect(db.select().from(technologies).all()).toHaveLength(1);
    expect(tech.enabled).toBe(false);
  });

  it("saves nothing when the model gives no reply", async () => {
    const db = testDb();
    addTechnology(db);
    const pub = addPublication(db);
    const llm = new FakeLLM([]);
    const { fetcher } = makeFetcher(() => htmlResponse(articleHtml(PAGE_TITLE, PAGE_BODY)));

    const outcome = await checkPublication(db, fetcher, llm, pub.id, NOW);

    expect(outcome).toBe("error");
    const row = getPublication(db, pub.id);
    expect(row.check_passed).toBeNull();
    expect(row.check_reason).toBeNull();
    expect(row.checked_at).toBeNull();
    expect(row.read_from).toBeNull();
  });

  it("lists the original of a news story", async () => {
    const db = testDb();
    const tech = addTechnology(db);
    const storyTitle = "News outlet reports a new quantum sensor trial";
    const story = addPublication(db, {
      title: storyTitle,
      publisher_name: "Daily News",
      publisher_type: "media",
      url: "https://news.example/story",
    });
    const originalTitle = "Quantum sensing report for city water networks";
    const llm = new FakeLLM([
      { link: 1, publisher: "National Agency", publisher_type: "government" },
      goodReply(),
    ]);
    const { fetcher } = makeFetcher((req) => {
      if (new URL(req.url).hostname === "agency.example") {
        return htmlResponse(articleHtml(originalTitle, PAGE_BODY));
      }
      return htmlResponse(articleHtmlWithLink(storyTitle, PAGE_BODY, "https://agency.example/report"));
    });

    const outcome = await checkPublication(db, fetcher, llm, story.id, NOW);

    expect(outcome).toBe("passed");
    const storyRow = getPublication(db, story.id);
    expect(storyRow.check_passed).toBe(false);
    expect(storyRow.check_reason).toBe("Listed as its original publication");
    expect(storyRow.checked_at).toEqual(NOW);
    const original = db
      .select()
      .from(publications)
      .where(eq(publications.url, "https://agency.example/report"))
      .get()!;
    expect(original.via_id).toBe(story.id);
    expect(original.check_passed).toBe(true);
    expect(original.check_reason).toBeNull();
    expect(original.checked_at).toEqual(NOW);
    expect(original.read_from).toBe("full");
    expect(original.technology_id).toBe(tech.id);
  });

  it("keeps the story when its original fails the check", async () => {
    const db = testDb();
    addTechnology(db);
    const storyTitle = "News outlet reports a new quantum sensor trial";
    const story = addPublication(db, {
      title: storyTitle,
      publisher_name: "Daily News",
      publisher_type: "media",
      url: "https://news.example/story",
    });
    const originalTitle = "Quantum sensing report for city water networks";
    const llm = new FakeLLM([
      { link: 1, publisher: "National Agency", publisher_type: "government" },
      goodReply({ emerging: false, reason: "an ordinary product" }),
      goodReply(),
    ]);
    const { fetcher } = makeFetcher((req) => {
      if (new URL(req.url).hostname === "agency.example") {
        return htmlResponse(articleHtml(originalTitle, PAGE_BODY));
      }
      return htmlResponse(articleHtmlWithLink(storyTitle, PAGE_BODY, "https://agency.example/report"));
    });

    const outcome = await checkPublication(db, fetcher, llm, story.id, NOW);

    expect(outcome).toBe("passed");
    const storyRow = getPublication(db, story.id);
    expect(storyRow.check_passed).toBe(true);
    expect(storyRow.check_reason).toBeNull();
    expect(storyRow.checked_at).toEqual(NOW);
    const original = db
      .select()
      .from(publications)
      .where(eq(publications.url, "https://agency.example/report"))
      .get()!;
    expect(original.check_passed).toBe(false);
    expect(original.check_reason).toBe("Not emerging: an ordinary product");
  });

  it("never mentions the ministry", async () => {
    const db = testDb();
    addTechnology(db);
    const pub = addPublication(db);
    const llm = new FakeLLM([
      goodReply({ whats_new_quote: "not found anywhere on this page" }),
      goodReply(),
    ]);
    const { fetcher } = makeFetcher(() => htmlResponse(articleHtml(PAGE_TITLE, PAGE_BODY)));

    const outcome = await checkPublication(db, fetcher, llm, pub.id, NOW);

    expect(outcome).toBe("passed");
    expect(llm.calls.length).toBeGreaterThan(0);
    for (const [system, user] of llm.calls) {
      expect(system).not.toMatch(/MSF|ministry/);
      expect(user).not.toMatch(/MSF|ministry/);
    }
  });
});
