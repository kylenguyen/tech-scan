import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import { listEntries, publications, technologies } from "../src/db/schema.ts";
import { chooseList, loadCandidates, type Candidate } from "../src/select.ts";
import { technologyKey } from "../src/util.ts";
import { testDb } from "./helpers.ts";

let nextPublication = 0;

function addPublication(db: Db, overrides: Partial<typeof publications.$inferInsert> = {}) {
  nextPublication += 1;
  return db
    .insert(publications)
    .values({
      url: `https://example.com/select-${nextPublication}`,
      publisher_name: "Example Press",
      publisher_type: "university",
      title: "A new technology",
      title_key: `a new technology ${nextPublication}`,
      summary: "A short summary of the publication.",
      status: "sorted",
      field: "quantum",
      score: 60,
      published_at: new Date("2026-12-10T00:00:00Z"),
      date_kind: "published",
      ...overrides,
    })
    .returning()
    .get();
}

function addTechnology(db: Db, overrides: Partial<typeof technologies.$inferInsert> = {}) {
  nextPublication += 1;
  const name = overrides.name ?? `Technology ${nextPublication}`;
  return db
    .insert(technologies)
    .values({
      name,
      name_key: technologyKey(name),
      field: overrides.field ?? "quantum",
      stage: "lab",
      origin: "register",
      ...overrides,
    })
    .returning()
    .get();
}

function candidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    id: 1,
    field: "quantum",
    technology: "quantum sensor",
    score: 70,
    source_points: 10,
    published_at: new Date("2026-12-01T00:00:00Z"),
    check_passed: null,
    ...overrides,
  };
}

describe("chooseList", () => {
  it("takes the best of each field first", () => {
    const list = chooseList([
      candidate({ id: 1, field: "quantum", technology: "a", score: 90 }),
      candidate({ id: 2, field: "quantum", technology: "b", score: 88 }),
      candidate({ id: 3, field: "quantum", technology: "c", score: 86 }),
      candidate({ id: 4, field: "robotics", technology: "d", score: 55 }),
    ]);

    expect(list.map((item) => item.score)).toEqual([90, 88, 55]);
  });

  it("lists one publication for a technology", () => {
    const list = chooseList([
      candidate({ id: 1, field: "quantum", technology: "shared", score: 90 }),
      candidate({ id: 2, field: "robotics", technology: "shared", score: 88 }),
      candidate({ id: 3, field: "ai", technology: "other", score: 80 }),
    ]);

    expect(list.map((item) => item.id)).toEqual([1, 3]);
  });

  it("stops at ten", () => {
    const candidates: Candidate[] = [];
    for (let i = 0; i < 24; i++) {
      const fieldIndex = i % 8;
      candidates.push(
        candidate({
          id: i + 1,
          field: `field-${fieldIndex}`,
          technology: `technology-${i}`,
          score: 100 - i,
        }),
      );
    }

    const list = chooseList(candidates);

    expect(list).toHaveLength(10);
    expect(new Set(list.map((item) => item.field)).size).toBe(8);
  });

  it("breaks ties by source, date, then id", () => {
    const list = chooseList([
      candidate({
        id: 1,
        field: "a",
        technology: "ta",
        score: 70,
        source_points: 5,
        published_at: new Date("2026-01-05T00:00:00Z"),
      }),
      candidate({
        id: 2,
        field: "b",
        technology: "tb",
        score: 70,
        source_points: 10,
        published_at: new Date("2026-01-03T00:00:00Z"),
      }),
      candidate({
        id: 4,
        field: "c",
        technology: "tc",
        score: 70,
        source_points: 10,
        published_at: new Date("2026-01-04T00:00:00Z"),
      }),
      candidate({
        id: 3,
        field: "d",
        technology: "td",
        score: 70,
        source_points: 10,
        published_at: new Date("2026-01-04T00:00:00Z"),
      }),
    ]);

    expect(list.map((item) => item.id)).toEqual([3, 4, 2, 1]);
  });
});

describe("loadCandidates", () => {
  it("loads only publications that can be listed", () => {
    const db = testDb();
    const now = new Date("2026-12-15T12:00:00Z");
    const enabled = addTechnology(db);

    const good = addPublication(db, {
      field: "quantum",
      score: 60,
      technology_id: enabled.id,
      published_at: new Date("2026-12-10T00:00:00Z"),
      check_passed: null,
    });
    addPublication(db, {
      score: 49,
      technology_id: enabled.id,
      published_at: new Date("2026-12-10T00:00:00Z"),
    });
    addPublication(db, {
      field: null,
      technology_id: enabled.id,
      published_at: new Date("2026-12-10T00:00:00Z"),
    });
    const listed = addPublication(db, {
      technology_id: enabled.id,
      published_at: new Date("2026-12-10T00:00:00Z"),
    });
    db.insert(listEntries)
      .values({ week_start: "2026-12-07", position: 1, publication_id: listed.id })
      .run();
    addPublication(db, {
      technology_id: enabled.id,
      published_at: new Date("2026-12-10T00:00:00Z"),
      check_passed: false,
    });
    const old = addPublication(db, {
      technology_id: enabled.id,
      published_at: new Date("2026-11-14T00:00:00Z"),
      check_passed: true,
    });
    const disabled = addTechnology(db, { enabled: false });
    addPublication(db, {
      technology_id: disabled.id,
      published_at: new Date("2026-12-10T00:00:00Z"),
    });
    addPublication(db, {
      technology_id: null,
      new_technology: null,
      published_at: new Date("2026-12-10T00:00:00Z"),
    });

    const thirty = loadCandidates(db, now, 30);
    expect(thirty.map((item) => item.id)).toEqual([good.id]);

    const ninety = loadCandidates(db, now, 90);
    expect(ninety.map((item) => item.id).sort((a, b) => a - b)).toEqual([good.id, old.id].sort((a, b) => a - b));
  });

  it("keeps an older original found through a recent story", () => {
    const db = testDb();
    const now = new Date("2026-12-15T12:00:00Z");
    const tech = addTechnology(db);
    const story = addPublication(db, {
      status: "new",
      score: null,
      field: null,
      published_at: new Date("2026-12-14T00:00:00Z"),
    });
    const original = addPublication(db, {
      via_id: story.id,
      technology_id: tech.id,
      published_at: new Date(now.getTime() - 200 * 86_400_000),
      discovered_at: now,
      date_kind: "found",
    });

    const list = loadCandidates(db, now, 30);

    expect(list.map((item) => item.id)).toEqual([original.id]);
  });

  it("ignores the MSF link", () => {
    const db = testDb();
    const now = new Date("2026-12-15T12:00:00Z");
    const tech = addTechnology(db, { msf_link: "none" });
    addPublication(db, {
      technology_id: tech.id,
      published_at: new Date("2026-12-10T00:00:00Z"),
    });

    const before = chooseList(loadCandidates(db, now, 30));
    db.update(technologies).set({ msf_link: "direct" }).run();
    const after = chooseList(loadCandidates(db, now, 30));

    expect(after).toEqual(before);
  });
});
