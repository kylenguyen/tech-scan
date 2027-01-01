# Emerging tech scan: interfaces

Paths are under `backend/src` unless they start with `frontend` or `backend/test`. Import these; never redefine them.

## Code lists

In `taxonomy.ts`:

```ts
export const FIELDS = {
  ai: "AI systems",
  security: "Security and privacy",
  quantum: "Quantum",
  robotics: "Robotics",
  interfaces: "Human-machine interfaces",
  sensing: "Sensing",
  hardware: "Computing hardware",
  networks: "Networks",
  trust: "Digital trust and media",
  simulation: "Simulation",
} as const;
export const STAGES = {
  lab: "Lab",
  prototype: "Prototype",
  trial: "Trial",
  early_use: "Early use",
  standard: "Standard or rule",
} as const;
/** For a later discussion. The ranking never reads it. */
export const MSF_LINKS = { direct: "Direct", possible: "Possible", none: "None seen yet" } as const;
export const PUBLISHER_TYPES = {
  government: "Government",
  research_institute: "Research institute",
  university: "University",
  journal: "Peer-reviewed journal",
  international_body: "International body",
  media: "Established media",
  state_media: "State media",
  company_research: "Company research",
  university_releases: "University releases",
} as const;
export type Field = keyof typeof FIELDS;
export type Stage = keyof typeof STAGES;

/** The code whose name is `name`, ignoring case and outer spaces, or null. */
export function codeNamed<T extends Record<string, string>>(list: T, name: string | null | undefined): (keyof T & string) | null;
```

`codeNamed(FIELDS, "security and privacy")` is `"security"`; `codeNamed(STAGES, "early use")` is `"early_use"`.

## Shared helpers

```ts
// util.ts
/** Lower-case words and digits joined by single spaces. Two titles with the same key are the same title. */
export function textKey(text: string): string;
/** textKey with a final "s" taken off every word longer than 3 letters, so "Quantum networks" equals "quantum network". */
export function technologyKey(name: string): string;

// week.ts
export function weekStartFor(now: Date, tz: string): string; // the Monday, YYYY-MM-DD
export function weekStartUtc(weekStart: string, tz: string): Date;

// quotes.ts
export function normaliseQuoteText(text: string): string;
export function quoteFound(quote: string, text: string, threshold?: number): boolean; // threshold 90
```

`textKey` is `text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()`.

## Tables

In `db/schema.ts`. `now` and `ts` are the helpers already at the top of that file.

```ts
/** Publishers the scan reads, from seed/publishers.yaml. The dashboard calls them sources. */
export const publishers = sqliteTable("publishers", {
  id: integer().primaryKey({ autoIncrement: true }),
  name: text().notNull().unique(),
  homepage: text().notNull(),
  type: text().notNull(), // a PUBLISHER_TYPES code
  country: text().notNull(),
  language: text().notNull(),
  note: text(),
  enabled: integer({ mode: "boolean" }).notNull().default(true),
  created_at: ts("created_at").notNull().$defaultFn(now),
});

/** The addresses read for each publisher. */
export const feeds = sqliteTable(
  "feeds",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    publisher_id: integer()
      .notNull()
      .references(() => publishers.id),
    url: text().notNull().unique(),
    kind: text().notNull(), // feed | page | pubmed
    name: text(), // the journal, when one publisher entry covers several
    links: text(), // page only: the pattern article addresses match
    country: text(), // pubmed only: the author country searched
    enabled: integer({ mode: "boolean" }).notNull().default(true),
    etag: text(),
    last_modified: text(),
    last_polled_at: ts("last_polled_at"),
    last_new_at: ts("last_new_at"),
    last_error: text(),
    created_at: ts("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("ix_feeds_publisher").on(t.publisher_id)],
);

export const technologies = sqliteTable("technologies", {
  id: integer().primaryKey({ autoIncrement: true }),
  name: text().notNull().unique(),
  name_key: text().notNull().unique(), // technologyKey(name)
  field: text().notNull(), // a FIELDS code
  description: text(),
  stage: text().notNull(), // a STAGES code
  msf_link: text(), // an MSF_LINKS code; null until labelled. Never read by the ranking.
  origin: text().notNull(), // register | scan
  enabled: integer({ mode: "boolean" }).notNull().default(true),
  first_seen_at: ts("first_seen_at").notNull().$defaultFn(now),
});

export const publications = sqliteTable(
  "publications",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    url: text().notNull().unique(),
    feed_id: integer().references(() => feeds.id), // null for an original found through a news story
    publisher_id: integer().references(() => publishers.id), // null when the publisher is not in the register
    via_id: integer().references((): AnySQLiteColumn => publications.id), // the news story that led to this original
    publisher_name: text().notNull(),
    publisher_type: text().notNull(),
    country: text(),
    language: text(),
    title: text().notNull(),
    title_key: text().notNull(), // titleKey(title)
    title_english: text(),
    summary: text().notNull().default(""),
    page_text: text(),
    needs_page: integer({ mode: "boolean" }).notNull().default(false),
    published_at: ts("published_at"),
    date_kind: text().notNull(), // published | found | unknown
    discovered_at: ts("discovered_at").notNull().$defaultFn(now),
    status: text().notNull().default("new"), // new | sorted | not_emerging | too_old | sort_failed
    sort_attempts: integer().notNull().default(0),
    field: text(),
    technology_id: integer().references(() => technologies.id),
    new_technology: text(), // a name proposed by the model, until the publication passes the check
    stage: text(),
    advance: integer(),
    movement: integer(),
    reach: integer(),
    score: integer(),
    finding: text(), // the sort's one sentence on what is new
    check_passed: integer({ mode: "boolean" }), // null until checked
    check_reason: text(),
    checked_at: ts("checked_at"),
    read_from: text(), // full | summary
    whats_new: text(),
    application: text(),
    main_limit: text(),
  },
  (t) => [
    index("ix_publications_status").on(t.status),
    index("ix_publications_title_key").on(t.title_key),
    index("ix_publications_technology").on(t.technology_id),
  ],
);

export const listEntries = sqliteTable(
  "list_entries",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    week_start: text().notNull(), // YYYY-MM-DD, the local Monday
    position: integer().notNull(), // from 1
    publication_id: integer()
      .notNull()
      .unique()
      .references(() => publications.id),
    created_at: ts("created_at").notNull().$defaultFn(now),
  },
  (t) => [uniqueIndex("uq_list_entries_week_position").on(t.week_start, t.position)],
);
```

