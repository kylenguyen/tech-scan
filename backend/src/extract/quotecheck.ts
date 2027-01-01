import { QUOTED_FIELDS, type Evidence, type QuotedField } from "./schema.ts";
import { quoteFound } from "../quotes.ts";

export { normaliseQuoteText, quoteFound } from "../quotes.ts";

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
