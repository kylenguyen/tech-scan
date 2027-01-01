import { z } from "zod";
import type { Initiative } from "../db/schema.ts";
import { LABELS, REASON_CODES, codes } from "../taxonomy.ts";

export const LoginRequestSchema = z.object({ username: z.string(), password: z.string() });

export const LabelRequestSchema = z.object({
  label: z.enum(codes(LABELS)),
  reason_code: z.enum(codes(REASON_CODES)).nullable().default(null),
  note: z.string().max(2000).nullable().default(null),
});
export type LabelRequest = z.infer<typeof LabelRequestSchema>;

export const LibraryQuerySchema = z.object({
  q: z.string().optional(),
  country: z.string().optional(),
  readiness: z.string().optional(),
  tech_area: z.string().optional(),
  problem: z.string().optional(),
  label: z.string().optional(),
  sort: z.enum(["priority", "recent", "name"]).default("priority"),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(25),
});
export type LibraryQuery = z.infer<typeof LibraryQuerySchema>;

export type Me = { id: number; username: string; role: "reviewer" | "viewer" };

export type CodeLabel = { code: string; name: string };
export type Meta = {
  tech_areas: CodeLabel[];
  problems: CodeLabel[];
  readiness: CodeLabel[];
  evidence_levels: CodeLabel[];
  risks: CodeLabel[];
  labels: (CodeLabel & { key: string })[];
  reason_codes: CodeLabel[];
  checklist_items: CodeLabel[];
  countries: string[];
};

export type Scores = {
  relevance: number;
  novelty: number;
  evidence: number;
  maturity: number;
  transferability: number;
};

export type InitiativeSummary = {
  id: number;
  tech_areas: string[];
  readiness: string | null;
  problems: string[];
  use_idea: string | null;
  name: string;
  country: string | null;
  implementing_org: string | null;
  summary: string | null;
  priority: number | null;
  scores: Partial<Scores>;
  risk_level: string | null;
  suggested_label: string | null;
  suggested_confidence: number | null;
  suggested_reason: string | null;
  label: string | null;
  first_seen_at: string;
  evidence_count: number;
};

export type EvidenceItem = {
  document_id: number;
  url: string;
  title: string | null;
  source_name: string | null;
  published_at: string | null;
  fetched_at: string | null;
  language: string | null;
  quotes: Record<string, string>;
  has_snapshot: boolean;
};

export type TimelineEvent = {
  kind: "first_seen" | "readiness_change" | "evidence_added";
  from_readiness: string | null;
  to_readiness: string | null;
  occurred_at: string;
  document_id: number | null;
};

export type LabelEntry = {
  label: string;
  reason_code: string | null;
  note: string | null;
  username: string;
  suggested_label: string | null;
  created_at: string;
};

export type ChecklistEntry = {
  item: string;
  answer: "yes" | "partly" | "no" | "unknown";
  note: string;
};

export type InitiativeDetail = InitiativeSummary & {
  partners: string[];
  vendors: string[];
  funders: string[];
  risks: string[];
  problem_addressed: string | null;
  target_population: string | null;
  evidence_level: string | null;
  start_date: string | null;
  scale: string | null;
  funding: string | null;
  outcomes_claimed: string | null;
  score_reasons: Partial<Record<keyof Scores, string>>;
  checklist: ChecklistEntry[];
  risk_reasons: string[];
  evidence: EvidenceItem[];
  timeline: TimelineEvent[];
  labels: LabelEntry[];
};

export type InitiativePage = {
  items: InitiativeSummary[];
  total: number;
  page: number;
  page_size: number;
};

export type Overview = {
  week_start: string;
  kpis: {
    new_this_week: number;
    updates_this_week: number;
    to_review: number;
    review_minutes_left: number;
    shortlisted: number;
  };
  top_picks: InitiativeSummary[];
  updates: {
    initiative_id: number;
    name: string;
    from_readiness: string | null;
    to_readiness: string | null;
    occurred_at: string;
  }[];
  last_run: {
    started_at: string;
    finished_at: string | null;
    status: string;
    new_documents: number;
    initiatives_new: number;
  } | null;
};

export type QueueEntry = {
  queue_item_id: number;
  position: number;
  status: "pending" | "done";
  initiative: InitiativeSummary;
};

export type ReviewQueue = {
  week_start: string;
  total: number;
  done: number;
  minutes_left: number;
  items: QueueEntry[];
};

export function iso(d: Date | null): string | null {
  return d === null ? null : d.toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function toSummary(i: Initiative, evidenceCount: number): InitiativeSummary {
  return {
    id: i.id,
    tech_areas: i.tech_areas,
    readiness: i.readiness,
    problems: i.problems,
    use_idea: i.use_idea,
    name: i.name,
    country: i.country,
    implementing_org: i.implementing_org,
    summary: i.summary,
    priority: i.priority,
    scores: i.scores,
    risk_level: i.risk_level,
    suggested_label: i.suggested_label,
    suggested_confidence: i.suggested_confidence,
    suggested_reason: i.suggested_reason,
    label: i.label,
    first_seen_at: iso(i.first_seen_at)!,
    evidence_count: evidenceCount,
  };
}
