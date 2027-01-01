import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { expect, it } from "vitest";
import { initDb, MIGRATIONS_DIR, openDb } from "../src/db/index.ts";
import { tempDir } from "./helpers.ts";

it("removes programmes and the news search, and keeps technologies with their history", () => {
  const before = tempDir();
  cpSync(MIGRATIONS_DIR, before, { recursive: true });
  const journalPath = join(before, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  writeFileSync(journalPath, JSON.stringify({ ...journal, entries: journal.entries.slice(0, 2) }));
  const db = openDb(":memory:");
  migrate(db, { migrationsFolder: before });

  const lists = "pillars, areas, professional_tasks, ecosystem_mechanisms, tech_types, partners, vendors, funders, risks, risk_reasons, scores, score_reasons, needs_scoring, first_seen_at, updated_at";
  const values = "'[]','[]','[]','[]','[]','[]','[]','[]','[]','[]','{}','{}',0,0,0";
  db.$client.exec(`
    INSERT INTO users VALUES (1, 'kyle', 'x', 'reviewer', 0);
    INSERT INTO sources (id, name, url, kind, country, language, tier, pillars, lane, enabled, created_at) VALUES
      (1, 'News', 'n', 'rss', 'GB', 'en', 2, '[]', 'initiative', 1, 0), (2, 'Tech', 't', 'rss', 'GB', 'en', 2, '[]', 'technology', 1, 0);
    INSERT INTO queries (id, text, pillar, language, engines, lane, enabled) VALUES
      (1, 'fund', 'C', 'en', '["gdelt"]', 'initiative', 1), (2, 'robot', 'A', 'en', '["gdelt"]', 'technology', 1);
    INSERT INTO documents (id, url, source_id, query_id, status, text, discovered_at) VALUES
      (1, 'programme', 1, NULL, 'extracted', 'x', 0), (2, 'tech', 2, NULL, 'extracted', 'x', 0),
      (3, 'programme search', NULL, 1, 'new', NULL, 0), (4, 'news search', NULL, 2, 'new', NULL, 0),
      (5, 'paper', NULL, 2, 'new', 'x', 0), (6, 'known tools page', NULL, NULL, 'extracted', NULL, 0);
    INSERT INTO initiatives (id, kind, name, checklist, ${lists}) VALUES
      (1, 'initiative', 'Programme', '[]', ${values}),
      (2, 'technology', 'HomeSense', '[{"item":"pillar_fit","answer":"yes","note":""}]', ${values}),
      (3, 'initiative', 'Scribe', '[]', ${values});
    INSERT INTO extractions (document_id, initiative_id, data, dropped_fields, model, prompt_version, created_at) VALUES
      (1, 1, '{"kind":"initiative"}', '[]', 'm', 'extract_v1', 0), (2, 2, '{"kind":"technology"}', '[]', 'm', 'extract_tech_v1', 0),
      (1, NULL, '{}', '[]', 'm', 'extract_v1', 0), (6, 3, '{}', '[]', 'seed', 'known_tools', 0);
    INSERT INTO initiative_events (initiative_id, kind, to_stage, document_id, occurred_at) VALUES
      (1, 'first_seen', 'pilot', 1, 0), (2, 'first_seen', NULL, 2, 0);
    INSERT INTO labels (initiative_id, user_id, label, created_at) VALUES (1, 1, 'file', 0), (2, 1, 'shortlist', 0);
    INSERT INTO queue_items (week_start, initiative_id, position, reason, status) VALUES
      ('2026-12-21', 1, 1, 'top', 'done'), ('2026-12-21', 2, 2, 'top', 'done');
    INSERT INTO llm_calls (purpose, model, prompt_version, input_tokens, output_tokens, ok, document_id, initiative_id, created_at) VALUES
      ('extract', 'm', 'v', 7, 1, 1, 1, NULL, 0), ('assess', 'm', 'v', 7, 1, 1, NULL, 1, 0), ('assess', 'm', 'v', 7, 1, 1, NULL, 2, 0);
  `);

  initDb(db);

  const all = (query: string) => db.$client.prepare(query).pluck().all();
  expect(all("SELECT name FROM initiatives")).toEqual(["HomeSense"]);
  expect(all("SELECT checklist FROM initiatives")[0]).toContain('"practical_use"');
  for (const table of ["extractions", "initiative_events", "labels", "queue_items"]) {
    expect(all(`SELECT initiative_id FROM ${table}`), table).toEqual([2]);
  }
  expect(all("SELECT url FROM documents ORDER BY id")).toEqual(["tech", "paper"]);
  expect(all("SELECT name FROM sources")).toEqual(["Tech"]);
  expect(all("SELECT text FROM queries")).toEqual(["robot"]);
  expect(all("SELECT initiative_id FROM llm_calls ORDER BY id")).toEqual([null, null, 2]);
  expect(all("SELECT document_id FROM llm_calls WHERE document_id IS NOT NULL")).toEqual([]);
  expect(db.$client.pragma("foreign_key_check")).toEqual([]);
});
