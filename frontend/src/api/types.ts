export type Me = { id: number; username: string; role: "reviewer" | "viewer" };

export type CodeLabel = { code: string; name: string };

export type Kind = "initiative" | "technology";

export type Meta = {
  kinds: CodeLabel[];
  tech_areas: CodeLabel[];
  problems: CodeLabel[];
  readiness: CodeLabel[];
  pillars: CodeLabel[];
  areas: CodeLabel[];
  professional_tasks: CodeLabel[];
  ecosystem_mechanisms: CodeLabel[];
  tech_types: CodeLabel[];
  stages: CodeLabel[];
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
  kind: Kind;
  tech_areas: string[];
  readiness: string | null;
  problems: string[];
  use_idea: string | null;
  name: string;
  country: string | null;
  implementing_org: string | null;
  pillars: string[];
  areas: string[];
  tech_types: string[];
  stage: string | null;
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
  kind: "first_seen" | "stage_change" | "evidence_added";
  from_stage: string | null;
  to_stage: string | null;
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
  professional_tasks: string[];
  ecosystem_mechanisms: string[];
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
    new_technologies: number;
    updates_this_week: number;
    to_review: number;
    review_minutes_left: number;
    shortlisted: number;
  };
  top_picks: InitiativeSummary[];
  tech_picks: InitiativeSummary[];
  updates: {
    initiative_id: number;
    name: string;
    from_stage: string | null;
    to_stage: string | null;
    occurred_at: string;
  }[];
  new_by_pillar: { week_start: string; A: number; B: number; C: number }[];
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
  reason: "top" | "uncertain" | "explore";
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

export type LabelRequest = {
  label: string;
  reason_code: string | null;
  note: string | null;
};

export type LibraryQuery = {
  q?: string;
  pillar?: string;
  country?: string;
  stage?: string;
  tech?: string;
  kind?: Kind;
  tech_area?: string;
  problem?: string;
  label?: string;
  sort: "priority" | "recent" | "name";
  page: number;
  page_size: number;
};
