import { blob, index, integer, real, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";

const now = () => new Date();
const ts = (name: string) => integer(name, { mode: "timestamp_ms" });
const list = (name: string) =>
  text(name, { mode: "json" })
    .$type<string[]>()
    .notNull()
    .$defaultFn(() => []);

export const users = sqliteTable("users", {
  id: integer().primaryKey({ autoIncrement: true }),
  username: text().notNull().unique(),
  password_hash: text().notNull(),
  role: text().notNull(),
  created_at: ts("created_at").notNull().$defaultFn(now),
});

export const sessions = sqliteTable("sessions", {
  id: integer().primaryKey({ autoIncrement: true }),
  token_hash: text().notNull().unique(),
  user_id: integer()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  created_at: ts("created_at").notNull().$defaultFn(now),
  expires_at: ts("expires_at").notNull(),
});

export const sources = sqliteTable("sources", {
  id: integer().primaryKey({ autoIncrement: true }),
  name: text().notNull(),
  url: text().notNull().unique(),
  country: text().notNull(),
  language: text().notNull(),
  enabled: integer({ mode: "boolean" }).notNull().default(true),
  etag: text(),
  last_modified: text(),
  last_polled_at: ts("last_polled_at"),
  created_at: ts("created_at").notNull().$defaultFn(now),
});

export const queries = sqliteTable("queries", {
  id: integer().primaryKey({ autoIncrement: true }),
  text: text().notNull().unique(),
  language: text().notNull(),
  enabled: integer({ mode: "boolean" }).notNull().default(true),
  last_run_at: ts("last_run_at"),
});

export const documents = sqliteTable(
  "documents",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    url: text().notNull().unique(),
    source_id: integer().references(() => sources.id),
    query_id: integer().references(() => queries.id),
    title: text(),
    published_at: ts("published_at"),
    language: text(),
    discovered_at: ts("discovered_at").notNull().$defaultFn(now),
    status: text().notNull().default("new"),
    status_detail: text(),
    content_hash: text(),
    content_type: text(),
    snapshot_path: text(),
    fetched_at: ts("fetched_at"),
    text: text(),
  },
  (t) => [index("ix_documents_status").on(t.status), index("ix_documents_content_hash").on(t.content_hash)],
);

export type CheckItem = { item: string; answer: string; note: string };

/** The technologies found. The table keeps the name it had when the scan also tracked programmes. */
export const initiatives = sqliteTable(
  "initiatives",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    name: text().notNull(),
    country: text(),
    implementing_org: text(),
    summary: text(),
    problem_addressed: text(),
    target_population: text(),
    // Technology areas and readiness are read from the page; problems and use_idea are the model's assessment.
    tech_areas: text({ mode: "json" }).$type<string[]>().notNull().default([]),
    readiness: text(),
    problems: text({ mode: "json" }).$type<string[]>().notNull().default([]),
    use_idea: text(),
    partners: list("partners"),
    vendors: list("vendors"),
    funders: list("funders"),
    risks: list("risks"),
    evidence_level: text(),
    start_date: text(),
    scale: text(),
    funding: text(),
    outcomes_claimed: text(),
    embedding: blob({ mode: "buffer" }),
    scores: text({ mode: "json" })
      .$type<Record<string, number>>()
      .notNull()
      .$defaultFn(() => ({})),
    score_reasons: text({ mode: "json" })
      .$type<Record<string, string>>()
      .notNull()
      .$defaultFn(() => ({})),
    checklist: text({ mode: "json" })
      .$type<CheckItem[]>()
      .notNull()
      .$defaultFn(() => []),
    risk_level: text(),
    risk_reasons: list("risk_reasons"),
    priority: real(),
    suggested_label: text(),
    suggested_confidence: real(),
    suggested_reason: text(),
    label: text(),
    labelled_at: ts("labelled_at"),
    needs_scoring: integer({ mode: "boolean" }).notNull().default(true),
    first_seen_at: ts("first_seen_at").notNull().$defaultFn(now),
    updated_at: ts("updated_at").notNull().$defaultFn(now),
  },
  (t) => [index("ix_initiatives_priority").on(t.priority), index("ix_initiatives_label").on(t.label)],
);

