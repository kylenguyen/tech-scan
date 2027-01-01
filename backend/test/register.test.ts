import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { feeds, publishers, technologies } from "../src/db/schema.ts";
import { loadRegister } from "../src/seed/register.ts";
import { InputError, technologyKey } from "../src/util.ts";
import { tempDir, testDb } from "./helpers.ts";

function writeRegister(
  publisherData: unknown,
  technologyData: unknown = { technologies: [], not_followed: [] },
): { publishers: string; technologies: string } {
  const dir = tempDir();
  const publisherPath = join(dir, "publishers.yaml");
  const technologyPath = join(dir, "technologies.yaml");
  writeFileSync(publisherPath, YAML.stringify(publisherData));
  writeFileSync(technologyPath, YAML.stringify(technologyData));
  return { publishers: publisherPath, technologies: technologyPath };
}

function publisher(name: string, base: string) {
  return {
    name,
    homepage: `${base}/`,
    type: "government",
    country: "US",
    language: "en",
    feeds: [{ kind: "feed", url: `${base}/feed.xml` }],
  };
}

describe("register loader", () => {
  it("loads the approved register", () => {
    const db = testDb();
    expect(loadRegister(db)).toEqual({ publishers: 134, feeds: 182, technologies: 51, disabled: 0 });
    expect(loadRegister(db)).toEqual({ publishers: 134, feeds: 182, technologies: 51, disabled: 0 });
  });

  it("switches off what is no longer listed", () => {
    const db = testDb();
    const two = writeRegister([
      publisher("Alpha", "https://alpha.example"),
      publisher("Beta", "https://beta.example"),
    ]);
    expect(loadRegister(db, two)).toEqual({ publishers: 2, feeds: 2, technologies: 0, disabled: 0 });
    const one = writeRegister([publisher("Alpha", "https://alpha.example")]);
    expect(loadRegister(db, one)).toEqual({ publishers: 1, feeds: 1, technologies: 0, disabled: 2 });
    expect(db.select().from(publishers).where(eq(publishers.name, "Beta")).get()?.enabled).toBe(false);
    expect(db.select().from(feeds).where(eq(feeds.url, "https://beta.example/feed.xml")).get()?.enabled).toBe(false);
  });

  it("keeps reading state when a feed is loaded again", () => {
    const db = testDb();
    const paths = writeRegister([publisher("Alpha", "https://alpha.example")]);
    loadRegister(db, paths);
    const polled = new Date("2026-12-01T10:00:00Z");
    db.update(feeds)
      .set({ etag: "v1", last_polled_at: polled })
      .where(eq(feeds.url, "https://alpha.example/feed.xml"))
      .run();
    loadRegister(db, paths);
    const feed = db.select().from(feeds).where(eq(feeds.url, "https://alpha.example/feed.xml")).get()!;
    expect(feed.etag).toBe("v1");
    expect(feed.last_polled_at?.getTime()).toBe(polled.getTime());
  });

  it("stops following a technology", () => {
    const db = testDb();
    const insert = (name: string) =>
      db
        .insert(technologies)
        .values({
          name,
          name_key: technologyKey(name),
          field: "quantum",
          stage: "lab",
          origin: "scan",
          enabled: true,
        })
        .run();
    insert("Quantum network");
    insert("Neuromorphic chip");
    const paths = writeRegister([], { technologies: [], not_followed: ["Quantum networks"] });
    expect(loadRegister(db, paths)).toEqual({ publishers: 0, feeds: 0, technologies: 0, disabled: 1 });
    expect(
      db.select().from(technologies).where(eq(technologies.name, "Quantum network")).get()?.enabled,
    ).toBe(false);
    expect(
      db.select().from(technologies).where(eq(technologies.name, "Neuromorphic chip")).get()?.enabled,
    ).toBe(true);
  });

  it("rejects a page without links", () => {
    const db = testDb();
    const paths = writeRegister([
      {
        name: "Alpha",
        homepage: "https://alpha.example/",
        type: "government",
        country: "US",
        language: "en",
        feeds: [{ kind: "page", url: "https://alpha.example/news" }],
      },
    ]);
    expect(() => loadRegister(db, paths)).toThrow(InputError);
    expect(() => loadRegister(db, paths)).toThrow(/^Invalid publisher 0 in publishers\.yaml: .*links/);
    expect(db.select().from(publishers).all()).toHaveLength(0);
  });

  it("rejects a name listed twice", () => {
    const db = testDb();
    const paths = writeRegister([
      publisher("NIST", "https://nist.example"),
      publisher("NIST", "https://nist-two.example"),
    ]);
    expect(() => loadRegister(db, paths)).toThrow(InputError);
    expect(() => loadRegister(db, paths)).toThrow(/^Listed twice in publishers\.yaml: NIST$/);
  });
});
