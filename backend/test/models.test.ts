import { describe, expect, it } from "vitest";
import { like, sql } from "drizzle-orm";
import { initDb } from "../src/db/index.ts";
import { documents, initiatives, queueItems } from "../src/db/schema.ts";
import { LABEL_KEYS, LABELS, READINESS, codes } from "../src/taxonomy.ts";
import { testDb } from "./helpers.ts";

describe("models", () => {
  it("creates every table", () => {
    const db = testDb();
    const names = db
      .all<{ name: string }>(
        sql`select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name != '__drizzle_migrations' order by name`,
      )
      .map((row) => row.name);
    expect(names).toEqual([
      "documents",
      "extractions",
      "feeds",
      "initiative_events",
      "initiatives",
      "labels",
      "list_entries",
      "llm_calls",
      "publications",
      "publishers",
      "queries",
      "queue_items",
      "runs",
      "sessions",
      "sources",
      "technologies",
      "users",
    ]);
  });

  it("is safe to migrate twice", () => {
    const db = testDb();
    expect(() => initDb(db)).not.toThrow();
  });

  it("fills initiative defaults", () => {
    const db = testDb();
    const row = db.insert(initiatives).values({ name: "X" }).returning().get();
    expect(row.tech_areas).toEqual([]);
    expect(row.scores).toEqual({});
    expect(row.checklist).toEqual([]);
    expect(row.needs_scoring).toBe(true);
    expect(row.first_seen_at).toBeInstanceOf(Date);
    expect(row.label).toBeNull();
  });

  it("rejects a duplicate document URL", () => {
    const db = testDb();
    db.insert(documents).values({ url: "https://a.org/x" }).run();
    let error: unknown;
    try {
      db.insert(documents).values({ url: "https://a.org/x" }).run();
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({ code: "SQLITE_CONSTRAINT_UNIQUE" });
  });

  it("rejects a second queue item for the same week and initiative", () => {
    const db = testDb();
    const initiative = db.insert(initiatives).values({ name: "X" }).returning().get();
    db.insert(queueItems)
      .values({ week_start: "2026-01-05", initiative_id: initiative.id, position: 1 })
      .run();
    let error: unknown;
    try {
      db.insert(queueItems)
        .values({ week_start: "2026-01-05", initiative_id: initiative.id, position: 2 })
        .run();
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({ code: "SQLITE_CONSTRAINT_UNIQUE" });
  });

  it("filters JSON lists with like", () => {
    const db = testDb();
    db.insert(initiatives)
      .values([
        { name: "first", problems: ["scams", "early_needs"] },
        { name: "second", problems: ["family_violence"] },
      ])
      .run();
    const rows = db
      .select({ name: initiatives.name })
      .from(initiatives)
      .where(like(initiatives.problems, '%"early_needs"%'))
      .all();
    expect(rows.map((row) => row.name)).toEqual(["first"]);
  });

  it("lists codes in order", () => {
    expect(codes(READINESS)).toEqual(["prototype", "tested", "on_market", "in_use"]);
    expect(Object.keys(LABEL_KEYS)).toEqual(Object.keys(LABELS));
  });
});
