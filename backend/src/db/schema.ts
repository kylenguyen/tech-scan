import { blob, index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { Kind } from "../taxonomy.ts";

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
  kind: text().notNull().default("rss"),
  country: text().notNull(),
  language: text().notNull(),
  tier: integer().notNull(),
  pillars: list("pillars"),
  lane: text().$type<Kind>().notNull().default("initiative"),
  enabled: integer({ mode: "boolean" }).notNull().default(true),
  etag: text(),
  last_modified: text(),
  last_polled_at: ts("last_polled_at"),
  created_at: ts("created_at").notNull().$defaultFn(now),
});

export const queries = sqliteTable("queries", {
  id: integer().primaryKey({ autoIncrement: true }),
  text: text().notNull().unique(),
  pillar: text().notNull(),
  language: text().notNull(),
  engines: list("engines"),
  lane: text().$type<Kind>().notNull().default("initiative"),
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

export const initiatives = sqliteTable(
  "initiatives",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    kind: text().$type<Kind>().notNull().default("initiative"),
    name: text().notNull(),
    country: text(),
    implementing_org: text(),
    summary: text(),
    problem_addressed: text(),
    target_population: text(),
    pillars: list("pillars"),
    areas: list("areas"),
    professional_tasks: list("professional_tasks"),
    ecosystem_mechanisms: list("ecosystem_mechanisms"),
    tech_types: list("tech_types"),
    // Technologies only: areas and readiness are read from the page; problems and use_idea are the model's assessment.
    tech_areas: text({ mode: "json" }).$type<string[]>().notNull().default([]),
    readiness: text(),
    problems: text({ mode: "json" }).$type<string[]>().notNull().default([]),
    use_idea: text(),
    partners: list("partners"),
    vendors: list("vendors"),
    funders: list("funders"),
    risks: list("risks"),
    stage: text(),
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
    kind: text().notNull(), // first_seen | stage_change | evidence_added
    from_stage: text(),
    to_stage: text(),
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
    reason: text().notNull(), // top | uncertain | explore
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
