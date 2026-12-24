import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "../src/db/index.ts";
import { documents, extractions, llmCalls } from "../src/db/schema.ts";
import { FakeLLM, LLMError } from "../src/llm.ts";
import { MAX_TEXT_CHARS, extractPending, type ExtractStats } from "../src/extract/extractor.ts";
import { testDb } from "./helpers.ts";

const PAGE_TEXT =
  "The Family Support App is a pilot programme in Singapore. " +
  "It helps families with young children through early childhood support. " +
  "The initiative received funding of S$1 million from the government. " +
  "Staff said the service reached many families across the island. " +
  "More details about the programme are available to the public. ".repeat(8);

const OPTIONS = { limit: 10, concurrency: 2 };

let nextDocId = 0;

function insertDoc(db: Db, overrides: Partial<typeof documents.$inferInsert> = {}) {
  nextDocId += 1;
  return db
    .insert(documents)
    .values({
      url: `https://example.com/doc-${nextDocId}`,
      title: "Family support programme",
      language: "en",
      status: "fetched",
      fetched_at: new Date("2026-01-01T00:00:00Z"),
      text: PAGE_TEXT,
      ...overrides,
    })
    .returning()
    .get();
}

function validInitiative(overrides: Record<string, unknown> = {}) {
  return {
    initiative_name: "Family Support App",
    country: "SG",
    stage: "pilot",
    what_it_does: "A mobile app that helps families find early childhood support.",
    pillars: ["A"],
    supporting_quotes: {
      initiative_name: "Family Support App",
      country: "in Singapore",
      stage: "pilot programme",
    },
    ...overrides,
  };
}

function docStatus(db: Db, id: number) {
  return db.select().from(documents).where(eq(documents.id, id)).get();
}

function allExtractions(db: Db) {
  return db.select().from(extractions).all();
}

function allLlmCalls(db: Db) {
  return db.select().from(llmCalls).all();
}

function emptyStats(overrides: Partial<ExtractStats> = {}): ExtractStats {
  return {
    rejected: 0,
    extracted: 0,
    not_initiative: 0,
    failed: 0,
    evidence: 0,
    input_tokens: 0,
    output_tokens: 0,
    ...overrides,
  };
}

