import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const SettingsSchema = z.object({
  dataDir: z.string().default(join(homedir(), ".local", "share", "techscan")),
  databasePath: z.string().nullable().default(null),
  deepseekApiKey: z.string().default(""),
  deepseekBaseUrl: z.string().default("https://api.deepseek.com"),
  deepseekModel: z.string().default("deepseek-flash"),
  /** Optional free key from openalex.org; without one, searches are refused at busy times. */
  openalexApiKey: z.string().default(""),
  llmConcurrency: z.coerce.number().int().min(1).default(8),
  embedModel: z.string().default("Xenova/paraphrase-multilingual-mpnet-base-v2"),
  embedDtype: z.enum(["q8", "fp32"]).default("q8"),
  userAgent: z.string().default("TechScan/0.1 (personal research crawler)"),
  requestTimeoutS: z.coerce.number().positive().default(30),
  perDomainDelayS: z.coerce.number().min(0).default(2),
  maxFetchPerRun: z.coerce.number().int().min(0).default(400),
  maxLlmDocsPerRun: z.coerce.number().int().min(0).default(300),
  /** Share of each run's pages and model calls kept for the technology lane. */
  techShare: z.coerce.number().min(0).max(1).default(0.3),
  maxItemsPerSource: z.coerce.number().int().min(1).default(20),
  runIntervalHours: z.coerce.number().positive().default(24),
  timezone: z.string().default("Asia/Singapore"),
  queueSize: z.coerce.number().int().min(1).default(35),
  /** How many of the queueSize weekly items are new technologies. */
  queueTechSize: z.coerce.number().int().min(0).default(10),
  staticDir: z.string().nullable().default(null),
  sessionDays: z.coerce.number().int().min(1).default(30),
  cookieSecure: z.stringbool().default(false),
});

export type Settings = z.infer<typeof SettingsSchema>;

/** TECHSCAN_<KEY IN UPPER SNAKE CASE>, for example dataDir -> TECHSCAN_DATA_DIR. */
export function envName(key: string): string {
  return "TECHSCAN_" + key.replace(/[A-Z]/g, (c) => "_" + c).toUpperCase();
}

export function loadSettings(env: NodeJS.ProcessEnv = process.env, overrides: Partial<Settings> = {}): Settings {
  const raw: Record<string, string> = {};
  for (const key of Object.keys(SettingsSchema.shape)) {
    const value = env[envName(key)];
    if (value !== undefined && value !== "") raw[key] = value;
  }
  if (env.DEEPSEEK_API_KEY) raw.deepseekApiKey = env.DEEPSEEK_API_KEY;
  return { ...SettingsSchema.parse(raw), ...overrides };
}

export function dbPath(settings: Settings): string {
  return settings.databasePath ?? join(settings.dataDir, "techscan.db");
}

export function snapshotDir(settings: Settings): string {
  return join(settings.dataDir, "snapshots");
}

export function modelCacheDir(settings: Settings): string {
  return join(settings.dataDir, "models");
}
