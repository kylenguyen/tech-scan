import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { queries, sources } from "../src/db/schema.ts";
import { DEFAULT_QUERIES, DEFAULT_SOURCES, loadSeed } from "../src/seed/loader.ts";
import { InputError } from "../src/util.ts";
import { tempDir, testDb } from "./helpers.ts";

describe("seed loader", () => {
  it("loads the default seed", () => {
    const db = testDb();
    expect(loadSeed(db)).toEqual({ sources: 50, queries: 71 });
    expect(db.select().from(sources).all()).toHaveLength(50);
    expect(db.select().from(queries).all()).toHaveLength(71);
  });

  it("is idempotent", () => {
    const db = testDb();
    loadSeed(db);
    loadSeed(db);
    expect(db.select().from(sources).all()).toHaveLength(50);
    expect(db.select().from(queries).all()).toHaveLength(71);
  });

  it("updates existing rows", () => {
    const db = testDb();
    loadSeed(db);
    const existing = db.select().from(sources).where(eq(sources.url, "https://gds.blog.gov.uk/feed/")).get();
    expect(existing).toBeDefined();
    db.update(sources).set({ etag: "v1" }).where(eq(sources.url, "https://gds.blog.gov.uk/feed/")).run();
    const dir = tempDir();
    const path = join(dir, "sources.yaml");
    writeFileSync(
      path,
      `- {name: "Renamed", url: "https://gds.blog.gov.uk/feed/", kind: rss, country: GB, language: en, tier: 2, pillars: [A]}\n`,
    );
    const result = loadSeed(db, path);
    expect(result.sources).toBe(1);
    const updated = db.select().from(sources).where(eq(sources.url, "https://gds.blog.gov.uk/feed/")).get();
    expect(updated?.name).toBe("Renamed");
    expect(updated?.etag).toBe("v1");
  });

  it("rejects an invalid entry", () => {
    const db = testDb();
    const dir = tempDir();
    const path = join(dir, "sources.yaml");
    writeFileSync(
      path,
      `- {name: "Bad", url: "https://example.com/feed/", kind: rss, country: GB, language: en, tier: x, pillars: [A]}\n`,
    );
    expect(() => loadSeed(db, path)).toThrow(InputError);
    expect(() => loadSeed(db, path)).toThrow(/^Invalid seed entry 0 in sources\.yaml/);
    expect(db.select().from(sources).all()).toHaveLength(0);
  });

  it("ships valid seed files", () => {
    const sourceRows = YAML.parse(readFileSync(DEFAULT_SOURCES, "utf8")) as Array<{
      kind: string;
      url: string;
    }>;
    const queryRows = YAML.parse(readFileSync(DEFAULT_QUERIES, "utf8")) as Array<{ text: string }>;
    expect(sourceRows.every((s) => s.kind === "rss" && s.url.startsWith("https://"))).toBe(true);
    expect(new Set(sourceRows.map((s) => s.url)).size).toBe(sourceRows.length);
    expect(new Set(queryRows.map((q) => q.text)).size).toBe(queryRows.length);
  });
});
