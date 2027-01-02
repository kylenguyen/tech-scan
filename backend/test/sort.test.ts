import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import { publications, technologies } from "../src/db/schema.ts";
import { FakeLLM, LLMError } from "../src/llm.ts";
import { pointsOf, scoreOf, sortPending, sourcePoints } from "../src/sort.ts";
import { technologyKey } from "../src/util.ts";
import { testDb } from "./helpers.ts";

let nextPublication = 0;

function addPublication(db: Db, overrides: Partial<typeof publications.$inferInsert> = {}) {
  nextPublication += 1;
  return db
    .insert(publications)
    .values({
      url: `https://example.com/publication-${nextPublication}`,
      publisher_name: "Example Press",
      publisher_type: "university",
      title: "A new technology",
      title_key: `a new technology ${nextPublication}`,
      summary: "A short summary of the publication.",
      published_at: new Date("2026-12-01T00:00:00Z"),
      date_kind: "published",
      ...overrides,
    })
    .returning()
    .get();
}

function addTechnology(db: Db, overrides: Partial<typeof technologies.$inferInsert> = {}) {
  const name = overrides.name ?? "Quantum sensors";
  return db
    .insert(technologies)
    .values({
      name,
      name_key: technologyKey(name),
      field: "quantum",
      stage: "lab",
      origin: "register",
      ...overrides,
    })
    .returning()
    .get();
}

function getPublication(db: Db, id: number) {
  return db.select().from(publications).where(eq(publications.id, id)).get()!;
}

function emergingItem(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    emerging: true,
    field: "AI systems",
    watch: null,
    new_technology: null,
    advance: 4,
    stage: "trial",
    stage_move: 3,
    reach: 3,
    what: "A new capability.",
    ...overrides,
  };
}

