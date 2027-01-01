import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { expect, it } from "vitest";
import { initDb, MIGRATIONS_DIR, openDb } from "../src/db/index.ts";
import { tempDir } from "./helpers.ts";

it("removes the product scan and keeps users, sessions, model calls and the new scan", () => {
  const before = tempDir();
  cpSync(MIGRATIONS_DIR, before, { recursive: true });
  const journalPath = join(before, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  writeFileSync(journalPath, JSON.stringify({ ...journal, entries: journal.entries.slice(0, 4) }));
  const db = openDb(":memory:");
  migrate(db, { migrationsFolder: before });

  db.$client.exec(`
    INSERT INTO users VALUES (1, 'kyle', 'x', 'reviewer', 0);
    INSERT INTO sessions VALUES (1, 'token', 1, 0, 1);
    INSERT INTO sources (id, name, url, country, language, enabled, created_at) VALUES (1, 'Tech', 't', 'GB', 'en', 1, 0);
    INSERT INTO queries (id, text, language, enabled) VALUES (1, 'robot', 'en', 1);
    INSERT INTO documents (id, url, source_id, query_id, status, text, discovered_at) VALUES
      (1, 'tech', 1, NULL, 'extracted', 'x', 0), (2, 'paper', NULL, 1, 'new', 'x', 0);
    INSERT INTO initiatives (id, name, partners, vendors, funders, risks, scores, score_reasons, checklist, risk_reasons,
      needs_scoring, first_seen_at, updated_at) VALUES (1, 'HomeSense', '[]', '[]', '[]', '[]', '{}', '{}', '[]', '[]', 0, 0, 0);
    INSERT INTO extractions (document_id, initiative_id, data, dropped_fields, model, prompt_version, created_at) VALUES
      (1, 1, '{}', '[]', 'm', 'extract_v2', 0);
    INSERT INTO initiative_events (initiative_id, kind, document_id, occurred_at) VALUES (1, 'first_seen', 1, 0);
    INSERT INTO labels (initiative_id, user_id, label, created_at) VALUES (1, 1, 'shortlist', 0);
    INSERT INTO queue_items (week_start, initiative_id, position, status) VALUES ('2026-12-21', 1, 1, 'done');
    INSERT INTO llm_calls (purpose, model, prompt_version, input_tokens, output_tokens, ok, document_id, initiative_id, created_at) VALUES
      ('extract', 'm', 'v', 7, 1, 1, 1, NULL, 0), ('assess', 'm', 'v', 8, 1, 1, NULL, 1, 0);
    INSERT INTO runs (started_at, finished_at, status, stats) VALUES (0, 1, 'success', '{}');
    INSERT INTO publishers (id, name, homepage, type, country, language, enabled, created_at) VALUES
      (1, 'NIST', 'https://www.nist.gov', 'government', 'US', 'en', 1, 0);
  `);

  initDb(db);

  const all = (query: string) => db.$client.prepare(query).pluck().all();
  expect(all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%' ORDER BY name")).toEqual([
    "feeds",
    "list_entries",
    "llm_calls",
    "publications",
    "publishers",
    "runs",
    "sessions",
    "technologies",
    "users",
  ]);
  expect(all("SELECT username FROM users")).toEqual(["kyle"]);
  expect(all("SELECT token_hash FROM sessions")).toEqual(["token"]);
  expect(all("SELECT input_tokens FROM llm_calls ORDER BY id")).toEqual([7, 8]);
  expect(all("SELECT name FROM publishers")).toEqual(["NIST"]);
  expect(all("SELECT id FROM runs")).toEqual([]);
  expect(db.$client.pragma("foreign_key_check")).toEqual([]);
});