Row types, at the end of the file:

```ts
export type Publisher = typeof publishers.$inferSelect;
export type Feed = typeof feeds.$inferSelect;
export type Technology = typeof technologies.$inferSelect;
export type Publication = typeof publications.$inferSelect;
export type NewPublication = typeof publications.$inferInsert;
export type ListEntry = typeof listEntries.$inferSelect;
```

Values of `publications.status`:

| Status | Meaning |
|---|---|
| `new` | waiting for its page or for the sort |
| `sorted` | emerging, with scores |
| `not_emerging` | the sort said no |
| `too_old` | its page shows a date more than 90 days ago |
| `no_date` | no date could be found |
| `sort_failed` | the sort failed three times |

`date_kind` is `published` (the publisher's date), `found` (no date given, so `published_at` is when the scan found it, or
the date of the news story that led to it) or
`unknown` (`published_at` is null).

## Register

```ts
// seed/register.ts
export type SeedCounts = { publishers: number; feeds: number; technologies: number; disabled: number };
export function loadRegister(db: Db, paths?: { publishers?: string; technologies?: string }): SeedCounts;
```

## Readers

```ts
// discover/page.ts
export type PageLink = { url: string; title: string; published_at: Date | null };
export function findDate(text: string): Date | null;
export function readLinks(html: string, baseUrl: string, links: string): PageLink[];
export function pageDate(html: string): Date | null;
export function outsideLinks(articleHtml: string, baseUrl: string): { text: string; url: string }[];

// discover/pubmed.ts
export type Paper = { url: string; title: string; journal: string; abstract: string; country: string; published_at: Date | null };
export function parsePapers(xml: string, searchedCountry: string): Paper[];
export function searchPapers(fetcher: Fetcher, country: string, from: Date, to: Date): Promise<Paper[]>;
```

## Collect and open pages

```ts
// collect.ts
export const COLLECT_DAYS = 90;
export type FeedItem = {
  url: string;
  title: string;
  summary: string; // plain text, "" when the source gives none
  published_at: Date | null;
  publisher_name: string | null; // set for PubMed papers: the journal
  country: string | null; // set for PubMed papers: the authors' country
};
/** Reads one feed without saving anything; null when it has not changed. Throws when it cannot be read. */
export function readFeed(fetcher: Fetcher, feed: Feed, now: Date): Promise<{ items: FeedItem[]; etag: string | null; last_modified: string | null } | null>;
export type CollectStats = { feeds_read: number; feeds_failed: number; new_publications: number; errors: string[] };
export function collect(db: Db, fetcher: Fetcher, now: Date): Promise<CollectStats>;

// fetch/text.ts
export type PageText = { title: string | null; text: string | null; html: string | null; published_at: Date | null };

// fetch/pages.ts
export const MAX_TEXT_CHARS = 30_000;
export type PageContent = {
  url: string; // after redirects
  title: string | null;
  text: string; // at most MAX_TEXT_CHARS
  published_at: Date | null;
  links: { text: string; url: string }[]; // to other sites, from the article itself
};
/** Reads an article page or PDF. Throws FetchError when it cannot be opened or has no text. */
export function readPage(fetcher: Fetcher, url: string): Promise<PageContent>;
export type PageStats = { pages_opened: number; pages_failed: number };
export function openPages(db: Db, fetcher: Fetcher, limit: number, now: Date): Promise<PageStats>;
```

## Ask the model

```ts
// ask.ts
export type Purpose = "sort" | "check" | "original" | "label";
/** Thrown when the model gave no usable reply twice. */
export class ModelError extends Error {}
/** One question, asked again once after an LLMError or a ZodError from `parse`. Every call is saved in llm_calls. */
export function askModel<T>(
  db: Db,
  llm: LLMClient,
  req: { purpose: Purpose; prompt: string; system: string; user: string; maxTokens?: number; parse: (data: unknown) => T },
): Promise<T>;
```