describe("sortPending", () => {
  it("scores an emerging item", async () => {
    const db = testDb();
    const university = addPublication(db, { publisher_type: "university" });
    const company = addPublication(db, { publisher_type: "company_research" });
    const llm = new FakeLLM([
      {
        items: [
          emergingItem({ id: 1, new_technology: "Chip design AI" }),
          emergingItem({ id: 2, new_technology: "Chip design AI" }),
        ],
      },
    ]);

    const stats = await sortPending(db, llm, 1);

    expect(scoreOf({ advance: 4, movement: 3, reach: 3 }, "university")).toBe(72);
    expect(scoreOf({ advance: 4, movement: 3, reach: 3 }, "company_research")).toBe(67);
    expect(sourcePoints("company_research")).toBe(5);
    expect(sourcePoints("state_media")).toBe(5);
    expect(sourcePoints("university")).toBe(10);
    expect(getPublication(db, university.id).score).toBe(72);
    expect(getPublication(db, company.id).score).toBe(67);
    expect(stats).toEqual({ sorted: 2, emerging: 2, sort_failed: 0 });
  });

  it("splits a score into points", () => {
    const parts = { advance: 4, movement: 3, reach: 4 };
    const points = pointsOf(parts, "university");
    expect(points).toEqual({ advance: 32, movement: 18, reach: 16, source: 10 });
    expect(points.advance + points.movement + points.reach + points.source).toBe(scoreOf(parts, "university"));
    expect(scoreOf(parts, "university")).toBe(76);
    expect(pointsOf(parts, "state_media").source).toBe(5);
  });

  it("links a followed technology and uses its field", async () => {
    const db = testDb();
    const tech = addTechnology(db, { name: "Quantum sensors", field: "quantum" });
    const pub = addPublication(db);
    const llm = new FakeLLM([
      { items: [emergingItem({ watch: "Quantum sensors", field: "AI systems" })] },
    ]);

    await sortPending(db, llm, 1);

    const row = getPublication(db, pub.id);
    expect(row.technology_id).toBe(tech.id);
    expect(row.field).toBe("quantum");
    expect(row.new_technology).toBeNull();
    const system = llm.calls[0][0];
    expect(system).toContain('"Quantum sensors"');
    expect(system).not.toContain("{{");
  });

  it("keeps a new technology's name until it is checked", async () => {
    const db = testDb();
    const pub = addPublication(db);
    const llm = new FakeLLM([
      {
        items: [
          emergingItem({
            watch: null,
            new_technology: "Neuromorphic chips",
            field: "Computing hardware",
            stage: "prototype",
          }),
        ],
      },
    ]);

    await sortPending(db, llm, 1);

    const row = getPublication(db, pub.id);
    expect(row.new_technology).toBe("Neuromorphic chips");
    expect(row.technology_id).toBeNull();
    expect(row.field).toBe("hardware");
    expect(row.stage).toBe("prototype");
    expect(db.select().from(technologies).all()).toHaveLength(0);
  });

  it("matches a proposed name to a technology already followed", async () => {
    const db = testDb();
    const tech = addTechnology(db, { name: "Quantum Networks", field: "networks" });
    const pub = addPublication(db);
    const llm = new FakeLLM([
      {
        items: [
          emergingItem({
            watch: null,
            new_technology: "quantum network",
            field: "AI systems",
          }),
        ],
      },
    ]);

    await sortPending(db, llm, 1);

    const row = getPublication(db, pub.id);
    expect(row.technology_id).toBe(tech.id);
    expect(row.field).toBe("networks");
    expect(row.new_technology).toBeNull();
  });

  it("never lists a technology that was switched off", async () => {
    const db = testDb();
    addTechnology(db, { name: "Wearable Sensors", field: "sensing", enabled: false });
    const pub = addPublication(db);
    const llm = new FakeLLM([
      { items: [emergingItem({ watch: "Wearable Sensors", field: "Sensing" })] },
    ]);

    await sortPending(db, llm, 1);

    const row = getPublication(db, pub.id);
    expect(row.technology_id).toBeNull();
    expect(row.new_technology).toBeNull();
    expect(row.field).toBe("sensing");
    expect(llm.calls[0][0]).not.toContain('"Wearable Sensors"');
  });

  it("marks the rest as not emerging", async () => {
    const db = testDb();
    const first = addPublication(db);
    const second = addPublication(db);
    const llm = new FakeLLM([
      {
        items: [
          { id: 1, emerging: false },
          { id: 2, emerging: false },
        ],
      },
    ]);

    const stats = await sortPending(db, llm, 1);

    for (const pub of [first, second]) {
      const row = getPublication(db, pub.id);
      expect(row.status).toBe("not_emerging");
      expect(row.field).toBeNull();
      expect(row.score).toBeNull();
      expect(row.sort_attempts).toBe(0);
    }
    expect(stats).toEqual({ sorted: 2, emerging: 0, sort_failed: 0 });
  });

  it("clamps scores", async () => {
    const db = testDb();
    const pub = addPublication(db, { publisher_type: "university" });
    const llm = new FakeLLM([
      {
        items: [
          emergingItem({
            new_technology: "Some new technology",
            advance: 9,
            stage_move: -1,
            reach: "x",
          }),
        ],
      },
    ]);

    await sortPending(db, llm, 1);

    const row = getPublication(db, pub.id);
    expect(row.advance).toBe(5);
    expect(row.movement).toBe(0);
    expect(row.reach).toBe(0);
    expect(row.score).toBe(50);
  });

  it("counts a failed attempt for an item the reply leaves out", async () => {
    const db = testDb();
    const first = addPublication(db);
    const missing = addPublication(db);
    const third = addPublication(db);
    const llm = new FakeLLM([
      {
        items: [
          emergingItem({ id: 1, new_technology: "First new technology" }),
          emergingItem({ id: 3, new_technology: "Third new technology" }),
        ],
      },
      { items: [] },
      { items: [] },
    ]);

    const stats1 = await sortPending(db, llm, 1);
    expect(getPublication(db, first.id).status).toBe("sorted");
    expect(getPublication(db, third.id).status).toBe("sorted");
    expect(getPublication(db, missing.id).status).toBe("new");
    expect(getPublication(db, missing.id).sort_attempts).toBe(1);
    expect(stats1).toEqual({ sorted: 2, emerging: 2, sort_failed: 1 });

    await sortPending(db, llm, 1);
    expect(getPublication(db, missing.id).status).toBe("new");
    expect(getPublication(db, missing.id).sort_attempts).toBe(2);

    await sortPending(db, llm, 1);
    expect(getPublication(db, missing.id).status).toBe("sort_failed");
    expect(getPublication(db, missing.id).sort_attempts).toBe(3);
  });

  it("changes nothing when every batch fails", async () => {
    const db = testDb();
    const pubs = Array.from({ length: 13 }, () => addPublication(db));
    const llm = new FakeLLM([
      new LLMError("service unavailable"),
      new LLMError("service unavailable"),
      new LLMError("service unavailable"),
      new LLMError("service unavailable"),
    ]);

    await expect(sortPending(db, llm, 1)).rejects.toThrow("Sorting failed: service unavailable");

    for (const pub of pubs) {
      const row = getPublication(db, pub.id);
      expect(row.status).toBe("new");
      expect(row.sort_attempts).toBe(0);
    }
  });

  it("never mentions the ministry", async () => {
    const db = testDb();
    addPublication(db, {
      title: "A new battery design",
      summary: "A solid-state battery with a longer life.",
    });
    const llm = new FakeLLM([{ items: [{ id: 1, emerging: false }] }]);

    await sortPending(db, llm, 1);

    expect(llm.calls).toHaveLength(1);
    const sent = (llm.calls[0][0] + "\n" + llm.calls[0][1]).toLowerCase();
    expect(sent).not.toContain("msf");
    expect(sent).not.toContain("ministry");
    expect(sent).not.toContain("social service");
  });
});
