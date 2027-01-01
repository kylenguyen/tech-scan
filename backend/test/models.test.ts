import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { initDb } from "../src/db/index.ts";
import { STAGES, codes } from "../src/taxonomy.ts";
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
      "feeds",
      "list_entries",
      "llm_calls",
      "publications",
      "publishers",
      "runs",
      "sessions",
      "technologies",
      "users",
    ]);
  });

  it("is safe to migrate twice", () => {
    const db = testDb();
    expect(() => initDb(db)).not.toThrow();
  });

  it("lists codes in order", () => {
    expect(codes(STAGES)).toEqual(["lab", "prototype", "trial", "early_use", "standard"]);
  });
});