describe("extractPending", () => {
  it("extracts a quoted initiative", async () => {
    const db = testDb();
    const doc = insertDoc(db);
    const llm = new FakeLLM([{ initiatives: [validInitiative()] }]);

    const stats = await extractPending(db, llm, OPTIONS);

    expect(docStatus(db, doc.id)?.status).toBe("extracted");
    const rows = allExtractions(db);
    expect(rows).toHaveLength(1);
    expect(rows[0].document_id).toBe(doc.id);
    expect(rows[0].prompt_version).toBe("extract_v1");
    expect(rows[0].model).toBe("fake-llm");
    const calls = allLlmCalls(db);
    expect(calls).toHaveLength(1);
    expect(calls[0].ok).toBe(true);
    expect(calls[0].purpose).toBe("extract");
    expect(calls[0].document_id).toBe(doc.id);
    expect(stats).toEqual(emptyStats({ extracted: 1, evidence: 1, input_tokens: 10, output_tokens: 5 }));
  });

  it("drops unquoted fields", async () => {
    const db = testDb();
    const doc = insertDoc(db);
    const llm = new FakeLLM([
      {
        initiatives: [
          validInitiative({
            funding: "S$2 million",
            supporting_quotes: {
              initiative_name: "Family Support App",
              country: "in Singapore",
              stage: "pilot programme",
              funding: "qqqq zzzz xxxx wwww",
            },
          }),
        ],
      },
    ]);

    await extractPending(db, llm, OPTIONS);

    expect(docStatus(db, doc.id)?.status).toBe("extracted");
    const rows = allExtractions(db);
    expect(rows).toHaveLength(1);
    expect(rows[0].data.funding).toBeNull();
    expect(rows[0].dropped_fields).toEqual(["funding"]);
  });

  it("records pages without initiatives", async () => {
    const db = testDb();
    const doc = insertDoc(db);
    const llm = new FakeLLM([{ initiatives: [] }]);

    const stats = await extractPending(db, llm, OPTIONS);

    expect(docStatus(db, doc.id)?.status).toBe("not_initiative");
    expect(allExtractions(db)).toHaveLength(0);
    expect(stats).toEqual(emptyStats({ not_initiative: 1, input_tokens: 10, output_tokens: 5 }));
  });

  it("records initiatives that all fail the quote check", async () => {
    const db = testDb();
    const doc = insertDoc(db);
    const llm = new FakeLLM([
      {
        initiatives: [
          validInitiative({
            supporting_quotes: {
              initiative_name: "qqqq zzzz xxxx wwww",
              stage: "pilot programme",
            },
          }),
        ],
      },
    ]);

    await extractPending(db, llm, OPTIONS);

    const row = docStatus(db, doc.id);
    expect(row?.status).toBe("not_initiative");
    expect(row?.status_detail).toBe("All initiatives failed the quote check");
    expect(allExtractions(db)).toHaveLength(0);
  });

  it("retries an invalid reply", async () => {
    const db = testDb();
    const doc = insertDoc(db);
    const llm = new FakeLLM([
      {
        initiatives: [
          {
            initiative_name: "Family Support App",
            what_it_does: "A mobile app that helps families find early childhood support.",
            supporting_quotes: { initiative_name: "Family Support App" },
          },
        ],
      },
      { initiatives: [validInitiative()] },
    ]);

    const stats = await extractPending(db, llm, OPTIONS);

    expect(docStatus(db, doc.id)?.status).toBe("extracted");
    expect(allLlmCalls(db)).toHaveLength(2);
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1][1]).toContain("Your previous reply was invalid");
    expect(stats.extracted).toBe(1);
  });

  it("gives up after two invalid replies", async () => {
    const db = testDb();
    const doc = insertDoc(db);
    const invalid = {
      initiatives: [
        {
          initiative_name: "Family Support App",
          what_it_does: "A mobile app that helps families find early childhood support.",
          supporting_quotes: { initiative_name: "Family Support App" },
        },
      ],
    };
    const llm = new FakeLLM([invalid, invalid]);

    const stats = await extractPending(db, llm, OPTIONS);

    expect(docStatus(db, doc.id)?.status).toBe("extract_failed");
    const calls = allLlmCalls(db);
    expect(calls).toHaveLength(3);
    expect(calls.filter((c) => c.ok)).toHaveLength(2);
    expect(calls.filter((c) => !c.ok)).toHaveLength(1);
    expect(stats.failed).toBe(1);
  });

  it("records LLM errors", async () => {
    const db = testDb();
    const doc = insertDoc(db);
    const llm = new FakeLLM([new LLMError("boom"), new LLMError("boom")]);

    const stats = await extractPending(db, llm, OPTIONS);

    const row = docStatus(db, doc.id);
    expect(row?.status).toBe("extract_failed");
    expect(row?.status_detail).toBe("boom");
    const calls = allLlmCalls(db);
    expect(calls).toHaveLength(1);
    expect(calls[0].ok).toBe(false);
    expect(calls[0].error).toBe("boom");
    expect(stats.failed).toBe(1);
  });

  it("prescreens without calling the LLM", async () => {
    const db = testDb();
    const doc = insertDoc(db, { text: "a".repeat(50) });
    const llm = new FakeLLM([]);

    const stats = await extractPending(db, llm, OPTIONS);

    const row = docStatus(db, doc.id);
    expect(row?.status).toBe("rejected");
    expect(row?.status_detail).toBe("Too short (50 characters)");
    expect(llm.calls).toEqual([]);
    expect(stats.rejected).toBe(1);
  });

  it("formats the user message", async () => {
    const db = testDb();
    const text = "a".repeat(40_000);
    insertDoc(db, { text });
    const llm = new FakeLLM([{ initiatives: [] }]);

    await extractPending(db, llm, OPTIONS);

    expect(llm.calls).toHaveLength(1);
    const user = llm.calls[0][1];
    expect(user.startsWith("Source: search result\nURL: ")).toBe(true);
    expect(user).toContain("\n\nPage text:\n");
    const pageText = user.split("\n\nPage text:\n")[1];
    expect(pageText.length).toBe(MAX_TEXT_CHARS);
    expect(MAX_TEXT_CHARS).toBe(30_000);
  });

  it("respects limit and concurrency", async () => {
    const db = testDb();
    for (let i = 0; i < 5; i++) insertDoc(db);
    const llm = new FakeLLM(
      Array.from({ length: 5 }, () => () => ({ initiatives: [validInitiative()] })),
    );

    const stats = await extractPending(db, llm, { limit: 3, concurrency: 2 });

    expect(llm.calls).toHaveLength(3);
    expect(stats.extracted).toBe(3);
    expect(stats.evidence).toBe(3);
    expect(db.select().from(documents).where(eq(documents.status, "fetched")).all()).toHaveLength(2);
  });
});
