import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "../src/db/index.ts";
import { initiatives, queueItems, type NewInitiative } from "../src/db/schema.ts";
import { buildQueue, weekStartFor, weekStartUtc } from "../src/queue.ts";
import { seededRandom } from "../src/util.ts";
import { testDb } from "./helpers.ts";

function insertInitiatives(db: Db, rows: NewInitiative[]) {
  return db.insert(initiatives).values(rows).returning().all();
}

function weekItems(db: Db, weekStart: string) {
  return db
    .select()
    .from(queueItems)
    .where(eq(queueItems.week_start, weekStart))
    .orderBy(queueItems.position)
    .all();
}

describe("queue", () => {
  it("finds the local Monday", () => {
    expect(weekStartFor(new Date("2026-12-20T17:00:00Z"), "Asia/Singapore")).toBe("2026-12-21");
    expect(weekStartFor(new Date("2026-12-20T15:00:00Z"), "Asia/Singapore")).toBe("2026-12-14");
  });

  it("converts the week start to UTC", () => {
    expect(weekStartUtc("2026-12-21", "Asia/Singapore").toISOString()).toBe("2026-12-20T16:00:00.000Z");
  });

  it("mixes top, uncertain and explore", () => {
    const db = testDb();
    const rows: NewInitiative[] = [];
    for (let i = 1; i <= 60; i++) {
      let priority: number;
      let confidence: number;
      if (i <= 25) {
        priority = 10 + i;
        confidence = i <= 5 ? 0.01 * i : 0.9;
      } else if (i <= 45) {
        priority = 5 + (i - 26) * 0.1;
        confidence = 0.2 + (i - 26) * 0.02;
      } else {
        priority = 1 + (i - 46) * 0.1;
        confidence = 0.95;
      }
      rows.push({
        name: `i${i}`,
        priority,
        suggested_label: "shortlist",
        suggested_confidence: confidence,
        first_seen_at: new Date("2026-01-01T00:00:00Z"),
      });
    }
    const inserted = insertInitiatives(db, rows);
    const priorityById = new Map(inserted.map((row) => [row.id, row.priority ?? 0]));

    const created = buildQueue(db, "2026-12-21", 35, seededRandom(1));
    expect(created).toBe(35);

    const items = weekItems(db, "2026-12-21");
    expect(items.map((item) => item.position)).toEqual(Array.from({ length: 35 }, (_, i) => i + 1));
    expect(items.filter((item) => item.reason === "top")).toHaveLength(21);
    expect(items.filter((item) => item.reason === "uncertain")).toHaveLength(9);
    expect(items.filter((item) => item.reason === "explore")).toHaveLength(5);

    const topItems = items.slice(0, 21);
    expect(topItems.every((item) => item.reason === "top")).toBe(true);
    const expectedTopIds = inserted
      .slice(0, 25)
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || b.id - a.id)
      .slice(0, 21)
      .map((row) => row.id);
    expect(topItems.map((item) => item.initiative_id)).toEqual(expectedTopIds);
    const topPriorities = topItems.map((item) => priorityById.get(item.initiative_id) ?? 0);
    expect(topPriorities).toEqual([...topPriorities].sort((a, b) => b - a));

    const uncertainItems = items.slice(21, 30);
    expect(uncertainItems.map((item) => item.initiative_id)).toEqual(
      inserted.slice(0, 4).map((row) => row.id).concat(inserted.slice(25, 30).map((row) => row.id)),
    );

    const exploreItems = items.slice(30);
    expect(exploreItems.every((item) => item.reason === "explore")).toBe(true);
    expect(
      exploreItems.every((item) => (priorityById.get(item.initiative_id) ?? Number.POSITIVE_INFINITY) < 3),
    ).toBe(true);
  });

  it("excludes ineligible initiatives", () => {
    const db = testDb();
    const inserted = insertInitiatives(db, [
      { name: "ok", priority: 4, suggested_label: "shortlist", suggested_confidence: 0.5 },
      { name: "labelled", priority: 5, suggested_label: "shortlist", suggested_confidence: 0.5, label: "shortlist" },
      { name: "unscored", suggested_label: "shortlist", suggested_confidence: 0.5 },
      { name: "known", priority: 5, suggested_label: "known_in_sg", suggested_confidence: 0.5 },
      { name: "previous", priority: 5, suggested_label: "shortlist", suggested_confidence: 0.5 },
    ]);
    const byName = new Map(inserted.map((row) => [row.name, row.id]));
    const previousId = byName.get("previous")!;
    db.insert(queueItems)
      .values({ week_start: "2026-12-14", initiative_id: previousId, position: 1, reason: "top" })
      .run();

    const created = buildQueue(db, "2026-12-21", 5, seededRandom(1));
    expect(created).toBe(1);
    const items = weekItems(db, "2026-12-21");
    expect(items.map((item) => item.initiative_id)).toEqual([byName.get("ok")!]);
    expect(weekItems(db, "2026-12-14")).toHaveLength(1);
  });

  it("fills short groups from top", () => {
    const db = testDb();
    const rows: NewInitiative[] = [];
    for (let i = 1; i <= 10; i++) {
      rows.push({
        name: `i${i}`,
        priority: 3 + i,
        suggested_label: "shortlist",
        suggested_confidence: 0.5,
        first_seen_at: new Date("2026-01-01T00:00:00Z"),
      });
    }
    insertInitiatives(db, rows);

    const created = buildQueue(db, "2026-12-21", 35, seededRandom(1));
    expect(created).toBe(10);
    const items = weekItems(db, "2026-12-21");
    expect(items).toHaveLength(10);
    expect(items.some((item) => item.reason === "explore")).toBe(false);
  });

  it("leaves a filled week alone", () => {
    const db = testDb();
    const rows: NewInitiative[] = [];
    for (let i = 1; i <= 10; i++) {
      rows.push({
        name: `i${i}`,
        priority: 3 + i,
        suggested_label: "shortlist",
        suggested_confidence: 0.5,
        first_seen_at: new Date("2026-01-01T00:00:00Z"),
      });
    }
    insertInitiatives(db, rows);

    expect(buildQueue(db, "2026-12-21", 5, seededRandom(1))).toBe(5);
    expect(buildQueue(db, "2026-12-21", 5, seededRandom(2))).toBe(0);
    expect(weekItems(db, "2026-12-21")).toHaveLength(5);
  });

  it("rebuilds pending items and keeps done ones", () => {
    const db = testDb();
    const rows: NewInitiative[] = [];
    for (let i = 1; i <= 5; i++) {
      rows.push({
        name: `i${i}`,
        priority: 3 + i,
        suggested_label: "shortlist",
        suggested_confidence: 0.5,
        first_seen_at: new Date("2026-01-01T00:00:00Z"),
      });
    }
    insertInitiatives(db, rows);

    const week = "2026-12-21";
    expect(buildQueue(db, week, 5, seededRandom(1))).toBe(5);
    const initial = weekItems(db, week);
    const donePositions = [1, 4];
    const doneIds = initial
      .filter((item) => donePositions.includes(item.position))
      .map((item) => item.initiative_id);
    for (const item of initial.filter((row) => donePositions.includes(row.position))) {
      db.update(queueItems).set({ status: "done" }).where(eq(queueItems.id, item.id)).run();
    }
    const deletedPendingIds = initial
      .filter((item) => !donePositions.includes(item.position))
      .map((item) => item.initiative_id);

    const created = buildQueue(db, week, 5, seededRandom(2), true);
    expect(created).toBe(3);

    const rebuilt = weekItems(db, week);
    expect(rebuilt).toHaveLength(5);
    const done = rebuilt.filter((item) => item.status === "done");
    expect(done.map((item) => item.position)).toEqual([1, 4]);
    expect(done.map((item) => item.initiative_id).sort((a, b) => a - b)).toEqual(
      [...doneIds].sort((a, b) => a - b),
    );
    const pending = rebuilt.filter((item) => item.status === "pending");
    expect(pending.map((item) => item.position)).toEqual([5, 6, 7]);
    expect(pending.map((item) => item.initiative_id).sort((a, b) => a - b)).toEqual(
      [...deletedPendingIds].sort((a, b) => a - b),
    );
  });

  it("explores deterministically with a seed", () => {
    const rows: NewInitiative[] = [];
    for (let i = 1; i <= 12; i++) {
      rows.push({
        name: `i${i}`,
        priority: 10 + i,
        suggested_label: "shortlist",
        suggested_confidence: 0.9,
        first_seen_at: new Date("2026-01-01T00:00:00Z"),
      });
    }
    for (let i = 13; i <= 16; i++) {
      rows.push({
        name: `i${i}`,
        priority: 4,
        suggested_label: "shortlist",
        suggested_confidence: 0.1 * (i - 12),
        first_seen_at: new Date("2026-01-01T00:00:00Z"),
      });
    }
    for (let i = 17; i <= 20; i++) {
      rows.push({
        name: `i${i}`,
        priority: 1 + (i - 17) * 0.1,
        suggested_label: "shortlist",
        suggested_confidence: 0.95,
        first_seen_at: new Date("2026-01-01T00:00:00Z"),
      });
    }

    const dbA = testDb();
    const dbB = testDb();
    insertInitiatives(dbA, rows);
    insertInitiatives(dbB, rows);
    const week = "2026-12-21";
    expect(buildQueue(dbA, week, 10, seededRandom(1))).toBe(10);
    expect(buildQueue(dbB, week, 10, seededRandom(1))).toBe(10);

    const exploreA = weekItems(dbA, week).filter((item) => item.reason === "explore");
    const exploreB = weekItems(dbB, week).filter((item) => item.reason === "explore");
    expect(exploreA).toHaveLength(1);
    expect(exploreA.map((item) => item.initiative_id)).toEqual(exploreB.map((item) => item.initiative_id));
  });
});
