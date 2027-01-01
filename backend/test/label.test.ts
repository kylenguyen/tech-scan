import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import { publications, technologies } from "../src/db/schema.ts";
import { labelTechnologies } from "../src/label.ts";
import { FakeLLM, loadPrompt } from "../src/llm.ts";
import { textKey, technologyKey } from "../src/util.ts";
import { testDb } from "./helpers.ts";

let nextTechnology = 0;
let nextPublication = 0;

function addTechnology(db: Db, overrides: Partial<typeof technologies.$inferInsert> = {}) {
  nextTechnology += 1;
  const name = overrides.name ?? `Technology ${nextTechnology}`;
  return db
    .insert(technologies)
    .values({
      name,
      name_key: technologyKey(name),
      field: "quantum",
      stage: "lab",
      origin: "scan",
      ...overrides,
    })
    .returning()
    .get();
}

function addPublication(db: Db, overrides: Partial<typeof publications.$inferInsert> = {}) {
  nextPublication += 1;
  const title = overrides.title ?? `Publication ${nextPublication}`;
  return db
    .insert(publications)
    .values({
      url: `https://example.com/label-${nextPublication}`,
      publisher_name: "Example Press",
      publisher_type: "university",
      title,
      title_key: textKey(title),
      summary: "",
      date_kind: "published",
      ...overrides,
    })
    .returning()
    .get();
}

describe("labelTechnologies", () => {
  it("labels technologies the scan added", async () => {
    const db = testDb();
    const scanned = addTechnology(db, { name: "Neuromorphic chips", origin: "scan" });
    addTechnology(db, {
      name: "Post-quantum cryptography",
      origin: "register",
      description: "Encryption built on maths that quantum computers are not expected to break.",
      msf_link: "possible",
    });
    addPublication(db, {
      technology_id: scanned.id,
      check_passed: true,
      checked_at: new Date("2027-01-01T00:00:00Z"),
      whats_new: "Old finding.",
    });
    addPublication(db, {
      technology_id: scanned.id,
      check_passed: true,
      checked_at: new Date("2027-01-02T00:00:00Z"),
      whats_new: "Newer finding.",
    });
    addPublication(db, {
      technology_id: scanned.id,
      check_passed: true,
      checked_at: new Date("2027-01-02T00:00:00Z"),
      whats_new: "Highest id finding.",
    });
    addPublication(db, {
      technology_id: scanned.id,
      check_passed: false,
      checked_at: new Date("2027-01-03T00:00:00Z"),
      whats_new: "Failed finding.",
    });
    const llm = new FakeLLM([
      {
        technologies: [
          {
            id: scanned.id,
            description: "Chips that copy parts of the brain.",
            msf_link: "possible",
          },
        ],
      },
    ]);

    const count = await labelTechnologies(db, llm);

    expect(count).toBe(1);
    expect(llm.calls).toHaveLength(1);
    expect(llm.calls[0][0]).toBe(loadPrompt("label_v1"));
    expect(JSON.parse(llm.calls[0][1])).toEqual([
      { id: scanned.id, name: "Neuromorphic chips", finding: "Highest id finding." },
    ]);
    const row = db.select().from(technologies).where(eq(technologies.id, scanned.id)).get()!;
    expect(row.description).toBe("Chips that copy parts of the brain.");
    expect(row.msf_link).toBe("possible");
  });

  it("leaves a technology for next time when the reply skips it", async () => {
    const db = testDb();
    const labelled = addTechnology(db, { name: "First scanned", origin: "scan" });
    const skipped = addTechnology(db, { name: "Second scanned", origin: "scan" });
    const llm = new FakeLLM([
      {
        technologies: [
          {
            id: labelled.id,
            description: "The first scanned technology.",
            msf_link: "direct",
          },
        ],
      },
    ]);

    const count = await labelTechnologies(db, llm);

    expect(count).toBe(1);
    expect(JSON.parse(llm.calls[0][1])).toHaveLength(2);
    const labelledRow = db.select().from(technologies).where(eq(technologies.id, labelled.id)).get()!;
    expect(labelledRow.description).toBe("The first scanned technology.");
    expect(labelledRow.msf_link).toBe("direct");
    const skippedRow = db.select().from(technologies).where(eq(technologies.id, skipped.id)).get()!;
    expect(skippedRow.description).toBeNull();
    expect(skippedRow.msf_link).toBeNull();
  });

  it("asks nothing when all are labelled", async () => {
    const db = testDb();
    addTechnology(db, {
      name: "Registered technology",
      origin: "register",
      description: "A technology already in the register.",
      msf_link: "possible",
    });
    addTechnology(db, { name: "Disabled scanned technology", origin: "scan", enabled: false });
    const llm = new FakeLLM([]);

    const count = await labelTechnologies(db, llm);

    expect(count).toBe(0);
    expect(llm.calls).toHaveLength(0);
  });
});
