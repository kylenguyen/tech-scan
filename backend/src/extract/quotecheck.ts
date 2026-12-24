import * as fuzz from "fuzzball";
import { QUOTED_FIELDS, type Evidence, type QuotedField } from "./schema.ts";

export function normaliseQuoteText(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[“”„]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function quoteFound(quote: string, text: string, threshold = 90): boolean {
  const q = normaliseQuoteText(quote);
  if (q.length < 4) return false;
  const t = normaliseQuoteText(text);
  if (t.includes(q)) return true;
  return fuzz.partial_ratio(q, t, { full_process: false }) >= threshold;
}

export function applyQuoteCheck(ev: Evidence, text: string): { evidence: Evidence | null; dropped: QuotedField[] } {
  const copy = structuredClone(ev);
  const dropped: QuotedField[] = [];
  for (const field of QUOTED_FIELDS) {
    if (copy[field] === null) continue;
    const quote = copy.supporting_quotes[field];
    if (typeof quote !== "string" || !quoteFound(quote, text)) {
      if (field === "initiative_name") return { evidence: null, dropped: ["initiative_name"] };
      dropped.push(field);
      (copy as Record<string, unknown>)[field] = null;
      delete copy.supporting_quotes[field];
    }
  }
  return { evidence: copy, dropped };
}
