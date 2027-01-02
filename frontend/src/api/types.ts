export type Me = { id: number; username: string; role: "reviewer" | "viewer" };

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
  technology_stage: string;
  whats_new: string;
  application: string | null;
  main_limit: string | null;
  points: { advance: number; movement: number; reach: number; source: number };
  score: number;
  cautions: string[];
  notes: string[];
};

export type ThisWeek = {
  week_start: string;
  status: "listed" | "running" | "failed" | "not_scanned" | "nothing_passed";
};

export type LastScan = {
  status: "running" | "success" | "failed";
  started_at: string;
  finished_at: string | null;
  new_publications: number;
};

export type WeeklyList = {
  week_start: string | null;
  weeks: string[];
  this_week: ThisWeek;
  sources: { total: number; failed: number; countries_out: string[] };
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
  date_kind: "published" | "found" | "unknown";
  stage: string | null;
  score: number;
  summary: string;
  main_limit: string | null;
  notes: string[];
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
