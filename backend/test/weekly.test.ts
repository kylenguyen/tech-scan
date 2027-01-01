import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import { listEntries, publications, technologies } from "../src/db/schema.ts";
import { Fetcher } from "../src/fetch/http.ts";
import { FakeLLM, LLMError } from "../src/llm.ts";
import { textKey, technologyKey } from "../src/util.ts";
import { makeWeeklyList } from "../src/weekly.ts";
import { fakeFetch, testDb } from "./helpers.ts";

const BODY =
  "City engineers installed quantum sensors across the water network this month and now use them to catch leaks " +
  "within minutes. The trial showed the sensors work in real conditions, but the team said calibration still takes " +
  "two days and costs remain high. Officials plan to expand the network to two more districts next year.";

const QUOTE_NEW = "installed quantum sensors across the water network this month";
const QUOTE_STAGE = "The trial showed the sensors work in real conditions";

let nextPublication = 0;

function addPublication(
  db: Db,
  pages: Map<string, string>,
  overrides: Partial<typeof publications.$inferInsert> = {},
) {
  nextPublication += 1;
  const title = overrides.title ?? `Publication ${nextPublication}`;
  const url = overrides.url ?? `https://example.com/weekly-${nextPublication}`;
  pages.set(url, title);
  return db
    .insert(publications)
    .values({
      url,
      publisher_name: "Example Press",
      publisher_type: "university",
      summary: "",
      published_at: new Date("2027-01-01T00:00:00Z"),
      date_kind: "published",
      status: "sorted",
      title,
      title_key: textKey(title),
      field: "quantum",
      score: 60,
      new_technology: title,
      ...overrides,
    })
    .returning()
    .get();
}

function makeFetcher(pages: Map<string, string>): Fetcher {
  const fetch = fakeFetch((req) => {
    if (new URL(req.url).pathname === "/robots.txt") return new Response("", { status: 404 });
    const title = pages.get(req.url);
    if (title === undefined) return new Response("Not found", { status: 404 });
    const html =
      `<html><head><title>${title}</title></head><body><article><h1>${title}</h1>` +
      `<p>${BODY}</p></article></body></html>`;
    return new Response(html, { status: 200, headers: { "Content-Type": "text/html" } });
  });
  return new Fetcher({ userAgent: "test", fetch, sleep: async () => {}, clock: () => 100 });
}

function titleOf(user: string): string {
  const end = user.indexOf("\n\n");
  const json = end === -1 ? user : user.slice(0, end);
  return (JSON.parse(json) as { title: string }).title;
}

function makeLLM(respond: (title: string) => Record<string, unknown> = () => ({})): FakeLLM {
  const responses = Array.from(
    { length: 50 },
    () =>
      (_system: string, user: string): Record<string, unknown> => {
        const title = titleOf(user);
        return {
          same_publication: true,
          emerging: true,
          reason: "",
          title_english: null,
          technology: null,
          new_technology: title,
          stage: "early use",
          stage_quote: QUOTE_STAGE,
          whats_new: "The team installed a new kind of sensor.",
          whats_new_quote: QUOTE_NEW,
          application: null,
          application_quote: null,
          limit: null,
          limit_quote: null,
          ...respond(title),
        };
      },
  );
  return new FakeLLM(responses);
}

