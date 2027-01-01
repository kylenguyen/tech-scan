import { z } from "zod";
import {
  EVIDENCE_LEVELS,
  PROBLEMS,
  READINESS,
  RISKS,
  TECH_AREAS,
  codes,
} from "../taxonomy.ts";

export const QUOTED_FIELDS = [
  "initiative_name",
  "country",
  "implementing_org",
  "readiness",
  "start_date",
  "scale",
  "funding",
  "outcomes_claimed",
  "evidence_level",
] as const;
export type QuotedField = (typeof QUOTED_FIELDS)[number];

/** Keeps known codes once, in order; drops the rest. null or a non-array becomes []. */
function codeList<T extends Record<string, string>>(list: T) {
  return z.preprocess(
    (v) => (Array.isArray(v) ? [...new Set(v.filter((c) => typeof c === "string" && c in list))] : []),
    z.array(z.enum(codes(list))),
  );
}

/** A known code, or null for anything else. */
function codeOrNull<T extends Record<string, string>>(list: T) {
  return z.preprocess((v) => (typeof v === "string" && v in list ? v : null), z.enum(codes(list)).nullable());
}

const optText = z.preprocess((v) => (v === undefined ? null : v), z.string().nullable());
const textList = z.preprocess((v) => (Array.isArray(v) ? v : []), z.array(z.string()));

/** What one page says about one technology. The names of the first fields are those of stored extractions. */
export const EvidenceSchema = z.object({
  initiative_name: z.string().min(2).max(300),
  country: z.preprocess((v) => {
    if (typeof v !== "string") return null;
    const c = v.trim().toUpperCase();
    return /^[A-Z]{2}$/.test(c) || c === "INT" ? c : null;
  }, z.string().nullable()),
  implementing_org: optText,
  partners: textList,
  vendors: textList,
  funders: textList,
  tech_areas: codeList(TECH_AREAS),
  readiness: codeOrNull(READINESS),
  target_population: optText,
  problem_addressed: optText,
  what_it_does: z.string().min(10),
  start_date: z.preprocess(
    (v) => (typeof v === "string" && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(v) ? v : null),
    z.string().nullable(),
  ),
  scale: optText,
  funding: optText,
  outcomes_claimed: optText,
  evidence_level: codeOrNull(EVIDENCE_LEVELS),
  risks_noted: codeList(RISKS),
  supporting_quotes: z.preprocess(
    (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}),
    z.record(z.string(), z.string()),
  ),
});

export type Evidence = z.infer<typeof EvidenceSchema>;

const TechnologyOutputSchema = z.object({
  technologies: z.array(z.record(z.string(), z.unknown())).max(3).default([]),
});

/** Text without a problem code the model copied from its instructions, such as "(child_development)". */
function withoutProblemCodes(text: unknown): unknown {
  if (typeof text !== "string") return text;
  return text.replace(/\s*\(([^()]*)\)/g, (whole, inside: string) =>
    inside.split(/[,;/]/).every((part) => Object.hasOwn(PROBLEMS, part.trim())) ? "" : whole,
  );
}

/** The reply to the extraction prompt as evidence, without technologies that are only concepts. */
export function parseTechnologyOutput(data: unknown): { evidence: Evidence[]; tooEarly: number } {
  const { technologies } = TechnologyOutputSchema.parse(data);
  const built = technologies.filter((item) => item.readiness !== "concept");
  const evidence = built.map((item) => {
    const quotes = (item.supporting_quotes ?? {}) as Record<string, unknown>;
    return EvidenceSchema.parse({
      ...item,
      initiative_name: item.name,
      implementing_org: item.developer,
      problem_addressed: withoutProblemCodes(item.problem_addressed),
      supporting_quotes: Object.fromEntries(
        Object.entries(quotes)
          .filter(([, quote]) => typeof quote === "string")
          .map(([field, quote]) => [field === "name" ? "initiative_name" : field === "developer" ? "implementing_org" : field, quote]),
      ),
    });
  });
  return { evidence, tooEarly: technologies.length - built.length };
}
