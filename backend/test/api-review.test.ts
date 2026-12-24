import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { createApp } from "../src/api/app.ts";
import { createSession, createUser } from "../src/auth.ts";
import type { Settings } from "../src/config.ts";
import type { Db } from "../src/db/index.ts";
import { initiatives, labels, queueItems } from "../src/db/schema.ts";
import { testDb, testSettings } from "./helpers.ts";

const PASSWORD = "longenough1";
const NOW = new Date("2026-01-15T10:00:00Z");
const WEEK = "2026-01-12";
const LAST_WEEK = "2026-01-05";

describe("api review", () => {
  let db: Db;
  let settings: Settings;
  let now: Date;
  let app: FastifyInstance;
  let token: string;
  let viewerToken: string;

  beforeEach(async () => {
    db = testDb();
    settings = testSettings();
    now = new Date(NOW.getTime());
    const reviewer = createUser(db, "kyle", PASSWORD, "reviewer");
    const viewer = createUser(db, "vera", PASSWORD, "viewer");
    token = createSession(db, reviewer, 30, now);
    viewerToken = createSession(db, viewer, 30, now);
    app = await createApp(settings, db, () => now);
  });

  afterEach(async () => {
    await app.close();
  });

  function addInitiative(name: string, extra: Partial<typeof initiatives.$inferInsert> = {}) {
    return db.insert(initiatives).values({ name, ...extra }).returning().get();
  }

  function addQueueItem(initiativeId: number, position: number, week = WEEK, status = "pending") {
    return db
      .insert(queueItems)
      .values({ week_start: week, initiative_id: initiativeId, position, reason: "top", status })
      .returning()
      .get();
  }

  async function getQueue() {
    return app.inject({ method: "GET", url: "/api/review/queue", cookies: { ts_session: token } });
  }

  async function postLabel(id: number, payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: `/api/initiatives/${id}/label`,
      cookies: { ts_session: token },
      payload,
    });
  }

  async function deleteLabel(id: number) {
    return app.inject({
      method: "DELETE",
      url: `/api/initiatives/${id}/label`,
      cookies: { ts_session: token },
    });
  }

  it("returns the queue", async () => {
    const a = addInitiative("Alpha");
    const b = addInitiative("Beta");
    const c = addInitiative("Gamma");
    addQueueItem(a.id, 1);
    addQueueItem(b.id, 2, WEEK, "done");
    addQueueItem(c.id, 3);

    const res = await getQueue();
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.week_start).toBe(WEEK);
    expect(body.total).toBe(3);
    expect(body.done).toBe(1);
    expect(body.minutes_left).toBe(3);
    expect(body.items.map((item: { initiative: { name: string } }) => item.initiative.name)).toEqual([
      "Alpha",
      "Beta",
      "Gamma",
    ]);
    expect(body.items.map((item: { position: number }) => item.position)).toEqual([1, 2, 3]);
  });

  it("hides other weeks", async () => {
    const old = addInitiative("Old");
    const current = addInitiative("Current");
    addQueueItem(old.id, 1, LAST_WEEK);
    addQueueItem(current.id, 1);

    const res = await getQueue();
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.week_start).toBe(WEEK);
    expect(body.total).toBe(1);
    expect(body.items.map((item: { initiative: { name: string } }) => item.initiative.name)).toEqual(["Current"]);
  });

  it("labels and marks done", async () => {
    const initiative = addInitiative("Alpha", { suggested_label: "file" });
    const item = addQueueItem(initiative.id, 1);

    const res = await postLabel(initiative.id, { label: "shortlist" });
    expect(res.statusCode).toBe(200);
    expect(res.json().label).toBe("shortlist");

    const rows = db.select().from(labels).where(eq(labels.initiative_id, initiative.id)).all();
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe("shortlist");
    expect(rows[0].suggested_label).toBe("file");
    expect(rows[0].user_id).toBe(1);

    const updatedItem = db.select().from(queueItems).where(eq(queueItems.id, item.id)).get();
    expect(updatedItem?.status).toBe("done");
  });

  it("stores reason and note", async () => {
    const initiative = addInitiative("Alpha");
    const res = await postLabel(initiative.id, {
      label: "file",
      reason_code: "poor_fit_sg",
      note: "Check PDPA angle",
    });
    expect(res.statusCode).toBe(200);

    const row = db.select().from(labels).where(eq(labels.initiative_id, initiative.id)).get();
    expect(row?.reason_code).toBe("poor_fit_sg");
    expect(row?.note).toBe("Check PDPA angle");
  });

  it("validates labels", async () => {
    const initiative = addInitiative("Alpha");

    const badLabel = await postLabel(initiative.id, { label: "maybe" });
    expect(badLabel.statusCode).toBe(422);

    const badReason = await postLabel(initiative.id, { label: "file", reason_code: "nope" });
    expect(badReason.statusCode).toBe(422);

    const unknown = await postLabel(9999, { label: "file" });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toEqual({ detail: "Initiative not found" });
  });

  it("refuses viewers", async () => {
    const initiative = addInitiative("Alpha");

    const post = await app.inject({
      method: "POST",
      url: `/api/initiatives/${initiative.id}/label`,
      cookies: { ts_session: viewerToken },
      payload: { label: "file" },
    });
    expect(post.statusCode).toBe(403);
    expect(post.json()).toEqual({ detail: "Reviewer role required" });

    const del = await app.inject({
      method: "DELETE",
      url: `/api/initiatives/${initiative.id}/label`,
      cookies: { ts_session: viewerToken },
    });
    expect(del.statusCode).toBe(403);
    expect(del.json()).toEqual({ detail: "Reviewer role required" });
  });

  it("undoes to the previous label", async () => {
    const initiative = addInitiative("Alpha");
    const item = addQueueItem(initiative.id, 1);

    expect((await postLabel(initiative.id, { label: "file" })).statusCode).toBe(200);
    now = new Date(NOW.getTime() + 60_000);
    expect((await postLabel(initiative.id, { label: "shortlist" })).statusCode).toBe(200);

    const res = await deleteLabel(initiative.id);
    expect(res.statusCode).toBe(200);
    expect(res.json().label).toBe("file");

    const rows = db.select().from(labels).where(eq(labels.initiative_id, initiative.id)).all();
    expect(rows.map((row) => row.label)).toEqual(["file"]);

    const updatedItem = db.select().from(queueItems).where(eq(queueItems.id, item.id)).get();
    expect(updatedItem?.status).toBe("done");
  });

  it("undoes to none and reopens", async () => {
    const initiative = addInitiative("Alpha");
    const item = addQueueItem(initiative.id, 1);

    expect((await postLabel(initiative.id, { label: "file" })).statusCode).toBe(200);

    const res = await deleteLabel(initiative.id);
    expect(res.statusCode).toBe(200);
    expect(res.json().label).toBeNull();

    const updated = db.select().from(initiatives).where(eq(initiatives.id, initiative.id)).get();
    expect(updated?.label).toBeNull();
    expect(updated?.labelled_at).toBeNull();

    const updatedItem = db.select().from(queueItems).where(eq(queueItems.id, item.id)).get();
    expect(updatedItem?.status).toBe("pending");
  });

  it("refuses undo without a label", async () => {
    const initiative = addInitiative("Alpha");
    const res = await deleteLabel(initiative.id);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ detail: "No label to undo" });
  });
});