`prompt` is the prompt file's name without `.md`, such as `sort_v1`, saved as `prompt_version`.

## Technologies

```ts
// technologies.ts
/** The technology with this name's technologyKey, switched on or off, or undefined. */
export function findTechnology(db: Db, name: string): Technology | undefined;
/** The prompt text with {{technologies}} replaced by every technology followed: "A"; "B"; "C", ordered by name. */
export function promptWithTechnologies(db: Db, prompt: string): string;
```

## Sort

```ts
// sort.ts
export function sourcePoints(publisherType: string): number; // 5 for company_research and state_media, else 10
export function scoreOf(parts: { advance: number; movement: number; reach: number }, publisherType: string): number;
export type SortStats = { sorted: number; emerging: number; sort_failed: number };
export function sortPending(db: Db, llm: LLMClient, concurrency: number): Promise<SortStats>;
```

## Select

```ts
// select.ts
export const LIST_SIZE = 10;
export const MAX_PER_FIELD = 2;
export const MIN_SCORE = 50;
export type Candidate = {
  id: number;
  field: string;
  technology: string; // the technologyKey of its technology, or of the new one proposed
  score: number;
  source_points: number;
  published_at: Date;
  check_passed: boolean | null;
};
/** The list, highest first. */
export function chooseList(candidates: readonly Candidate[]): Candidate[];
export function loadCandidates(db: Db, now: Date, windowDays: number): Candidate[];
```

## Check

```ts
// original.ts
export type OriginalResult = { kind: "none" } | { kind: "listed" } | { kind: "found"; publication: Publication; content: PageContent };
export function findOriginal(db: Db, fetcher: Fetcher, llm: LLMClient, story: Publication, page: PageContent, now: Date): Promise<OriginalResult>;

// check.ts
export type CheckOutcome = "passed" | "failed" | "error"; // error: the model gave no usable reply, and nothing is saved
export function checkPublication(db: Db, fetcher: Fetcher, llm: LLMClient, id: number, now: Date): Promise<CheckOutcome>;
```

When a news story's original passes, the original has `check_passed` true, the story has it false, and the outcome is
`passed`.

## Weekly list and labels

```ts
// weekly.ts
export type ListStats = {
  list_week: string;
  list_made: boolean; // false when the week already had its list, or nothing passed
  listed: number; // entries added in this run
  checked: number;
  check_failed: number;
  check_errors: number;
};
export function makeWeeklyList(db: Db, fetcher: Fetcher, llm: LLMClient, now: Date, timezone: string): Promise<ListStats>;

// label.ts
/** Returns how many technologies were labelled. Throws ModelError when the model gave no usable reply. */
export function labelTechnologies(db: Db, llm: LLMClient): Promise<number>;
```

## Run

```ts
// pipeline.ts
export type PipelineDeps = { fetcher?: Fetcher; llm?: LLMClient; nowFn?: () => Date; skipCollect?: boolean };
export type RunSummary = { run_id: number | null; status: "success" | "failed" | "skipped"; stats: Record<string, unknown>; error: string | null };
export function runPipeline(db: Db, settings: Settings, deps?: PipelineDeps): Promise<RunSummary>;
```

`stats` holds every key of `CollectStats`, `PageStats`, `SortStats` and `ListStats`, plus `labelled`, `llm_input_tokens`,
`llm_output_tokens` and `errors`.

## API

Every route needs a signed-in user (401 `Not signed in`), and answers JSON. Times are ISO strings from `iso()`. Names such
as `"Quantum"` are sent, never codes, except `status` in `SourceView` and `date_kind`. The backend types live in
`api/scan-views.ts` and the same types in `frontend/src/api/types.ts`.

| Route | Answer |
|---|---|
| `GET /api/list` | `WeeklyList` for the latest week, or an empty one (`week_start: null`, `entries: []`) |
| `GET /api/list?week=2027-01-04` | `WeeklyList` for that week; 404 `No list for that week` |
| `GET /api/technologies` | `{ technologies: TechnologyRow[] }`, switched-on ones by name |
| `GET /api/technologies/:id` | `TechnologyDetail`; 404 `Technology not found` |
| `GET /api/sources` | `{ sources: SourceView[] }`, switched-on ones: failed, quiet, not read, working; by name within each |

```ts
export type TechnologyLink = { id: number; name: string; is_new: boolean; msf_link: string | null };
export type ListEntryView = {
  position: number;
  id: number; // the publication
  title: string;
  title_english: string | null;
  url: string;
  publisher: string;
  publisher_type: string;
  country: string | null; // a code such as "GB"
  published_at: string | null;
  date_kind: "published" | "found" | "unknown";
  via: { publisher: string; url: string } | null; // the news story it was found through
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
  weeks: string[]; // every week with a list, newest first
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
  summary: string; // whats_new when checked, else the sort's sentence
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
  errors: string[]; // one for each feed that failed last time
  last_read_at: string | null;
  last_new_at: string | null;
};
```
