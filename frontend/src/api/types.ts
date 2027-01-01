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

export type LabelRequest = {
  label: string;
  reason_code: string | null;
  note: string | null;
};

export type LibraryQuery = {
  q?: string;
  country?: string;
  readiness?: string;
  tech_area?: string;
  problem?: string;
  label?: string;
  sort: "priority" | "recent" | "name";
  page: number;
  page_size: number;
};

export type TechnologyLink = { id: number; name: string; is_new: boolean; msf_link: string | null };

export type ListEntryView = {
  position: number;
  id: number;
  title: string;
  title_english: string | null;
  url: string;
  publisher: string;
  publisher_type: string;
  country: string | null;
  published_at: string | null;
  date_kind: "published" | "found" | "unknown";
  via: { publisher: string; url: string } | null;
  technology: TechnologyLink;
  field: string;
  stage: string;
  whats_new: string;
  application: string | null;
  main_limit: string | null;
  advance: number;
  movement: number;
  reach: number;
  score: number;
  notes: string[];
};

export type LastScan = {
  status: "running" | "success" | "failed";
  started_at: string;
  finished_at: string | null;
  feeds_read: number;
  feeds_failed: number;
  new_publications: number;
};

export type WeeklyList = {
  week_start: string | null;
  weeks: string[];
  entries: ListEntryView[];
  last_scan: LastScan | null;
};

export type TechnologyRow = TechnologyLink & {
  field: string;
  stage: string;
  description: string | null;
  publications: number;
  latest_at: string | null;
};

export type TechnologyPublication = {
  id: number;
  title: string;
  title_english: string | null;
  url: string;
  publisher: string;
  country: string | null;
  published_at: string | null;
  score: number;
  summary: string;
  checked: boolean;
  listed_week: string | null;
};

export type TechnologyDetail = TechnologyRow & { items: TechnologyPublication[] };

export type SourceStatus = "failed" | "quiet" | "not_read" | "working";

export type SourceView = {
  id: number;
  name: string;
  homepage: string;
  type: string;
  country: string;
  note: string | null;
  status: SourceStatus;
  errors: string[];
  last_read_at: string | null;
  last_new_at: string | null;
};
