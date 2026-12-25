import { z } from "zod";
import {
  AREAS,
  ECOSYSTEM_MECHANISMS,
  EVIDENCE_LEVELS,
  KINDS,
  PILLARS,
  PROBLEMS,
  PROFESSIONAL_TASKS,
  READINESS,
  RISKS,
  STAGES,
  TECH_AREAS,
  TECH_TYPES,
  codes,
} from "../taxonomy.ts";

export const QUOTED_FIELDS = [
  "initiative_name",
  "country",
  "implementing_org",
  "stage",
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

export const EvidenceSchema = z.object({
  kind: z.enum(codes(KINDS)).default("initiative"),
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
  pillars: codeList(PILLARS).pipe(z.array(z.enum(codes(PILLARS))).min(1)),
  areas: codeList(AREAS),
  professional_tasks: codeList(PROFESSIONAL_TASKS),
  ecosystem_mechanisms: codeList(ECOSYSTEM_MECHANISMS),
  tech_types: z.preprocess(
    (v) =>
      Array.isArray(v)
        ? [...new Set(v.filter((c) => typeof c === "string").map((c) => (c in TECH_TYPES ? c : "other")))]
        : [],
    z.array(z.enum(codes(TECH_TYPES))),
  ),
  tech_areas: codeList(TECH_AREAS),
  readiness: codeOrNull(READINESS),
  target_population: optText,
  problem_addressed: optText,
  what_it_does: z.string().min(10),
  stage: codeOrNull(STAGES),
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
  extraction_confidence: z.number().min(0).max(1).default(0.5),
});

export type Evidence = z.infer<typeof EvidenceSchema>;

export const ExtractionOutputSchema = z.object({
  initiatives: z.array(EvidenceSchema).max(3).default([]),
});

export type ExtractionOutput = z.infer<typeof ExtractionOutputSchema>;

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

/** The reply to extract_tech_v1 as evidence, without technologies that are only concepts. */
export function parseTechnologyOutput(data: unknown): { evidence: Evidence[]; tooEarly: number } {
  const { technologies } = TechnologyOutputSchema.parse(data);
  const built = technologies.filter((item) => item.readiness !== "concept");
  const evidence = built.map((item) => {
    const quotes = (item.supporting_quotes ?? {}) as Record<string, unknown>;
    return EvidenceSchema.parse({
      ...item,
      kind: "technology",
      initiative_name: item.name,
      implementing_org: item.developer,
      problem_addressed: withoutProblemCodes(item.problem_addressed),
      stage: null,
      supporting_quotes: Object.fromEntries(
        Object.entries(quotes)
          .filter(([, quote]) => typeof quote === "string")
          .map(([field, quote]) => [field === "name" ? "initiative_name" : field === "developer" ? "implementing_org" : field, quote]),
      ),
    });
  });
  return { evidence, tooEarly: technologies.length - built.length };
}