describe("makeWeeklyList", () => {
  it("lists picks that pass, highest score first", async () => {
    const db = testDb();
    const pages = new Map<string, string>();
    const low = addPublication(db, pages, { title: "Low quantum study", field: "quantum", score: 70 });
    const high = addPublication(db, pages, { title: "High AI study", field: "ai", score: 90 });
    const mid = addPublication(db, pages, { title: "Middle robotics study", field: "robotics", score: 80 });

    const stats = await makeWeeklyList(
      db,
      makeFetcher(pages),
      makeLLM(),
      new Date("2027-01-06T02:00:00Z"),
      "Asia/Singapore",
    );

    expect(stats).toEqual({
      list_week: "2027-01-04",
      list_made: true,
      listed: 3,
      checked: 3,
      check_failed: 0,
      check_errors: 0,
    });
    const entries = db.select().from(listEntries).orderBy(asc(listEntries.position)).all();
    expect(entries.map((entry) => entry.week_start)).toEqual(["2027-01-04", "2027-01-04", "2027-01-04"]);
    expect(entries.map((entry) => entry.position)).toEqual([1, 2, 3]);
    expect(entries.map((entry) => entry.publication_id)).toEqual([high.id, mid.id, low.id]);
  });

  it("replaces a pick that fails", async () => {
    const db = testDb();
    const pages = new Map<string, string>();
    const best = addPublication(db, pages, { title: "Best quantum study", field: "quantum", score: 90 });
    const second = addPublication(db, pages, { title: "Second quantum study", field: "quantum", score: 80 });
    const third = addPublication(db, pages, { title: "Third quantum study", field: "quantum", score: 70 });
    const llm = makeLLM((title) =>
      title === best.title ? { emerging: false, reason: "an ordinary product" } : {},
    );

    const stats = await makeWeeklyList(
      db,
      makeFetcher(pages),
      llm,
      new Date("2027-01-06T02:00:00Z"),
      "Asia/Singapore",
    );

    expect(stats).toMatchObject({
      list_week: "2027-01-04",
      list_made: true,
      listed: 2,
      checked: 3,
      check_failed: 1,
      check_errors: 0,
    });
    const entries = db.select().from(listEntries).orderBy(asc(listEntries.position)).all();
    expect(entries.map((entry) => entry.position)).toEqual([1, 2]);
    expect(entries.map((entry) => entry.publication_id)).toEqual([second.id, third.id]);
  });

  it("makes one list a week", async () => {
    const db = testDb();
    const pages = new Map<string, string>();
    const first = addPublication(db, pages, {
      title: "First week item",
      field: "quantum",
      score: 70,
      published_at: new Date("2027-01-05T00:00:00Z"),
    });
    const llm = makeLLM();

    const day1 = await makeWeeklyList(
      db,
      makeFetcher(pages),
      llm,
      new Date("2027-01-06T02:00:00Z"),
      "Asia/Singapore",
    );
    expect(day1).toMatchObject({ list_week: "2027-01-04", list_made: true, listed: 1, checked: 1 });

    const second = addPublication(db, pages, {
      title: "Second week item",
      field: "robotics",
      score: 80,
      published_at: new Date("2027-01-05T00:00:00Z"),
    });
    const day2 = await makeWeeklyList(
      db,
      makeFetcher(pages),
      llm,
      new Date("2027-01-07T02:00:00Z"),
      "Asia/Singapore",
    );
    expect(day2).toEqual({
      list_week: "2027-01-04",
      list_made: false,
      listed: 0,
      checked: 0,
      check_failed: 0,
      check_errors: 0,
    });
    expect(db.select().from(listEntries).all()).toHaveLength(1);
    const secondRow = db.select().from(publications).where(eq(publications.id, second.id)).get()!;
    expect(secondRow.check_passed).toBeNull();

    const nextWeek = await makeWeeklyList(
      db,
      makeFetcher(pages),
      llm,
      new Date("2027-01-13T02:00:00Z"),
      "Asia/Singapore",
    );
    expect(nextWeek).toMatchObject({ list_week: "2027-01-11", list_made: true, listed: 1, checked: 1 });
    const entries = db.select().from(listEntries).orderBy(asc(listEntries.id)).all();
    expect(entries.map((entry) => entry.week_start)).toEqual(["2027-01-04", "2027-01-11"]);
    expect(entries.map((entry) => entry.publication_id)).toEqual([first.id, second.id]);
  });

  it("looks back 90 days for the first list and 30 after", async () => {
    const db = testDb();
    const pages = new Map<string, string>();
    const oldFirst = addPublication(db, pages, {
      title: "Old first item",
      field: "quantum",
      score: 70,
      published_at: new Date("2026-11-07T00:00:00Z"),
    });
    const llm = makeLLM();

    const first = await makeWeeklyList(
      db,
      makeFetcher(pages),
      llm,
      new Date("2027-01-06T02:00:00Z"),
      "Asia/Singapore",
    );
    expect(first).toMatchObject({ list_made: true, listed: 1 });
    expect(db.select().from(listEntries).all().map((entry) => entry.publication_id)).toEqual([oldFirst.id]);

    const oldSecond = addPublication(db, pages, {
      title: "Old second item",
      field: "robotics",
      score: 80,
      published_at: new Date("2026-11-14T00:00:00Z"),
    });
    const second = await makeWeeklyList(
      db,
      makeFetcher(pages),
      llm,
      new Date("2027-01-13T02:00:00Z"),
      "Asia/Singapore",
    );
    expect(second).toEqual({
      list_week: "2027-01-11",
      list_made: false,
      listed: 0,
      checked: 0,
      check_failed: 0,
      check_errors: 0,
    });
    const entries = db.select().from(listEntries).all();
    expect(entries.map((entry) => entry.publication_id)).toEqual([oldFirst.id]);
    expect(entries.some((entry) => entry.publication_id === oldSecond.id)).toBe(false);
  });

  it("respects the limits after a check changes the technology", async () => {
    const db = testDb();
    const pages = new Map<string, string>();
    const shared = db
      .insert(technologies)
      .values({
        name: "Shared sensors",
        name_key: technologyKey("Shared sensors"),
        field: "quantum",
        stage: "lab",
        origin: "register",
      })
      .returning()
      .get();
    const lead = addPublication(db, pages, {
      title: "Lead sensor study",
      field: "hardware",
      score: 90,
      new_technology: "Lead proposal",
    });
    const second = addPublication(db, pages, {
      title: "Second sensor study",
      field: "quantum",
      score: 80,
      technology_id: shared.id,
      new_technology: null,
    });
    const llm = makeLLM((title) =>
      title === lead.title ? { technology: "Shared sensors", new_technology: null } : {},
    );

    const stats = await makeWeeklyList(
      db,
      makeFetcher(pages),
      llm,
      new Date("2027-01-06T02:00:00Z"),
      "Asia/Singapore",
    );

    expect(stats).toMatchObject({
      list_made: true,
      listed: 1,
      checked: 1,
      check_failed: 0,
      check_errors: 0,
    });
    const entries = db.select().from(listEntries).all();
    expect(entries).toHaveLength(1);
    expect(entries[0].publication_id).toBe(lead.id);
    const secondRow = db.select().from(publications).where(eq(publications.id, second.id)).get()!;
    expect(secondRow.check_passed).toBeNull();
  });

  it("leaves out a pick when the model gives no reply", async () => {
    const db = testDb();
    const pages = new Map<string, string>();
    const bad = addPublication(db, pages, { title: "Bad reply item", field: "quantum", score: 90 });
    const good1 = addPublication(db, pages, { title: "Good reply one", field: "robotics", score: 80 });
    const good2 = addPublication(db, pages, { title: "Good reply two", field: "ai", score: 70 });
    const llm = makeLLM((title) => {
      if (title === bad.title) throw new LLMError("no reply");
      return {};
    });

    const stats = await makeWeeklyList(
      db,
      makeFetcher(pages),
      llm,
      new Date("2027-01-06T02:00:00Z"),
      "Asia/Singapore",
    );

    expect(stats).toMatchObject({
      list_made: true,
      listed: 2,
      checked: 3,
      check_failed: 0,
      check_errors: 1,
    });
    const entries = db.select().from(listEntries).orderBy(asc(listEntries.position)).all();
    expect(entries.map((entry) => entry.position)).toEqual([1, 2]);
    expect(entries.map((entry) => entry.publication_id)).toEqual([good1.id, good2.id]);
  });

  it("saves no list when every check fails to get a reply", async () => {
    const db = testDb();
    const pages = new Map<string, string>();
    addPublication(db, pages, { title: "No reply one", field: "quantum", score: 90 });
    addPublication(db, pages, { title: "No reply two", field: "robotics", score: 80 });
    const llm = makeLLM(() => {
      throw new LLMError("no reply");
    });

    await expect(
      makeWeeklyList(db, makeFetcher(pages), llm, new Date("2027-01-06T02:00:00Z"), "Asia/Singapore"),
    ).rejects.toThrow("Every check failed");
    expect(db.select().from(listEntries).all()).toHaveLength(0);
  });

  it("saves no list when nothing passes", async () => {
    const db = testDb();
    const pages = new Map<string, string>();
    const first = addPublication(db, pages, { title: "Nothing passes one", field: "quantum", score: 90 });
    const second = addPublication(db, pages, { title: "Nothing passes two", field: "robotics", score: 80 });
    const llm = makeLLM((title) => {
      if (title === first.title || title === second.title) {
        return { emerging: false, reason: "an ordinary product" };
      }
      return {};
    });

    const stats = await makeWeeklyList(
      db,
      makeFetcher(pages),
      llm,
      new Date("2027-01-06T02:00:00Z"),
      "Asia/Singapore",
    );
    expect(stats).toMatchObject({
      list_made: false,
      listed: 0,
      checked: 2,
      check_failed: 2,
      check_errors: 0,
    });
    expect(db.select().from(listEntries).all()).toHaveLength(0);

    const third = addPublication(db, pages, { title: "Passing item later", field: "ai", score: 70 });
    const next = await makeWeeklyList(
      db,
      makeFetcher(pages),
      llm,
      new Date("2027-01-06T03:00:00Z"),
      "Asia/Singapore",
    );
    expect(next).toMatchObject({ list_made: true, listed: 1, checked: 1, check_failed: 0, check_errors: 0 });
    expect(llm.calls).toHaveLength(3);
    const titles = llm.calls.map(([, user]) => titleOf(user));
    expect(titles).toEqual([first.title, second.title, third.title]);
    expect(db.select().from(listEntries).all().map((entry) => entry.publication_id)).toEqual([third.id]);
  });
});
