import * as fuzz from "fuzzball";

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
