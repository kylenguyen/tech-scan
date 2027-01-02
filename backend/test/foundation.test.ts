import { describe, expect, it } from "vitest";
import { iso } from "../src/api/schemas.ts";
import { quoteFound } from "../src/quotes.ts";
import { FIELDS, STAGES, codeNamed } from "../src/taxonomy.ts";
import { textKey, technologyKey } from "../src/util.ts";
import { scanStart, weekStartFor, weekStartUtc } from "../src/week.ts";
import { listEntries, publications, publishers } from "../src/db/schema.ts";
import { testDb } from "./helpers.ts";

describe("foundation", () => {
  it("compares titles by their words", () => {
    expect(textKey("  Quantum–Link: Holds, 30 Days! ")).toBe("quantum link holds 30 days");
    expect(textKey("量子ネットワーク、始動")).toBe("量子ネットワーク 始動");
  });

  it("matches technology names in singular and plural", () => {
    expect(technologyKey("Quantum Networks")).toBe(technologyKey("quantum network"));
    expect(technologyKey("AI gas")).toBe("ai gas");
  });

  it("finds a code by its name", () => {
    expect(codeNamed(FIELDS, " security AND privacy ")).toBe("security");
    expect(codeNamed(STAGES, "standard or rule")).toBe("standard");
    expect(codeNamed(STAGES, "unknown")).toBeNull();
    expect(codeNamed(STAGES, null)).toBeNull();
  });

  it("starts the week on Monday in Singapore", () => {
    expect(weekStartFor(new Date("2026-12-20T17:00:00Z"), "Asia/Singapore")).toBe("2026-12-21");
    expect(weekStartFor(new Date("2026-12-20T15:00:00Z"), "Asia/Singapore")).toBe("2026-12-14");
    expect(weekStartUtc("2026-12-21", "Asia/Singapore").toISOString()).toBe("2026-12-20T16:00:00.000Z");
  });

  it("looks back 7 whole days", () => {
    expect(scanStart(new Date("2027-01-02T13:00:00Z")).toISOString()).toBe("2026-12-26T00:00:00.000Z");
  });

  it("finds quotes despite small differences", () => {
    expect(quoteFound("“care robots”", 'The team says "care robots" are safer now.')).toBe(true);
    expect(
      quoteFound(
        "Support families  through early childhood care",
        "WE SUPPORT FAMILIES THROUGH EARLY CHILDHOOD CARE in Singapore.",
      ),
    ).toBe(true);
    const longQuote = "This initiative supports families with a mobile app every single day nationwide";
    const changed = longQuote.replace("nationwide", "nationvide");
    expect(quoteFound(changed, `Introduction. ${longQuote}. More text.`)).toBe(true);
    expect(quoteFound("An unrelated sentence about quantum computing", "Support families through early childhood care in Singapore.")).toBe(false);
    expect(quoteFound("abc", "abc is here")).toBe(false);
  });

  it("formats times without milliseconds", () => {
    expect(iso(new Date(Date.UTC(2026, 11, 21, 3, 0, 0, 123)))).toBe("2026-12-21T03:00:00Z");
    expect(iso(null)).toBeNull();
  });

  it("fills publication defaults", () => {
    const db = testDb();
    const publisher = db
      .insert(publishers)
      .values({
        name: "Test Publisher",
        homepage: "https://example.org",
        type: "journal",
        country: "SG",
        language: "en",
      })
      .returning()
      .get();
    const publication = db
      .insert(publications)
      .values({
        url: "https://example.org/a",
        publisher_id: publisher.id,
        publisher_name: publisher.name,
        publisher_type: publisher.type,
        title: "A title",
        title_key: "a title",
        date_kind: "unknown",
      })
      .returning()
      .get();
    expect(publication.status).toBe("new");
    expect(publication.summary).toBe("");
    expect(publication.needs_page).toBe(false);
    expect(publication.sort_attempts).toBe(0);
    expect(publication.check_passed).toBeNull();
    expect(publication.discovered_at).toBeInstanceOf(Date);
  });

  it("lists a publication once", () => {
    const db = testDb();
    const publication = db
      .insert(publications)
      .values({
        url: "https://example.org/a",
        publisher_name: "Test Publisher",
        publisher_type: "journal",
        title: "A title",
        title_key: "a title",
        date_kind: "unknown",
      })
      .returning()
      .get();
    db.insert(listEntries)
      .values({ week_start: "2026-12-21", position: 1, publication_id: publication.id })
      .run();
    let error: unknown;
    try {
      db.insert(listEntries)
        .values({ week_start: "2026-12-28", position: 1, publication_id: publication.id })
        .run();
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({ code: "SQLITE_CONSTRAINT_UNIQUE" });
  });
});
