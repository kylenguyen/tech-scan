import { describe, expect, it } from "vitest";
import { EvidenceSchema, ExtractionOutputSchema } from "../src/extract/schema.ts";
import { applyQuoteCheck, quoteFound } from "../src/extract/quotecheck.ts";
import { prescreen } from "../src/extract/prescreen.ts";

const base = {
  initiative_name: "Family Support App",
  pillars: ["A"],
  what_it_does: "Twenty characters!!!",
};

describe("extract rules", () => {
  it("accepts minimal evidence", () => {
    const parsed = EvidenceSchema.parse(base);
    expect(parsed.partners).toEqual([]);
    expect(parsed.vendors).toEqual([]);
    expect(parsed.funders).toEqual([]);
    expect(parsed.areas).toEqual([]);
    expect(parsed.professional_tasks).toEqual([]);
    expect(parsed.ecosystem_mechanisms).toEqual([]);
    expect(parsed.tech_types).toEqual([]);
    expect(parsed.risks_noted).toEqual([]);
    expect(parsed.supporting_quotes).toEqual({});
    expect(parsed.extraction_confidence).toBe(0.5);
    expect(parsed.country).toBeNull();
    expect(parsed.stage).toBeNull();
  });

  it("parses codes leniently", () => {
    const parsed = EvidenceSchema.parse({
      ...base,
      pillars: ["A", "Z", "A"],
      tech_types: ["genai", "blockchain", "quantum"],
      stage: "live",
      country: "gb",
      start_date: "2025-07",
      areas: null,
    });
    expect(parsed.pillars).toEqual(["A"]);
    expect(parsed.tech_types).toEqual(["genai", "other"]);
    expect(parsed.stage).toBeNull();
    expect(parsed.country).toBe("GB");
    expect(parsed.start_date).toBe("2025-07");
    expect(parsed.areas).toEqual([]);

    const other = EvidenceSchema.parse({
      ...base,
      country: "United Kingdom",
      start_date: "July 2025",
    });
    expect(other.country).toBeNull();
    expect(other.start_date).toBeNull();
  });

  it("requires a pillar", () => {
    expect(EvidenceSchema.safeParse({ ...base, pillars: ["Z"] }).success).toBe(false);
  });

  it("allows at most three initiatives", () => {
    const four = Array.from({ length: 4 }, () => base);
    expect(ExtractionOutputSchema.safeParse({ initiatives: four }).success).toBe(false);
    expect(ExtractionOutputSchema.parse({ initiatives: [] })).toEqual({ initiatives: [] });
    expect(ExtractionOutputSchema.parse({})).toEqual({ initiatives: [] });
  });

  it("finds quotes exactly and fuzzily", () => {
    const exactQuote = "Support families  through early childhood care";
    const text = "WE SUPPORT FAMILIES THROUGH EARLY CHILDHOOD CARE in Singapore.";
    expect(quoteFound(exactQuote, text)).toBe(true);

    const longQuote = "This initiative supports families via a mobile app each day.";
    const changed = longQuote.slice(0, 20) + "X" + longQuote.slice(21);
    expect(changed).toHaveLength(60);
    expect(quoteFound(changed, `Introduction. ${longQuote}. More text.`)).toBe(true);

    expect(quoteFound("An unrelated sentence about quantum computing", text)).toBe(false);
    expect(quoteFound("abc", "abc is here")).toBe(false);
  });

  it("drops fields without a supporting quote", () => {
    const ev = EvidenceSchema.parse({
      ...base,
      stage: "pilot",
      funding: "S$1 million",
      scale: "50,000 users",
      supporting_quotes: {
        initiative_name: "Family Support App",
        stage: "pilot programme in Singapore",
        funding: "S$1 million from the government",
      },
    });
    const before = structuredClone(ev);
    const text =
      "The Family Support App is a pilot programme in Singapore. It received funding from several partners.";
    const result = applyQuoteCheck(ev, text);
    expect(result.dropped).toEqual(["scale", "funding"]);
    expect(result.evidence).not.toBeNull();
    expect(result.evidence?.stage).toBe("pilot");
    expect(result.evidence?.funding).toBeNull();
    expect(result.evidence?.scale).toBeNull();
    expect(result.evidence?.supporting_quotes.scale).toBeUndefined();
    expect(result.evidence?.supporting_quotes.funding).toBeUndefined();
    expect(ev).toEqual(before);
  });

  it("drops an initiative whose name is not quoted", () => {
    const ev = EvidenceSchema.parse({
      ...base,
      supporting_quotes: { initiative_name: "Family Support App" },
    });
    expect(applyQuoteCheck(ev, "Some unrelated page text.")).toEqual({ evidence: null, dropped: ["initiative_name"] });
  });

  it("prescreens", () => {
    const en = "a".repeat(500);
    expect(prescreen("Title", en, "fr")).toBe("Unsupported language: fr");
    expect(prescreen("Title", "a".repeat(100), "en")).toBe("Too short (100 characters)");
    expect(prescreen("Title", "あ".repeat(200), "ja")).toBeNull();
    expect(prescreen("Senior social worker jobs", en, "en")).toBe("Excluded title: Senior social worker jobs");
    expect(prescreen("Family support programme", en, "en")).toBeNull();
  });
});
