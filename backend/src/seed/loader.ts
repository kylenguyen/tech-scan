import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { z } from "zod";
import type { Db } from "../db/index.ts";
import { queries, sources } from "../db/schema.ts";
import { codes, PILLARS } from "../taxonomy.ts";
import { InputError } from "../util.ts";

export const DEFAULT_SOURCES = fileURLToPath(new URL("./sources.yaml", import.meta.url));
export const DEFAULT_QUERIES = fileURLToPath(new URL("./queries.yaml", import.meta.url));

const LANGUAGES = ["en", "zh", "ja", "ko"] as const;

const SourceSeed = z.strictObject({
  name: z.string(),
  url: z.string(),
  kind: z.literal("rss"),
  country: z.string().min(2).max(3),
  language: z.enum(LANGUAGES),
  tier: z.number().int().min(0).max(8),
  pillars: z.array(z.enum(codes(PILLARS))).min(1),
  enabled: z.boolean().default(true),
});

const QuerySeed = z.strictObject({
  text: z.string().min(3),
  pillar: z.enum(codes(PILLARS)),
  language: z.enum(LANGUAGES),
  engines: z.array(z.enum(["gdelt", "openalex"])).min(1),
  enabled: z.boolean().default(true),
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

export function loadSeed(
  db: Db,
  sourcesPath = DEFAULT_SOURCES,
  queriesPath = DEFAULT_QUERIES,
): { sources: number; queries: number } {
  const sourceRows = parseFile(sourcesPath, SourceSeed);
  const queryRows = parseFile(queriesPath, QuerySeed);
  db.transaction((tx) => {
    for (const row of sourceRows) {
      tx.insert(sources)
        .values(row)
        .onConflictDoUpdate({
          target: sources.url,
          set: {
            name: row.name,
            kind: row.kind,
            country: row.country,
            language: row.language,
            tier: row.tier,
            pillars: row.pillars,
            enabled: row.enabled,
          },
        })
        .run();
    }
    for (const row of queryRows) {
      tx.insert(queries)
        .values(row)
        .onConflictDoUpdate({
          target: queries.text,
          set: {
            pillar: row.pillar,
            language: row.language,
            engines: row.engines,
            enabled: row.enabled,
          },
        })
        .run();
    }
  });
  return { sources: sourceRows.length, queries: queryRows.length };
}
