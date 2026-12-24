import { z } from "zod";
import {
  AREAS,
  ECOSYSTEM_MECHANISMS,
  EVIDENCE_LEVELS,
  PILLARS,
  PROFESSIONAL_TASKS,
  RISKS,
  STAGES,
  TECH_TYPES,
  codes,
} from "../taxonomy.ts";

export const QUOTED_FIELDS = [
  "initiative_name",
  "country",
  "implementing_org",
  "stage",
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
