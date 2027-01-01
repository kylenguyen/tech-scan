import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "../src/db/index.ts";
import { initiatives, queueItems, type NewInitiative } from "../src/db/schema.ts";
import { buildQueue, weekStartFor, weekStartUtc } from "../src/queue.ts";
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

  const WEEK = "2026-12-21";

  function add(db: Db, count: number, values: Partial<NewInitiative> = {}) {
    return insertInitiatives(
      db,
      Array.from({ length: count }, (_, i) => ({ name: `i${i}`, priority: 3 + i / 10, suggested_label: "file", ...values })),
    );
  }

  it("takes the highest priorities first", () => {
    const db = testDb();
    const rows = add(db, 10);
    expect(buildQueue(db, WEEK, 4)).toBe(4);
    const items = weekItems(db, WEEK);
    expect(items.map((item) => item.initiative_id)).toEqual(rows.slice(-4).reverse().map((row) => row.id));
    expect(items.map((item) => item.position)).toEqual([1, 2, 3, 4]);
  });

  it("leaves out weak, known, labelled and unscored technologies", () => {
    const db = testDb();
    add(db, 2, { suggested_label: "not_relevant" });
    add(db, 2, { suggested_label: "known_in_sg" });
    add(db, 2, { label: "file" });
    add(db, 2, { priority: null, suggested_label: null });
    const [kept] = add(db, 1, { suggested_label: "shortlist" });
    expect(buildQueue(db, WEEK, 25)).toBe(1);
    expect(weekItems(db, WEEK)[0].initiative_id).toBe(kept.id);
  });

  it("adds later finds until the week is full", () => {
    const db = testDb();
    add(db, 3);
    expect(buildQueue(db, WEEK, 5)).toBe(3);
    expect(buildQueue(db, WEEK, 5)).toBe(0);
    db.update(queueItems).set({ status: "done" }).run();
    add(db, 4);
    expect(buildQueue(db, WEEK, 5)).toBe(2);
    expect(buildQueue(db, WEEK, 5)).toBe(0);
    expect(weekItems(db, WEEK).map((item) => item.position)).toEqual([1, 2, 3, 4, 5]);
  });

  it("does not repeat an item in a later week", () => {
    const db = testDb();
    add(db, 3);
    buildQueue(db, WEEK, 2);
    expect(buildQueue(db, "2026-12-28", 5)).toBe(1);
  });

  it("rebuilds pending items and keeps done ones", () => {
    const db = testDb();
    add(db, 5);
    buildQueue(db, WEEK, 5);
    const done = weekItems(db, WEEK).filter((item) => item.position === 1 || item.position === 4);
    for (const item of done) db.update(queueItems).set({ status: "done" }).where(eq(queueItems.id, item.id)).run();
    const [better] = add(db, 1, { priority: 5 });

    expect(buildQueue(db, WEEK, 5, true)).toBe(3);
    const rebuilt = weekItems(db, WEEK);
    expect(rebuilt.filter((item) => item.status === "done").map((item) => item.id)).toEqual(done.map((item) => item.id));
    const pending = rebuilt.filter((item) => item.status === "pending");
    expect(pending.map((item) => item.position)).toEqual([5, 6, 7]);
    expect(pending[0].initiative_id).toBe(better.id);
  });
});
