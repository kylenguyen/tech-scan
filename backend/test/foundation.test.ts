import { describe, expect, it } from "vitest";
import { FIELDS, STAGES, codeNamed } from "../src/taxonomy.ts";
import { textKey, technologyKey } from "../src/util.ts";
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
