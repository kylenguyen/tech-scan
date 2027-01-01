import { and, desc, eq, gt } from "drizzle-orm";
import { ModelError } from "./ask.ts";
import { collect } from "./collect.ts";
import type { Settings } from "./config.ts";
import { utcnow, type Db } from "./db/index.ts";
import { llmCalls, runs } from "./db/schema.ts";
import { Fetcher } from "./fetch/http.ts";
import { openPages } from "./fetch/pages.ts";
import { labelTechnologies } from "./label.ts";
import { DeepSeekClient, type LLMClient } from "./llm.ts";
import { sortPending } from "./sort.ts";
import { makeWeeklyList } from "./weekly.ts";

export type RunSummary = {
  run_id: number | null;
  status: "success" | "failed" | "skipped";
  stats: Record<string, unknown>;
  error: string | null;
};

export type PipelineDeps = {
  fetcher?: Fetcher;
  llm?: LLMClient;
  nowFn?: () => Date;
  skipCollect?: boolean;
};

export async function runPipeline(
  db: Db,
  settings: Settings,
  deps: PipelineDeps = {},
): Promise<RunSummary> {
  const now = (deps.nowFn ?? utcnow)();
  const cutoff = new Date(now.getTime() - 6 * 3_600_000);
  const active = db
    .select({ id: runs.id })
    .from(runs)
    .where(and(eq(runs.status, "running"), gt(runs.started_at, cutoff)))
    .limit(1)
    .get();
  if (active) {
    return { run_id: null, status: "skipped", stats: {}, error: "Another run is in progress" };
  }

  const run = db
    .insert(runs)
    .values({ status: "running", started_at: now })
    .returning({ id: runs.id })
    .get();
  const runId = run.id;

  const maxLlmId =
    db.select({ id: llmCalls.id }).from(llmCalls).orderBy(desc(llmCalls.id)).limit(1).get()?.id ?? 0;

  const stats: Record<string, unknown> = {
    feeds_read: 0,
    feeds_failed: 0,
    new_publications: 0,
    pages_opened: 0,
    pages_failed: 0,
    sorted: 0,
    emerging: 0,
    sort_failed: 0,
    list_week: null,
    list_made: false,
    listed: 0,
    checked: 0,
    check_failed: 0,
    check_errors: 0,
    labelled: 0,
    llm_input_tokens: 0,
    llm_output_tokens: 0,
    errors: [],
  };

  function sumLlmTokens(): void {
    const rows = db
      .select({ input: llmCalls.input_tokens, output: llmCalls.output_tokens })
      .from(llmCalls)
      .where(gt(llmCalls.id, maxLlmId))
      .all();
    let input = 0;
    let output = 0;
    for (const row of rows) {
      input += row.input;
      output += row.output;
    }
    stats.llm_input_tokens = input;
    stats.llm_output_tokens = output;
  }

  try {
    const fetcher =
      deps.fetcher ??
      new Fetcher({
        userAgent: settings.userAgent,
        timeoutS: settings.requestTimeoutS,
        perDomainDelayS: settings.perDomainDelayS,
      });
    let llm = deps.llm;
    if (!llm) {
      if (settings.deepseekApiKey === "") throw new Error("DEEPSEEK_API_KEY is not set");
      llm = new DeepSeekClient({
        apiKey: settings.deepseekApiKey,
        baseUrl: settings.deepseekBaseUrl,
        model: settings.deepseekModel,
      });
    }

    if (!deps.skipCollect) {
      const collected = await collect(db, fetcher, now);
      stats.feeds_read = collected.feeds_read;
      stats.feeds_failed = collected.feeds_failed;
      stats.new_publications = collected.new_publications;
      stats.errors = collected.errors.slice(0, 50);
    }

    const pages = await openPages(db, fetcher, settings.maxFetchPerRun, now);
    stats.pages_opened = pages.pages_opened;
    stats.pages_failed = pages.pages_failed;

    const sorted = await sortPending(db, llm, settings.llmConcurrency);
    stats.sorted = sorted.sorted;
    stats.emerging = sorted.emerging;
    stats.sort_failed = sorted.sort_failed;

    const list = await makeWeeklyList(db, fetcher, llm, now, settings.timezone);
    stats.list_week = list.list_week;
    stats.list_made = list.list_made;
    stats.listed = list.listed;
    stats.checked = list.checked;
    stats.check_failed = list.check_failed;
    stats.check_errors = list.check_errors;

    try {
      stats.labelled = await labelTechnologies(db, llm);
    } catch (err) {
      if (!(err instanceof ModelError)) throw err;
      const errors = stats.errors as string[];
      stats.errors = [...errors, `Labelling failed: ${err.message}`].slice(0, 50);
    }

    sumLlmTokens();
    const finishedAt = (deps.nowFn ?? utcnow)();
    db.update(runs)
      .set({ status: "success", finished_at: finishedAt, stats })
      .where(eq(runs.id, runId))
      .run();
    return { run_id: runId, status: "success", stats, error: null };
  } catch (err) {
    const text = ((err instanceof Error ? err.stack : undefined) ?? String(err)).slice(-2000);
    sumLlmTokens();
    const finishedAt = (deps.nowFn ?? utcnow)();
    db.update(runs)
      .set({ status: "failed", finished_at: finishedAt, stats, error: text })
      .where(eq(runs.id, runId))
      .run();
    return { run_id: runId, status: "failed", stats, error: text };
  }
}
