import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { and, eq, notInArray } from "drizzle-orm";
import YAML from "yaml";
import { z } from "zod";
import type { Db } from "../db/index.ts";
import { queries, sources } from "../db/schema.ts";
import { InputError } from "../util.ts";

export const DEFAULT_SOURCES = fileURLToPath(new URL("./sources.yaml", import.meta.url));
const KNOWN_TOOLS_PATH = fileURLToPath(new URL("./known_tools.yaml", import.meta.url));
export const DEFAULT_QUERIES = fileURLToPath(new URL("./queries.yaml", import.meta.url));

const LANGUAGES = ["en", "zh", "ja", "ko"] as const;

const SourceSeed = z.strictObject({
  name: z.string(),
  url: z.string(),
  country: z.string().min(2).max(3),
  language: z.enum(LANGUAGES),
});

const QuerySeed = z.strictObject({
  text: z.string().min(3),
  language: z.enum(LANGUAGES),
});

const KnownToolSeed = z.strictObject({
  name: z.string().min(2),
  org: z.string().nullable(),
  summary: z.string().min(10),
  source_url: z.url(),
});

function parseFile<T>(path: string, schema: z.ZodType<T>): T[] {
  const data: unknown = YAML.parse(readFileSync(path, "utf8"));
  const file = basename(path);
  if (!Array.isArray(data)) throw new InputError(`Invalid seed file ${file}: expected a list`);
  return data.map((entry, index) => {
    const result = schema.safeParse(entry);
    if (!result.success) {
      const details = result.error.issues
        .map((issue) => `${issue.path.length > 0 ? issue.path.join(".") : "(root)"}: ${issue.message}`)
        .join("; ");
      throw new InputError(`Invalid seed entry ${index} in ${file}: ${details}`);
    }
    return result.data;
  });
}

/** Tools already used or planned in Singapore's social services; the model marks finds that do the same job. */
export const KNOWN_TOOLS = parseFile(KNOWN_TOOLS_PATH, KnownToolSeed);

/** Adds new sources and queries, updates those listed, and switches off any no longer in the files. */
export function loadSeed(
  db: Db,
  sourcesPath = DEFAULT_SOURCES,
  queriesPath = DEFAULT_QUERIES,
): { sources: number; queries: number; disabled: number } {
  const sourceRows = parseFile(sourcesPath, SourceSeed);
  const queryRows = parseFile(queriesPath, QuerySeed);
  const disabled = db.transaction((tx) => {
    for (const row of sourceRows) {
      const set = { ...row, enabled: true };
      tx.insert(sources).values(set).onConflictDoUpdate({ target: sources.url, set }).run();
    }
    for (const row of queryRows) {
      const set = { ...row, enabled: true };
      tx.insert(queries).values(set).onConflictDoUpdate({ target: queries.text, set }).run();
    }
    const urls = sourceRows.map((row) => row.url);
    const texts = queryRows.map((row) => row.text);
    return (
      tx.update(sources).set({ enabled: false }).where(and(eq(sources.enabled, true), notInArray(sources.url, urls))).run()
        .changes +
      tx.update(queries).set({ enabled: false }).where(and(eq(queries.enabled, true), notInArray(queries.text, texts))).run()
        .changes
    );
  });
  return { sources: sourceRows.length, queries: queryRows.length, disabled };
}
