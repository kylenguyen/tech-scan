import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import YAML from "yaml";
import { z } from "zod";
import type { Db } from "../db/index.ts";
import { documents, extractions, initiatives, queries, sources } from "../db/schema.ts";
import { EvidenceSchema } from "../extract/schema.ts";
import { nameKey } from "../resolve.ts";
import { AREAS, codes, KINDS, PILLARS, PROFESSIONAL_TASKS, STAGES, TECH_TYPES } from "../taxonomy.ts";
import { InputError } from "../util.ts";

export const DEFAULT_SOURCES = fileURLToPath(new URL("./sources.yaml", import.meta.url));
export const DEFAULT_KNOWN_TOOLS = fileURLToPath(new URL("./known_tools.yaml", import.meta.url));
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
  lane: z.enum(codes(KINDS)).default("initiative"),
  enabled: z.boolean().default(true),
});

const QuerySeed = z.strictObject({
  text: z.string().min(3),
  pillar: z.enum(codes(PILLARS)),
  language: z.enum(LANGUAGES),
  engines: z.array(z.enum(["gdelt", "openalex"])).min(1),
  lane: z.enum(codes(KINDS)).default("initiative"),
  enabled: z.boolean().default(true),
});

const KnownToolSeed = z.strictObject({
  name: z.string().min(2),
  org: z.string().nullable(),
  stage: z.enum(codes(STAGES)),
  pillars: z.array(z.enum(codes(PILLARS))).min(1),
  areas: z.array(z.enum(codes(AREAS))),
  professional_tasks: z.array(z.enum(codes(PROFESSIONAL_TASKS))),
  tech_types: z.array(z.enum(codes(TECH_TYPES))),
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
            lane: row.lane,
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
            lane: row.lane,
            enabled: row.enabled,
          },
        })
        .run();
    }
  });
  return { sources: sourceRows.length, queries: queryRows.length };
}

/** Adds the Singapore tools that are not in the library yet, with their source page; returns how many were added. */
export function loadKnownTools(db: Db, path = DEFAULT_KNOWN_TOOLS): number {
  const tools = parseFile(path, KnownToolSeed);
  return db.transaction((tx) => {
    const known = new Set(
      tx
        .select({ name: initiatives.name })
        .from(initiatives)
        .where(eq(initiatives.country, "SG"))
        .all()
        .map((row) => nameKey(row.name)),
    );
    let added = 0;
    for (const tool of tools) {
      if (known.has(nameKey(tool.name))) continue;
      const created = tx
        .insert(initiatives)
        .values({
          name: tool.name,
          country: "SG",
          implementing_org: tool.org,
          summary: tool.summary,
          stage: tool.stage,
          pillars: tool.pillars,
          areas: tool.areas,
          professional_tasks: tool.professional_tasks,
          tech_types: tool.tech_types,
        })
        .returning({ id: initiatives.id })
        .get();
      const page =
        tx.select({ id: documents.id }).from(documents).where(eq(documents.url, tool.source_url)).get() ??
        tx
          .insert(documents)
          .values({ url: tool.source_url, title: "MSF: tools in use in Singapore", language: "en", status: "extracted" })
          .returning({ id: documents.id })
          .get();
      tx.insert(extractions)
        .values({
          document_id: page.id,
          initiative_id: created.id,
          data: EvidenceSchema.parse({
            initiative_name: tool.name,
            country: "SG",
            implementing_org: tool.org,
            pillars: tool.pillars,
            what_it_does: tool.summary,
            stage: tool.stage,
          }),
          model: "seed",
          prompt_version: "known_tools",
        })
        .run();
      added += 1;
    }
    return added;
  });
}
