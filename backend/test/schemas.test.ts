import { describe, expect, it } from "vitest";
import { LabelRequestSchema, LibraryQuerySchema, iso, toSummary } from "../src/api/schemas.ts";
import { initiatives } from "../src/db/schema.ts";
import { testDb } from "./helpers.ts";

describe("api schemas", () => {
  it("formats ISO times", () => {
    expect(iso(new Date(Date.UTC(2026, 11, 21, 3, 0, 0, 123)))).toBe("2026-12-21T03:00:00Z");
    expect(iso(null)).toBeNull();
  });

  it("builds a summary", () => {
    const db = testDb();
    const row = db
      .insert(initiatives)
      .values({
        name: "Family assistant",
        problems: ["scams"],
        scores: { relevance: 4, novelty: 3 },
        first_seen_at: new Date(Date.UTC(2026, 11, 21, 3, 0, 0)),
      })
      .returning()
      .get();
    const summary = toSummary(row, 3);
    expect(summary.id).toBe(row.id);
    expect(summary.name).toBe("Family assistant");
    expect(summary.problems).toEqual(["scams"]);
    expect(summary.scores).toEqual({ relevance: 4, novelty: 3 });
    expect(summary.first_seen_at).toBe("2026-12-21T03:00:00Z");
    expect(summary.evidence_count).toBe(3);
  });

  it("validates label requests", () => {
    expect(LabelRequestSchema.safeParse({ label: "maybe" }).success).toBe(false);
    expect(LabelRequestSchema.safeParse({ label: "file", reason_code: "nope" }).success).toBe(false);
    const parsed = LabelRequestSchema.parse({ label: "file" });
    expect(parsed.reason_code).toBeNull();
    expect(parsed.note).toBeNull();
    expect(LabelRequestSchema.safeParse({ label: "file", note: "x".repeat(2001) }).success).toBe(false);
  });

  it("validates library queries", () => {
    const defaults = LibraryQuerySchema.parse({});
    expect(defaults.sort).toBe("priority");
    expect(defaults.page).toBe(1);
    expect(defaults.page_size).toBe(25);
    const coerced = LibraryQuerySchema.parse({ page: "2", page_size: "10" });
    expect(coerced.page).toBe(2);
    expect(coerced.page_size).toBe(10);
    expect(LibraryQuerySchema.safeParse({ page_size: "0" }).success).toBe(false);
    expect(LibraryQuerySchema.safeParse({ sort: "x" }).success).toBe(false);
  });
});
