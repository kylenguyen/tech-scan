import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { queries, sources } from "../src/db/schema.ts";
import { DEFAULT_QUERIES, DEFAULT_SOURCES, KNOWN_TOOLS, loadSeed } from "../src/seed/loader.ts";
import { InputError } from "../src/util.ts";
import { tempDir, testDb } from "./helpers.ts";

describe("seed loader", () => {
  it("loads the default seed", () => {
    const db = testDb();
    expect(loadSeed(db)).toEqual({ sources: 16, queries: 40, disabled: 0 });
    expect(db.select().from(sources).all()).toHaveLength(16);
    expect(db.select().from(queries).all()).toHaveLength(40);
  });

  it("is idempotent", () => {
    const db = testDb();
    loadSeed(db);
    loadSeed(db);
    expect(db.select().from(sources).all()).toHaveLength(16);
    expect(db.select().from(queries).all()).toHaveLength(40);
  });

  it("updates existing rows", () => {
    const db = testDb();
    loadSeed(db);
    const existing = db.select().from(sources).where(eq(sources.url, "https://abilitynet.org.uk/rss.xml")).get();
    expect(existing).toBeDefined();
    db.update(sources).set({ etag: "v1" }).where(eq(sources.url, "https://abilitynet.org.uk/rss.xml")).run();
    const dir = tempDir();
    const path = join(dir, "sources.yaml");
    writeFileSync(
      path,
      `- {name: "Renamed", url: "https://abilitynet.org.uk/rss.xml", country: GB, language: en}\n`,
    );
    const result = loadSeed(db, path);
    expect(result.sources).toBe(1);
    const updated = db.select().from(sources).where(eq(sources.url, "https://abilitynet.org.uk/rss.xml")).get();
    expect(updated?.name).toBe("Renamed");
    expect(updated?.etag).toBe("v1");
  });

  it("switches off what is no longer listed, and on again when it returns", () => {
    const db = testDb();
    loadSeed(db);
    const path = join(tempDir(), "sources.yaml");
    writeFileSync(path, `- {name: "AbilityNet", url: "https://abilitynet.org.uk/rss.xml", country: GB, language: en}\n`);
    expect(loadSeed(db, path).disabled).toBe(15);
    const on = () => db.select().from(sources).where(eq(sources.enabled, true)).all();
    expect(on().map((row) => row.name)).toEqual(["AbilityNet"]);
    expect(loadSeed(db).disabled).toBe(0);
    expect(on()).toHaveLength(16);
  });

  it("lists the tools already used in Singapore", () => {
    expect(KNOWN_TOOLS.map((tool) => tool.name)).toContain("Scribe");
    expect(KNOWN_TOOLS.every((tool) => tool.source_url.startsWith("https://www.msf.gov.sg/"))).toBe(true);
  });

  it("rejects an invalid entry", () => {
    const db = testDb();
    const dir = tempDir();
    const path = join(dir, "sources.yaml");
    writeFileSync(
      path,
      `- {name: "Bad", url: "https://example.com/feed/", country: GB, language: xx}\n`,
    );
    expect(() => loadSeed(db, path)).toThrow(InputError);
    expect(() => loadSeed(db, path)).toThrow(/^Invalid seed entry 0 in sources\.yaml/);
    expect(db.select().from(sources).all()).toHaveLength(0);
  });

  it("ships valid seed files", () => {
    const sourceRows = YAML.parse(readFileSync(DEFAULT_SOURCES, "utf8")) as Array<{
      url: string;
    }>;
    const queryRows = YAML.parse(readFileSync(DEFAULT_QUERIES, "utf8")) as Array<{ text: string }>;
    expect(sourceRows.every((s) => s.url.startsWith("https://"))).toBe(true);
    expect(new Set(sourceRows.map((s) => s.url)).size).toBe(sourceRows.length);
    expect(new Set(queryRows.map((q) => q.text)).size).toBe(queryRows.length);
  });
});
