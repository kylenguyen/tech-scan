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

  it("filters new technologies and lists them apart on the overview", async () => {
    addInitiative({ name: "Programme", pillars: ["A"], priority: 4 });
    addInitiative({
      name: "HomeSense",
      kind: "technology",
      pillars: ["A"],
      tech_areas: ["home_sensing_robots"],
      problems: ["isolated_seniors"],
      readiness: "tested",
      use_idea: "Offer it to seniors living alone.",
      priority: 4.5,
      first_seen_at: now,
    });
    const names = async (query: string) =>
      (await get(`/api/initiatives${query}`)).json().items.map((item: { name: string }) => item.name);
    expect(await names("")).toEqual(["HomeSense", "Programme"]);
    expect(await names("?kind=technology")).toEqual(["HomeSense"]);
    expect(await names("?kind=initiative")).toEqual(["Programme"]);
    expect(await names("?problem=isolated_seniors&tech_area=home_sensing_robots")).toEqual(["HomeSense"]);
    expect(await names("?problem=scams")).toEqual([]);
    expect((await get("/api/initiatives?kind=nonsense")).statusCode).toBe(422);

    const overview = (await get("/api/overview")).json();
    expect(overview.kpis.new_technologies).toBe(1);
    expect(overview.tech_picks).toHaveLength(1);
    expect(overview.tech_picks[0]).toMatchObject({ kind: "technology", readiness: "tested", problems: ["isolated_seniors"] });
    expect(overview.top_picks.every((pick: { kind: string }) => pick.kind === "initiative")).toBe(true);
    expect(overview.new_by_pillar.at(-1).A).toBe(overview.kpis.new_this_week);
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
    expect(body.pillars[0]).toEqual({ code: "A", name: "Families and society" });
    expect(body.checklist_items).toHaveLength(5);
    expect(body.countries).toEqual(["GB", "SG"]);
  });

  it("counts the overview", async () => {
    const thisWeek = new Date("2026-12-21T02:00:00Z");
    const alsoThisWeek = new Date("2026-12-22T02:00:00Z");
    const lastWeek = new Date("2026-12-15T02:00:00Z");
    const alpha = addInitiative({
      name: "Alpha",
      pillars: ["A"],
      priority: 4.5,
      label: "shortlist",
      first_seen_at: thisWeek,
    });
    const beta = addInitiative({
      name: "Beta",
      pillars: ["B"],
      priority: 3.2,
      label: "trial_candidate",
      first_seen_at: alsoThisWeek,
    });
    const gamma = addInitiative({
      name: "Gamma",
      pillars: ["C"],
      priority: 4.9,
      first_seen_at: lastWeek,
    });
    const delta = addInitiative({
      name: "Delta",
      pillars: ["A"],
      priority: 1,
      first_seen_at: lastWeek,
    });

    db.insert(queueItems)
      .values([
        { week_start: "2026-12-21", initiative_id: alpha.id, position: 1, reason: "top", status: "pending" },
        { week_start: "2026-12-21", initiative_id: beta.id, position: 2, reason: "top", status: "pending" },
        { week_start: "2026-12-21", initiative_id: gamma.id, position: 3, reason: "explore", status: "pending" },
        { week_start: "2026-12-21", initiative_id: delta.id, position: 4, reason: "top", status: "done" },
      ])
      .run();
    db.insert(initiativeEvents)
      .values([
        {
          initiative_id: alpha.id,
          kind: "stage_change",
          from_stage: "pilot",
          to_stage: "scaled",
          occurred_at: new Date("2026-12-22T05:00:00Z"),
        },
        {
          initiative_id: beta.id,
          kind: "stage_change",
          from_stage: "idea",
          to_stage: "pilot",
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
      new_this_week: 2,
      new_technologies: 0,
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
        from_stage: "pilot",
        to_stage: "scaled",
        occurred_at: "2026-12-22T05:00:00Z",
      },
    ]);
    expect(body.new_by_pillar).toHaveLength(12);
    expect(body.new_by_pillar[11]).toEqual({ week_start: "2026-12-21", A: 1, B: 1, C: 0 });
    expect(body.new_by_pillar[10]).toEqual({ week_start: "2026-12-14", A: 1, B: 0, C: 1 });
  });

  it("filters the overview by pillar", async () => {
    const ecosystem = addInitiative({
      name: "Ecosystem one",
      pillars: ["C"],
      priority: 4,
      first_seen_at: new Date("2026-12-21T02:00:00Z"),
    });
    addInitiative({
      name: "Both",
      pillars: ["A", "C"],
      priority: 3,
      first_seen_at: new Date("2026-12-22T02:00:00Z"),
    });
    const families = addInitiative({
      name: "Families",
      pillars: ["A"],
      priority: 5,
      label: "shortlist",
      first_seen_at: new Date("2026-12-23T02:00:00Z"),
    });

    db.insert(initiativeEvents)
      .values([
        {
          initiative_id: ecosystem.id,
          kind: "stage_change",
          from_stage: "pilot",
          to_stage: "scaled",
          occurred_at: new Date("2026-12-22T05:00:00Z"),
        },
        {
          initiative_id: families.id,
          kind: "stage_change",
          from_stage: "idea",
          to_stage: "pilot",
          occurred_at: new Date("2026-12-22T06:00:00Z"),
        },
      ])
      .run();
    db.insert(queueItems)
      .values({
        week_start: "2026-12-21",
        initiative_id: families.id,
        position: 1,
        reason: "top",
        status: "pending",
      })
      .run();

    const res = await get("/api/overview?pillar=C");
    expect(res.statusCode).toBe(200);
    const body = res.json();

    expect(body.kpis.new_this_week).toBe(2);
    expect(body.top_picks.map((pick: { name: string }) => pick.name)).toEqual(["Ecosystem one", "Both"]);
    expect(body.kpis.updates_this_week).toBe(1);
    expect(body.updates.map((update: { name: string }) => update.name)).toEqual(["Ecosystem one"]);
    expect(body.kpis.to_review).toBe(1);
    expect(body.kpis.shortlisted).toBe(1);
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
      pillars: ["A"],
      country: "SG",
      stage: "pilot",
      tech_types: ["chatbots"],
      label: "shortlist",
      priority: 4,
    });
    addInitiative({
      name: "Beta",
      implementing_org: "Ministry of Health",
      summary: "Care coordination",
      pillars: ["B"],
      country: "SG",
      stage: "scaled",
      tech_types: ["genai"],
      label: null,
      priority: 3,
    });
    addInitiative({
      name: "Gamma",
      implementing_org: "NHS England",
      summary: "Youth work",
      pillars: ["C"],
      country: "GB",
      stage: "pilot",
      tech_types: ["chatbots"],
      label: "file",
      priority: 2,
    });
    addInitiative({
      name: "Delta",
      implementing_org: "Agency X",
      summary: "Other",
      pillars: ["A", "C"],
      country: "GB",
      stage: "idea",
      tech_types: ["genai"],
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
    expect(await names("?pillar=A")).toEqual(["Alpha", "Delta"]);
    expect(await names("?country=SG")).toEqual(["Alpha", "Beta"]);
    expect(await names("?stage=pilot")).toEqual(["Alpha", "Gamma"]);
    expect(await names("?tech=chatbots")).toEqual(["Alpha", "Gamma"]);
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
      .values({ name: "SG News", url: "https://example.com/feed", country: "SG", language: "en", tier: 1 })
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
      pillars: ["A"],
      areas: ["early_childhood"],
      professional_tasks: ["case_management"],
      ecosystem_mechanisms: ["grants_funds"],
      tech_types: ["chatbots"],
      partners: ["Partner A"],
      vendors: ["Vendor B"],
      funders: ["Funder C"],
      risks: ["privacy"],
      stage: "pilot",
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
          data: { supporting_quotes: { initiative_name: "quote one", stage: "quote stage" } },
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
          kind: "stage_change",
          from_stage: "idea",
          to_stage: "pilot",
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
      quotes: { initiative_name: "quote one", stage: "quote stage" },
      has_snapshot: true,
    });
    expect(body.timeline.map((event: { kind: string }) => event.kind)).toEqual([
      "first_seen",
      "stage_change",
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
    expect(body.professional_tasks).toEqual(["case_management"]);
  });

  it("returns 404 for a missing initiative", async () => {
    const res = await get("/api/initiatives/9999");
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ detail: "Initiative not found" });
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