export const extractions = sqliteTable(
  "extractions",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    document_id: integer()
      .notNull()
      .references(() => documents.id),
    initiative_id: integer().references(() => initiatives.id),
    data: text({ mode: "json" }).$type<Record<string, unknown>>().notNull(), // Evidence after the quote check
    dropped_fields: list("dropped_fields"),
    model: text().notNull(),
    prompt_version: text().notNull(),
    created_at: ts("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("ix_extractions_document").on(t.document_id), index("ix_extractions_initiative").on(t.initiative_id)],
);

export const initiativeEvents = sqliteTable(
  "initiative_events",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    initiative_id: integer()
      .notNull()
      .references(() => initiatives.id),
    kind: text().notNull(), // first_seen | readiness_change | evidence_added
    from_readiness: text(),
    to_readiness: text(),
    document_id: integer().references(() => documents.id),
    occurred_at: ts("occurred_at").notNull().$defaultFn(now),
  },
  (t) => [index("ix_events_initiative").on(t.initiative_id)],
);

export const labels = sqliteTable(
  "labels",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    initiative_id: integer()
      .notNull()
      .references(() => initiatives.id),
    user_id: integer()
      .notNull()
      .references(() => users.id),
    label: text().notNull(),
    reason_code: text(),
    note: text(),
    suggested_label: text(),
    created_at: ts("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("ix_labels_initiative").on(t.initiative_id)],
);

export const queueItems = sqliteTable(
  "queue_items",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    week_start: text().notNull(), // YYYY-MM-DD, the local Monday
    initiative_id: integer()
      .notNull()
      .references(() => initiatives.id),
    position: integer().notNull(),
    status: text().notNull().default("pending"), // pending | done
  },
  (t) => [
    uniqueIndex("uq_queue_items_week_initiative").on(t.week_start, t.initiative_id),
    index("ix_queue_items_week").on(t.week_start),
  ],
);

export const llmCalls = sqliteTable("llm_calls", {
  id: integer().primaryKey({ autoIncrement: true }),
  purpose: text().notNull(), // extract | merge | assess
  model: text().notNull(),
  prompt_version: text().notNull(),
  input_tokens: integer().notNull().default(0),
  output_tokens: integer().notNull().default(0),
  ok: integer({ mode: "boolean" }).notNull().default(true),
  error: text(),
  document_id: integer().references(() => documents.id),
  initiative_id: integer().references(() => initiatives.id),
  created_at: ts("created_at").notNull().$defaultFn(now),
});

export const runs = sqliteTable("runs", {
  id: integer().primaryKey({ autoIncrement: true }),
  started_at: ts("started_at").notNull().$defaultFn(now),
  finished_at: ts("finished_at"),
  status: text().notNull().default("running"), // running | success | failed
  stats: text({ mode: "json" })
    .$type<Record<string, unknown>>()
    .notNull()
    .$defaultFn(() => ({})),
  error: text(),
});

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

export type Publisher = typeof publishers.$inferSelect;
export type Feed = typeof feeds.$inferSelect;
export type Technology = typeof technologies.$inferSelect;
export type Publication = typeof publications.$inferSelect;
export type NewPublication = typeof publications.$inferInsert;
export type ListEntry = typeof listEntries.$inferSelect;

export type User = typeof users.$inferSelect;
export type UserSession = typeof sessions.$inferSelect;
export type Source = typeof sources.$inferSelect;
export type Query = typeof queries.$inferSelect;
export type Document = typeof documents.$inferSelect;
export type Initiative = typeof initiatives.$inferSelect;
export type NewInitiative = typeof initiatives.$inferInsert;
export type Extraction = typeof extractions.$inferSelect;
export type InitiativeEvent = typeof initiativeEvents.$inferSelect;
export type Label = typeof labels.$inferSelect;
export type QueueItem = typeof queueItems.$inferSelect;
export type LlmCall = typeof llmCalls.$inferSelect;
export type Run = typeof runs.$inferSelect;
