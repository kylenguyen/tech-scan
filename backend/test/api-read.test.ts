import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../src/api/app.ts";
import { createSession, createUser } from "../src/auth.ts";
import { snapshotDir, type Settings } from "../src/config.ts";
import type { Db } from "../src/db/index.ts";
import {
  documents,
  extractions,
  initiativeEvents,
  initiatives,
  labels,
  queueItems,
  runs,
  sources,
  type User,
} from "../src/db/schema.ts";
import { testDb, testSettings } from "./helpers.ts";

describe("api read", () => {
  let db: Db;
  let settings: Settings;
  let now: Date;
  let app: FastifyInstance;
  let token: string;
  let kyle: User;
  let vera: User;

  beforeEach(async () => {
    db = testDb();
    settings = testSettings();
    now = new Date("2026-12-23T04:00:00Z");
    kyle = createUser(db, "kyle", "longenough1", "reviewer");
    vera = createUser(db, "vera", "longenough1", "viewer");
    token = createSession(db, kyle, 30, now);
    app = await createApp(settings, db, () => now);
  });

  afterEach(async () => {
    await app.close();
  });

  function get(url: string) {
    return app.inject({ method: "GET", url, cookies: { ts_session: token } });
  }

  function addInitiative(values: typeof initiatives.$inferInsert) {
    return db.insert(initiatives).values(values).returning().get();
  }

  it("requires a session", async () => {
    for (const url of [
      "/api/meta",
      "/api/overview",
      "/api/initiatives",
      "/api/initiatives/1",
      "/api/documents/1/snapshot",
    ]) {
      const res = await app.inject({ method: "GET", url });
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ detail: "Not signed in" });
    }
  });

  it("returns meta", async () => {
    addInitiative({ name: "One", country: "SG" });
    addInitiative({ name: "Two", country: "GB" });
    addInitiative({ name: "Three", country: "SG" });
    addInitiative({ name: "Four", country: null });

    const res = await get("/api/meta");
    expect(res.statusCode).toBe(200);
    const body = res.json();

    expect(body.labels.map((label: { code: string; key: string }) => [label.code, label.key])).toEqual([
      ["not_relevant", "1"],
      ["file", "2"],
      ["known_in_sg", "3"],
      ["shortlist", "4"],
      ["trial_candidate", "5"],
    ]);
    expect(body.readiness[0]).toEqual({ code: "prototype", name: "Working prototype" });
    expect(body.checklist_items).toHaveLength(5);
    expect(body.countries).toEqual(["GB", "SG"]);
  });

  it("counts the overview", async () => {
    const thisWeek = new Date("2026-12-21T02:00:00Z");
    const alsoThisWeek = new Date("2026-12-22T02:00:00Z");
    const lastWeek = new Date("2026-12-15T02:00:00Z");
    const alpha = addInitiative({
      name: "Alpha",
      priority: 4.5,
      label: "shortlist",
      first_seen_at: thisWeek,
    });
    const beta = addInitiative({
      name: "Beta",
      priority: 3.2,
      label: "trial_candidate",
      first_seen_at: alsoThisWeek,
    });
    const gamma = addInitiative({
      name: "Gamma",
      priority: 4.9,
      first_seen_at: lastWeek,
    });
    const delta = addInitiative({
      name: "Delta",
      priority: 1,
      first_seen_at: lastWeek,
    });
    addInitiative({
      name: "Known",
      priority: 5,
      suggested_label: "known_in_sg",
      first_seen_at: thisWeek,
    });

    db.insert(queueItems)
      .values([
        { week_start: "2026-12-21", initiative_id: alpha.id, position: 1, status: "pending" },
        { week_start: "2026-12-21", initiative_id: beta.id, position: 2, status: "pending" },
        { week_start: "2026-12-21", initiative_id: gamma.id, position: 3, status: "pending" },
        { week_start: "2026-12-21", initiative_id: delta.id, position: 4, status: "done" },
      ])
      .run();
    db.insert(initiativeEvents)
      .values([
        {
          initiative_id: alpha.id,
          kind: "readiness_change",
          from_readiness: "tested",
          to_readiness: "in_use",
          occurred_at: new Date("2026-12-22T05:00:00Z"),
        },
        {
          initiative_id: beta.id,
          kind: "readiness_change",
          from_readiness: "prototype",
          to_readiness: "tested",
          occurred_at: lastWeek,
        },
        { initiative_id: beta.id, kind: "evidence_added", occurred_at: thisWeek },
      ])
      .run();

    const res = await get("/api/overview");
    expect(res.statusCode).toBe(200);
    const body = res.json();

    expect(body.week_start).toBe("2026-12-21");
    expect(body.kpis).toEqual({
      new_this_week: 3,
      updates_this_week: 1,
      to_review: 3,
      review_minutes_left: 5,
      shortlisted: 2,
    });
    expect(body.top_picks.map((pick: { name: string }) => pick.name)).toEqual(["Alpha", "Beta"]);
    expect(body.updates).toEqual([
      {
        initiative_id: alpha.id,
        name: "Alpha",
        from_readiness: "tested",
        to_readiness: "in_use",
        occurred_at: "2026-12-22T05:00:00Z",
      },
    ]);
  });

  it("shows the last run", async () => {
    const empty = await get("/api/overview");
    expect(empty.json().last_run).toBeNull();

    db.insert(runs)
      .values([
        {
          started_at: new Date("2026-12-20T01:00:00Z"),
          finished_at: new Date("2026-12-20T02:00:00Z"),
          status: "success",
          stats: { new_documents: 7, initiatives_new: 2 },
        },
        {
          started_at: new Date("2026-12-22T03:00:00Z"),
          finished_at: new Date("2026-12-22T04:00:00Z"),
          status: "failed",
          stats: { new_documents: 12, initiatives_new: 3 },
        },
      ])
      .run();

    const res = await get("/api/overview");
    expect(res.statusCode).toBe(200);
    expect(res.json().last_run).toEqual({
      started_at: "2026-12-22T03:00:00Z",
      finished_at: "2026-12-22T04:00:00Z",
      status: "failed",
      new_documents: 12,
      initiatives_new: 3,
    });
  });

  it("filters initiatives", async () => {
    addInitiative({
      name: "Alpha",
      implementing_org: "IMDA",
      summary: "Family support",
      country: "SG",
      readiness: "tested",
      tech_areas: ["safety"],
      problems: ["scams"],
      label: "shortlist",
      priority: 4,
    });
    addInitiative({
      name: "Beta",
      implementing_org: "Ministry of Health",
      summary: "Care coordination",
      country: "SG",
      readiness: "in_use",
      tech_areas: ["assistive"],
      label: null,
      priority: 3,
    });
    addInitiative({
      name: "Gamma",
      implementing_org: "NHS England",
      summary: "Youth work",
      country: "GB",
      readiness: "tested",
      tech_areas: ["safety"],
      problems: ["scams"],
      label: "file",
      priority: 2,
    });
    addInitiative({
      name: "Delta",
      implementing_org: "Agency X",
      summary: "Other",
      country: "GB",
      readiness: "prototype",
      tech_areas: ["assistive"],
      label: null,
      priority: 1,
    });

    async function names(query: string) {
      const res = await get(`/api/initiatives${query}`);
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(body.items.length);
      return body.items.map((item: { name: string }) => item.name);
    }

    expect(await names("?q=iMdA")).toEqual(["Alpha"]);
    expect(await names("?country=SG")).toEqual(["Alpha", "Beta"]);
    expect(await names("?readiness=tested")).toEqual(["Alpha", "Gamma"]);
    expect(await names("?tech_area=safety")).toEqual(["Alpha", "Gamma"]);
    expect(await names("?problem=scams&country=GB")).toEqual(["Gamma"]);
    expect(await names("?label=unlabelled")).toEqual(["Beta", "Delta"]);
    expect(await names("?label=shortlist")).toEqual(["Alpha"]);
  });

  it("sorts and pages initiatives", async () => {
    addInitiative({ name: "zeta", priority: 4, first_seen_at: new Date("2026-12-20T00:00:00Z") });
    addInitiative({ name: "Alpha", priority: null, first_seen_at: new Date("2026-12-22T00:00:00Z") });
    addInitiative({ name: "beta", priority: 5, first_seen_at: new Date("2026-12-21T00:00:00Z") });
    addInitiative({ name: "Gamma", priority: 4, first_seen_at: new Date("2026-12-23T00:00:00Z") });

    async function list(query: string) {
      const res = await get(`/api/initiatives${query}`);
      expect(res.statusCode).toBe(200);
      return res.json();
    }

    const byPriority = await list("?sort=priority");
    expect(byPriority.items.map((item: { name: string }) => item.name)).toEqual([
      "beta",
      "Gamma",
      "zeta",
      "Alpha",
    ]);
    const byRecent = await list("?sort=recent");
    expect(byRecent.items.map((item: { name: string }) => item.name)).toEqual([
      "Gamma",
      "Alpha",
      "beta",
      "zeta",
    ]);
    const byName = await list("?sort=name");
    expect(byName.items.map((item: { name: string }) => item.name)).toEqual([
      "Alpha",
      "beta",
      "Gamma",
      "zeta",
    ]);

    const paged = await list("?page=2&page_size=2");
    expect(paged.items.map((item: { name: string }) => item.name)).toEqual(["zeta", "Alpha"]);
    expect(paged.total).toBe(4);
    expect(paged.page).toBe(2);
    expect(paged.page_size).toBe(2);

    const bad = await get("/api/initiatives?page_size=0");
    expect(bad.statusCode).toBe(422);
    expect(typeof bad.json().detail).toBe("string");
  });

  it("returns initiative detail", async () => {
    const source = db
      .insert(sources)
      .values({ name: "SG News", url: "https://example.com/feed", country: "SG", language: "en" })
      .returning()
      .get();
    const doc1 = db
      .insert(documents)
      .values({
        url: "https://example.com/1",
        source_id: source.id,
        title: "First article",
        published_at: new Date("2026-12-20T01:00:00Z"),
        fetched_at: new Date("2026-12-21T05:00:00Z"),
        language: "en",
        content_type: "text/html",
        snapshot_path: "page1.html",
        status: "extracted",
      })
      .returning()
      .get();
    const doc2 = db
      .insert(documents)
      .values({
        url: "https://example.com/2",
        source_id: source.id,
        title: "Second article",
        published_at: null,
        fetched_at: new Date("2026-12-22T05:00:00Z"),
        language: "en",
        content_type: "text/html",
        snapshot_path: null,
        status: "extracted",
      })
      .returning()
      .get();
    const initiative = addInitiative({
      name: "Family pilot",
      country: "SG",
      implementing_org: "IMDA",
      tech_areas: ["safety"],
      problems: ["scams"],
      partners: ["Partner A"],
      vendors: ["Vendor B"],
      funders: ["Funder C"],
      risks: ["privacy"],
      readiness: "tested",
      evidence_level: "descriptive",
      start_date: "2026",
      scale: "National",
      funding: "S$1m",
      outcomes_claimed: "Faster referrals",
      problem_addressed: "Fragmented services",
      target_population: "Families",
      scores: { relevance: 4, novelty: 3, evidence: 3, maturity: 3, transferability: 4 },
      score_reasons: { relevance: "Good fit" },
      checklist: [{ item: "population_scale", answer: "yes", note: "Large" }],
      risk_level: "low",
      risk_reasons: ["Reviewed"],
      priority: 4.2,
      suggested_label: "shortlist",
      suggested_confidence: 0.8,
      suggested_reason: "High priority",
      label: "shortlist",
      first_seen_at: new Date("2026-12-19T00:00:00Z"),
    });

    db.insert(extractions)
      .values([
        {
          document_id: doc1.id,
          initiative_id: initiative.id,
          data: { supporting_quotes: { initiative_name: "quote one", readiness: "quote readiness" } },
          model: "deepseek",
          prompt_version: "extract_v1",
          created_at: new Date("2026-12-21T06:00:00Z"),
        },
        {
          document_id: doc2.id,
          initiative_id: initiative.id,
          data: { supporting_quotes: { initiative_name: "quote two" } },
          model: "deepseek",
          prompt_version: "extract_v1",
          created_at: new Date("2026-12-22T06:00:00Z"),
        },
      ])
      .run();
    db.insert(initiativeEvents)
      .values([
        {
          initiative_id: initiative.id,
          kind: "evidence_added",
          occurred_at: new Date("2026-12-22T07:00:00Z"),
          document_id: doc2.id,
        },
        {
          initiative_id: initiative.id,
          kind: "readiness_change",
          from_readiness: "prototype",
          to_readiness: "tested",
          occurred_at: new Date("2026-12-21T07:00:00Z"),
          document_id: doc1.id,
        },
        {
          initiative_id: initiative.id,
          kind: "first_seen",
          occurred_at: new Date("2026-12-19T00:00:00Z"),
        },
      ])
      .run();
    db.insert(labels)
      .values([
        {
          initiative_id: initiative.id,
          user_id: vera.id,
          label: "shortlist",
          reason_code: "poor_fit_sg",
          note: "Second look",
          suggested_label: "shortlist",
          created_at: new Date("2026-12-22T08:00:00Z"),
        },
        {
          initiative_id: initiative.id,
          user_id: kyle.id,
          label: "file",
          reason_code: null,
          note: null,
          suggested_label: "file",
          created_at: new Date("2026-12-20T08:00:00Z"),
        },
      ])
      .run();

    const res = await get(`/api/initiatives/${initiative.id}`);
    expect(res.statusCode).toBe(200);
    const body = res.json();

    expect(body.evidence_count).toBe(2);
    expect(body.evidence.map((item: { document_id: number }) => item.document_id)).toEqual([
      doc2.id,
      doc1.id,
    ]);
    expect(body.evidence[0]).toMatchObject({
      url: "https://example.com/2",
      title: "Second article",
      source_name: "SG News",
      published_at: null,
      fetched_at: "2026-12-22T05:00:00Z",
      language: "en",
      quotes: { initiative_name: "quote two" },
      has_snapshot: false,
    });
    expect(body.evidence[1]).toMatchObject({
      url: "https://example.com/1",
      source_name: "SG News",
      published_at: "2026-12-20T01:00:00Z",
      quotes: { initiative_name: "quote one", readiness: "quote readiness" },
      has_snapshot: true,
    });
    expect(body.timeline.map((event: { kind: string }) => event.kind)).toEqual([
      "first_seen",
      "readiness_change",
      "evidence_added",
    ]);
    expect(body.timeline.map((event: { occurred_at: string }) => event.occurred_at)).toEqual([
      "2026-12-19T00:00:00Z",
      "2026-12-21T07:00:00Z",
      "2026-12-22T07:00:00Z",
    ]);
    expect(body.labels.map((entry: { username: string }) => entry.username)).toEqual(["vera", "kyle"]);
    expect(body.labels.map((entry: { label: string }) => entry.label)).toEqual(["shortlist", "file"]);
    expect(body.checklist).toEqual([{ item: "population_scale", answer: "yes", note: "Large" }]);
    expect(body.score_reasons).toEqual({ relevance: "Good fit" });
    expect(body.risk_reasons).toEqual(["Reviewed"]);
  });

  it("returns 404 for a missing initiative", async () => {
    const res = await get("/api/initiatives/9999");
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ detail: "Technology not found" });
  });

  it("serves snapshots", async () => {
    const dir = snapshotDir(settings);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "page.html"), "<html>hello</html>");
    writeFileSync(join(settings.dataDir, "secret.html"), "secret");

    const withSnapshot = db
      .insert(documents)
      .values({
        url: "https://example.com/a",
        content_type: "text/html",
        snapshot_path: "page.html",
      })
      .returning()
      .get();
    const noSnapshot = db
      .insert(documents)
      .values({ url: "https://example.com/b", content_type: "text/html" })
      .returning()
      .get();
    const escaping = db
      .insert(documents)
      .values({
        url: "https://example.com/c",
        content_type: "text/html",
        snapshot_path: "../secret.html",
      })
      .returning()
      .get();

    const res = await get(`/api/documents/${withSnapshot.id}/snapshot`);
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe("<html>hello</html>");
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.headers["content-security-policy"]).toBe("sandbox");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");

    const missing = await get(`/api/documents/${noSnapshot.id}/snapshot`);
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ detail: "Snapshot not found" });

    const outside = await get(`/api/documents/${escaping.id}/snapshot`);
    expect(outside.statusCode).toBe(404);
    expect(outside.json()).toEqual({ detail: "Snapshot not found" });
  });
});
