import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../src/api/app.ts";
import { createSession, createUser } from "../src/auth.ts";
import type { Settings } from "../src/config.ts";
import type { Db } from "../src/db/index.ts";
import {
  feeds,
  listEntries,
  publications,
  publishers,
  runs,
  technologies,
  type User,
} from "../src/db/schema.ts";
import { textKey, technologyKey } from "../src/util.ts";
import { testDb, testSettings } from "./helpers.ts";

describe("api scan", () => {
  let db: Db;
  let settings: Settings;
  let now: Date;
  let app: FastifyInstance;
  let token: string;
  let kyle: User;
  let feedSeq: number;

  beforeEach(async () => {
    db = testDb();
    settings = testSettings();
    now = new Date("2027-01-06T04:00:00Z");
    kyle = createUser(db, "kyle", "longenough1", "reviewer");
    token = createSession(db, kyle, 30, now);
    app = await createApp(settings, db, () => now);
    feedSeq = 0;
  });

  afterEach(async () => {
    await app.close();
  });

  function get(url: string) {
    return app.inject({ method: "GET", url, cookies: { ts_session: token } });
  }

  function addTechnology(name: string, overrides: Partial<typeof technologies.$inferInsert> = {}) {
    return db
      .insert(technologies)
      .values({
        name,
        name_key: technologyKey(name),
        field: "quantum",
        stage: "prototype",
        origin: "register",
        first_seen_at: new Date("2026-01-01T00:00:00Z"),
        ...overrides,
      })
      .returning()
      .get();
  }

  function addPublication(
    values: Omit<Partial<typeof publications.$inferInsert>, "title_key"> & { title: string; url: string },
  ) {
    const { title, ...rest } = values;
    return db
      .insert(publications)
      .values({
        publisher_name: "Example Journal",
        publisher_type: "journal",
        date_kind: "published",
        ...rest,
        title,
        title_key: textKey(title),
      })
      .returning()
      .get();
  }

  function addEntry(week: string, position: number, publicationId: number) {
    db.insert(listEntries).values({ week_start: week, position, publication_id: publicationId }).run();
  }

  function addPublisher(values: { name: string; type: string } & Partial<typeof publishers.$inferInsert>) {
    return db
      .insert(publishers)
      .values({
        homepage: `https://example.org/${values.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        country: "GB",
        language: "en",
        ...values,
      })
      .returning()
      .get();
  }

  function addFeed(publisherId: number, values: Partial<typeof feeds.$inferInsert> = {}) {
    feedSeq += 1;
    return db
      .insert(feeds)
      .values({
        publisher_id: publisherId,
        url: `https://example.org/feed/${feedSeq}`,
        kind: "feed",
        ...values,
      })
      .returning()
      .get();
  }

  it("needs a signed-in user", async () => {
    for (const url of ["/api/list", "/api/technologies", "/api/technologies/1", "/api/sources"]) {
      const res = await app.inject({ method: "GET", url });
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ detail: "Not signed in" });
    }
  });

  it("returns an empty list before the first scan", async () => {
    const res = await get("/api/list");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      week_start: null,
      weeks: [],
      this_week: { week_start: "2027-01-04", status: "not_scanned" },
      sources: { total: 0, failed: 0, countries_out: [] },
      entries: [],
      last_scan: null,
    });
  });

  it("says why this week has no list", async () => {
    const tech = addTechnology("Quantum networks");
    const earlier = addPublication({
      title: "Earlier entry",
      url: "https://example.org/earlier",
      technology_id: tech.id,
      status: "sorted",
      field: "quantum",
      stage: "prototype",
    });
    addEntry("2026-12-28", 1, earlier.id);

    const thisWeek = async () => {
      const res = await get("/api/list");
      expect(res.statusCode).toBe(200);
      return res.json().this_week;
    };

    expect(await thisWeek()).toEqual({ week_start: "2027-01-04", status: "not_scanned" });

    db.insert(runs)
      .values({
        started_at: new Date("2027-01-03T15:00:00Z"),
        finished_at: new Date("2027-01-03T15:05:00Z"),
        status: "failed",
        stats: {},
      })
      .run();
    expect(await thisWeek()).toEqual({ week_start: "2027-01-04", status: "not_scanned" });

    for (const [runStatus, expected] of [
      ["running", "running"],
      ["failed", "failed"],
      ["success", "nothing_passed"],
    ] as const) {
      db.insert(runs)
        .values({
          started_at: new Date("2027-01-05T01:00:00Z"),
          finished_at: runStatus === "running" ? null : new Date("2027-01-05T02:00:00Z"),
          status: runStatus,
          stats: {},
        })
        .run();
      expect(await thisWeek()).toEqual({ week_start: "2027-01-04", status: expected });
    }

    const current = addPublication({
      title: "Current entry",
      url: "https://example.org/current",
      technology_id: tech.id,
      status: "sorted",
      field: "quantum",
      stage: "prototype",
    });
    addEntry("2027-01-04", 1, current.id);
    expect(await thisWeek()).toEqual({ week_start: "2027-01-04", status: "listed" });
  });

  it("counts failed sources as the sources page does", async () => {
    const recent = new Date("2027-01-05T04:00:00Z");
    const broken = addPublisher({ name: "Broken Source", type: "media" });
    addFeed(broken.id, { last_error: "HTTP 503", last_polled_at: recent });
    addFeed(broken.id, { last_error: "Timeout", last_polled_at: null });

    const working = addPublisher({ name: "Working Source", type: "journal" });
    addFeed(working.id, { last_polled_at: recent, last_new_at: recent });

    const list = await get("/api/list");
    expect(list.statusCode).toBe(200);
    expect(list.json().sources).toEqual({ total: 2, failed: 1, countries_out: [] });

    const sources = await get("/api/sources");
    expect(sources.statusCode).toBe(200);
    expect(sources.json().sources).toHaveLength(2);
    expect(
      sources
        .json()
        .sources.filter((source: { status: string }) => source.status === "failed")
        .map((source: { id: number }) => source.id),
    ).toEqual([broken.id]);
  });

  it("returns the latest list and any earlier one", async () => {
    const tech = addTechnology("Quantum networks");
    const older = addPublication({
      title: "Older entry",
      url: "https://example.org/older",
      technology_id: tech.id,
      status: "sorted",
      field: "quantum",
      stage: "prototype",
    });
    const newer = addPublication({
      title: "Newer entry",
      url: "https://example.org/newer",
      technology_id: tech.id,
      status: "sorted",
      field: "quantum",
      stage: "prototype",
    });
    addEntry("2026-12-28", 1, older.id);
    addEntry("2027-01-04", 1, newer.id);
    db.insert(runs)
      .values([
        {
          started_at: new Date("2027-01-05T01:00:00Z"),
          finished_at: new Date("2027-01-05T02:00:00Z"),
          status: "success",
          stats: { feeds_read: 4, feeds_failed: 1, new_publications: 6 },
        },
        {
          started_at: new Date("2027-01-04T01:00:00Z"),
          finished_at: null,
          status: "running",
          stats: { feeds_read: 2 },
        },
      ])
      .run();

    const latest = await get("/api/list");
    expect(latest.statusCode).toBe(200);
    expect(latest.json().week_start).toBe("2027-01-04");
    expect(latest.json().weeks).toEqual(["2027-01-04", "2026-12-28"]);
    expect(latest.json().entries.map((entry: { id: number }) => entry.id)).toEqual([newer.id]);
    expect(latest.json().last_scan).toEqual({
      status: "running",
      started_at: "2027-01-04T01:00:00Z",
      finished_at: null,
      new_publications: 0,
    });

    const earlier = await get("/api/list?week=2026-12-28");
    expect(earlier.statusCode).toBe(200);
    expect(earlier.json().week_start).toBe("2026-12-28");
    expect(earlier.json().weeks).toEqual(["2027-01-04", "2026-12-28"]);
    expect(earlier.json().entries.map((entry: { id: number }) => entry.id)).toEqual([older.id]);

    const missing = await get("/api/list?week=2020-01-06");
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ detail: "No list for that week" });

    const bad = await get("/api/list?week=abc");
    expect(bad.statusCode).toBe(422);
    expect(typeof bad.json().detail).toBe("string");

    const several = await get("/api/list?week=2027-01-04&week=2026-12-28");
    expect(several.statusCode).toBe(422);
    expect(typeof several.json().detail).toBe("string");
  });

  it("shows names, notes and the story an entry came through", async () => {
    const tech = addTechnology("Quantum networking", {
      field: "quantum",
      stage: "prototype",
      origin: "scan",
      msf_link: "possible",
      first_seen_at: new Date("2027-01-01T00:00:00Z"),
    });
    const story = addPublication({
      title: "Quantum link reported",
      url: "https://news.example/story",
      publisher_name: "Daily News",
      publisher_type: "media",
      status: "new",
      date_kind: "found",
    });
    const pub = addPublication({
      title: "量子リンクの試験",
      title_english: "Quantum link trial",
      url: "https://journal.example/quantum-link",
      publisher_name: "State Wire",
      publisher_type: "state_media",
      country: "JP",
      published_at: new Date("2027-01-03T09:00:00Z"),
      date_kind: "published",
      status: "sorted",
      technology_id: tech.id,
      field: "quantum",
      stage: "trial",
      whats_new: "It links two quantum computers across the city.",
      application: "Secure data links",
      main_limit: "Needs a direct line of sight.",
      advance: 4,
      movement: 3,
      reach: 2,
      score: 70,
      check_passed: true,
      read_from: "summary",
      via_id: story.id,
    });
    const companyPub = addPublication({
      title: "Company test",
      title_english: "company–test!",
      url: "https://company.example/test",
      publisher_name: "Acme Research",
      publisher_type: "company_research",
      country: "US",
      published_at: new Date("2027-01-02T09:00:00Z"),
      date_kind: "published",
      status: "sorted",
      technology_id: tech.id,
      field: "quantum",
      stage: "prototype",
      whats_new: "A company result.",
      advance: 1,
      movement: 1,
      reach: 1,
      score: 50,
      check_passed: true,
      read_from: "full",
    });
    addEntry("2027-01-04", 1, pub.id);
    addEntry("2027-01-04", 2, companyPub.id);

    const res = await get("/api/list");
    expect(res.statusCode).toBe(200);
    const entries = res.json().entries;
    expect(entries[0]).toEqual({
      position: 1,
      id: pub.id,
      title: "量子リンクの試験",
      title_english: "Quantum link trial",
      url: "https://journal.example/quantum-link",
      publisher: "State Wire",
      publisher_type: "State media",
      country: "JP",
      published_at: "2027-01-03T09:00:00Z",
      date_kind: "published",
      via: { publisher: "Daily News", url: "https://news.example/story" },
      technology: { id: tech.id, name: "Quantum networking", is_new: true, msf_link: "Possible" },
      field: "Quantum",
      stage: "Trial",
      technology_stage: "Prototype",
      whats_new: "It links two quantum computers across the city.",
      application: "Secure data links",
      main_limit: "Needs a direct line of sight.",
      points: { advance: 32, movement: 18, reach: 8, source: 5 },
      score: 70,
      cautions: ["Needs a second source", "Abstract only"],
      notes: ["State media. Performance claims need a second source", "Only the abstract or summary could be read"],
    });
    expect(entries[1].title_english).toBeNull();
    expect(entries[1].publisher_type).toBe("Company research");
    expect(entries[1].notes).toEqual(["Company announcement"]);
  });

  it("counts a technology's publications without those that failed a check", async () => {
    const alpha = addTechnology("Alpha", {
      field: "quantum",
      stage: "trial",
      origin: "scan",
      first_seen_at: new Date("2026-01-01T00:00:00Z"),
    });
    const beta = addTechnology("Beta", {
      field: "ai",
      stage: "lab",
      msf_link: "direct",
      description: "A description",
    });
    addTechnology("Gamma", { enabled: false });
    const publicationBase = { status: "sorted", check_passed: true };

    addPublication({
      ...publicationBase,
      title: "Alpha one",
      url: "https://example.org/alpha-1",
      technology_id: alpha.id,
      published_at: new Date("2026-12-20T09:00:00Z"),
    });
    addPublication({
      title: "Beta passed",
      url: "https://example.org/beta-1",
      technology_id: beta.id,
      status: "sorted",
      check_passed: true,
      published_at: new Date("2027-01-01T09:00:00Z"),
    });
    addPublication({
      title: "Beta unchecked",
      url: "https://example.org/beta-2",
      technology_id: beta.id,
      status: "sorted",
      check_passed: null,
      published_at: new Date("2027-01-05T09:00:00Z"),
    });
    addPublication({
      title: "Beta failed check",
      url: "https://example.org/beta-3",
      technology_id: beta.id,
      status: "sorted",
      check_passed: false,
      published_at: new Date("2027-01-06T09:00:00Z"),
    });
    addPublication({
      title: "Beta not emerging",
      url: "https://example.org/beta-4",
      technology_id: beta.id,
      status: "not_emerging",
      check_passed: true,
      published_at: new Date("2027-01-07T09:00:00Z"),
    });

    const res = await get("/api/technologies");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      technologies: [
        {
          id: alpha.id,
          name: "Alpha",
          is_new: false,
          msf_link: null,
          field: "Quantum",
          stage: "Trial",
          description: null,
          publications: 1,
          latest_at: "2026-12-20T09:00:00Z",
        },
        {
          id: beta.id,
          name: "Beta",
          is_new: false,
          msf_link: "Direct",
          field: "AI systems",
          stage: "Lab",
          description: "A description",
          publications: 2,
          latest_at: "2027-01-05T09:00:00Z",
        },
      ],
    });
  });

  it("returns one technology with its publications", async () => {
    const tech = addTechnology("Quantum networking", {
      field: "quantum",
      stage: "trial",
      origin: "scan",
      msf_link: "possible",
      first_seen_at: new Date("2027-01-01T00:00:00Z"),
      description: "Links.",
    });
    const listed = addPublication({
      title: "Listed one",
      title_english: "listed-one!",
      url: "https://example.org/listed",
      publisher_name: "Journal A",
      publisher_type: "journal",
      country: "GB",
      published_at: new Date("2027-01-03T09:00:00Z"),
      status: "sorted",
      technology_id: tech.id,
      field: "quantum",
      stage: "trial",
      score: 72,
      whats_new: "New text",
      finding: "Finding text",
      check_passed: true,
    });
    addEntry("2027-01-04", 1, listed.id);
    const other = addPublication({
      title: "Other one",
      url: "https://example.org/other",
      publisher_name: "Journal B",
      publisher_type: "journal",
      country: null,
      published_at: new Date("2027-01-04T09:00:00Z"),
      status: "sorted",
      technology_id: tech.id,
      field: "quantum",
      stage: "trial",
      score: 55,
      whats_new: null,
      finding: "Sort sentence",
      check_passed: null,
    });
    const bare = addPublication({
      title: "Bare one",
      url: "https://example.org/bare",
      publisher_name: "Journal C",
      publisher_type: "journal",
      published_at: new Date("2027-01-02T09:00:00Z"),
      status: "sorted",
      technology_id: tech.id,
      field: "quantum",
      stage: "trial",
      score: 60,
      whats_new: null,
      finding: null,
      check_passed: true,
    });
    const failed = addPublication({
      title: "Failed one",
      url: "https://example.org/failed",
      technology_id: tech.id,
      status: "sorted",
      check_passed: false,
      published_at: new Date("2027-01-05T09:00:00Z"),
    });
    const disabled = addTechnology("Disabled", { enabled: false });

    const res = await get(`/api/technologies/${tech.id}`);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({
      id: tech.id,
      name: "Quantum networking",
      is_new: true,
      msf_link: "Possible",
      field: "Quantum",
      stage: "Trial",
      description: "Links.",
      publications: 3,
      latest_at: "2027-01-04T09:00:00Z",
    });
    expect(body.items).toEqual([
      {
        id: listed.id,
        title: "Listed one",
        title_english: null,
        url: "https://example.org/listed",
        publisher: "Journal A",
        country: "GB",
        published_at: "2027-01-03T09:00:00Z",
        date_kind: "published",
        stage: "Trial",
        score: 72,
        summary: "New text",
        main_limit: null,
        notes: [],
        checked: true,
        listed_week: "2027-01-04",
      },
      {
        id: bare.id,
        title: "Bare one",
        title_english: null,
        url: "https://example.org/bare",
        publisher: "Journal C",
        country: null,
        published_at: "2027-01-02T09:00:00Z",
        date_kind: "published",
        stage: "Trial",
        score: 60,
        summary: "",
        main_limit: null,
        notes: [],
        checked: true,
        listed_week: null,
      },
      {
        id: other.id,
        title: "Other one",
        title_english: null,
        url: "https://example.org/other",
        publisher: "Journal B",
        country: null,
        published_at: "2027-01-04T09:00:00Z",
        date_kind: "published",
        stage: "Trial",
        score: 55,
        summary: "Sort sentence",
        main_limit: null,
        notes: [],
        checked: false,
        listed_week: null,
      },
    ]);
    expect(body.items.map((item: { id: number }) => item.id)).not.toContain(failed.id);

    for (const id of ["9999", "abc", String(disabled.id)]) {
      const missing = await get(`/api/technologies/${id}`);
      expect(missing.statusCode).toBe(404);
      expect(missing.json()).toEqual({ detail: "Technology not found" });
    }
  });

  it("names the countries with no working source", async () => {
    const recent = new Date("2027-01-05T04:00:00Z");
    const old = new Date(now.getTime() - 61 * 86_400_000);

    const seFailed = addPublisher({ name: "SE Failed", type: "media", country: "SE" });
    addFeed(seFailed.id, { last_error: "HTTP 503", last_polled_at: recent });

    const krFailed = addPublisher({ name: "KR Failed", type: "media", country: "KR" });
    addFeed(krFailed.id, { last_error: "Timeout", last_polled_at: recent });
    const krQuiet = addPublisher({ name: "KR Quiet", type: "journal", country: "KR" });
    addFeed(krQuiet.id, { last_polled_at: recent, last_new_at: old, created_at: old });

    const jpFailed = addPublisher({ name: "JP Failed", type: "media", country: "JP" });
    addFeed(jpFailed.id, { last_error: "HTTP 500", last_polled_at: recent });
    const jpWorking = addPublisher({ name: "JP Working", type: "journal", country: "JP" });
    addFeed(jpWorking.id, { last_polled_at: recent, last_new_at: recent, created_at: old });

    const chUnread = addPublisher({ name: "CH Unread", type: "journal", country: "CH" });
    addFeed(chUnread.id, { last_polled_at: null });

    const res = await get("/api/list");
    expect(res.statusCode).toBe(200);
    expect(res.json().sources.countries_out).toEqual(["KR", "SE"]);
  });

  it("reports failed, quiet, unread and working sources", async () => {
    const recent = new Date("2027-01-05T04:00:00Z");
    const old = new Date(now.getTime() - 61 * 86_400_000);

    const failed = addPublisher({ name: "Failed Source", type: "government", note: "Needs a key" });
    addFeed(failed.id, { last_polled_at: recent, last_new_at: recent, last_error: "HTTP 503" });
    addFeed(failed.id, { last_error: "Timeout", last_polled_at: null });

    const quiet = addPublisher({ name: "Quiet Source", type: "university" });
    addFeed(quiet.id, { last_polled_at: recent, last_new_at: old, created_at: old });

    const unread = addPublisher({ name: "Unread Source", type: "state_media" });
    addFeed(unread.id, { last_polled_at: null, last_new_at: null, created_at: recent });

    const working = addPublisher({ name: "Working Source", type: "research_institute" });
    addFeed(working.id, { last_polled_at: recent, last_new_at: recent, created_at: old });
    addFeed(working.id, { enabled: false, last_error: "Ignored", last_polled_at: recent });

    const switchedOff = addPublisher({ name: "Disabled Source", type: "media", enabled: false });
    addFeed(switchedOff.id, { last_polled_at: recent, last_new_at: recent });

    const noReads = addPublisher({ name: "No Reads Source", type: "media" });
    addFeed(noReads.id, { enabled: false, last_polled_at: recent });

    const res = await get("/api/sources");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      sources: [
        {
          id: failed.id,
          name: "Failed Source",
          homepage: "https://example.org/failed-source",
          type: "Government",
          country: "GB",
          note: "Needs a key",
          status: "failed",
          errors: ["HTTP 503", "Timeout"],
          last_read_at: "2027-01-05T04:00:00Z",
          last_new_at: "2027-01-05T04:00:00Z",
        },
        {
          id: quiet.id,
          name: "Quiet Source",
          homepage: "https://example.org/quiet-source",
          type: "University",
          country: "GB",
          note: null,
          status: "quiet",
          errors: [],
          last_read_at: "2027-01-05T04:00:00Z",
          last_new_at: old.toISOString().replace(/\.\d{3}Z$/, "Z"),
        },
        {
          id: unread.id,
          name: "Unread Source",
          homepage: "https://example.org/unread-source",
          type: "State media",
          country: "GB",
          note: null,
          status: "not_read",
          errors: [],
          last_read_at: null,
          last_new_at: null,
        },
        {
          id: working.id,
          name: "Working Source",
          homepage: "https://example.org/working-source",
          type: "Research institute",
          country: "GB",
          note: null,
          status: "working",
          errors: [],
          last_read_at: "2027-01-05T04:00:00Z",
          last_new_at: "2027-01-05T04:00:00Z",
        },
      ],
    });
  });
});
