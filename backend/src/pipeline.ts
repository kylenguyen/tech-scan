import { and, desc, eq, gt } from "drizzle-orm";
import { modelCacheDir, snapshotDir, type Settings } from "./config.ts";
import { utcnow, type Db } from "./db/index.ts";
import { llmCalls, runs } from "./db/schema.ts";
import { discoverFeeds } from "./discover/feeds.ts";
import { discoverQueries } from "./discover/search.ts";
import { TransformersEmbedder, type Embedder } from "./embed.ts";
import { extractPending } from "./extract/extractor.ts";
import { fetchPending } from "./fetch/documents.ts";
import { Fetcher, GDELT_HOST } from "./fetch/http.ts";
import { DeepSeekClient, type LLMClient } from "./llm.ts";
import { buildQueue, weekStartFor } from "./queue.ts";
import { resolvePending } from "./resolve.ts";
import { scoreInitiatives } from "./score.ts";

export type RunSummary = {
  run_id: number | null;
  status: "success" | "failed" | "skipped";
  stats: Record<string, unknown>;
  error: string | null;
};

export type PipelineDeps = {
  fetcher?: Fetcher;
  llm?: LLMClient;
  embedder?: Embedder;
  nowFn?: () => Date;
  rng?: () => number;
  skipDiscover?: boolean;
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
    sources_polled: 0,
    queries_run: 0,
    new_documents: 0,
    fetched: 0,
    fetch_failed: 0,
    blocked: 0,
    duplicates: 0,
    rejected: 0,
    extracted: 0,
    not_initiative: 0,
    extract_failed: 0,
    evidence: 0,
    initiatives_new: 0,
    initiatives_merged: 0,
    merge_llm_calls: 0,
    scored: 0,
    queued: 0,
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
        domainDelays: { [GDELT_HOST]: 6 },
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
    const embedder =
      deps.embedder ??
      new TransformersEmbedder(settings.embedModel, modelCacheDir(settings), settings.embedDtype);
    const rng = deps.rng ?? Math.random;

    if (!deps.skipDiscover) {
      const feeds = await discoverFeeds(db, fetcher, now, settings.maxItemsPerSource);
      const queries = await discoverQueries(db, fetcher, now, 25, settings.openalexApiKey);
      stats.sources_polled = feeds.sources_polled;
      stats.queries_run = queries.queries_run;
      stats.new_documents = feeds.new_documents + queries.new_documents;
      stats.errors = [...feeds.errors, ...queries.errors].slice(0, 50);
    }

    const fetched = await fetchPending(
      db,
      fetcher,
      snapshotDir(settings),
      settings.maxFetchPerRun,
      now,
      settings.techShare,
    );
    stats.fetched = fetched.fetched;
    stats.fetch_failed = fetched.failed;
    stats.blocked = fetched.blocked;
    stats.duplicates = fetched.duplicates;

    const extracted = await extractPending(db, llm, {
      limit: settings.maxLlmDocsPerRun,
      concurrency: settings.llmConcurrency,
      techShare: settings.techShare,
    });
    stats.rejected = extracted.rejected;
    stats.extracted = extracted.extracted;
    stats.not_initiative = extracted.not_initiative;
    stats.extract_failed = extracted.failed;
    stats.evidence = extracted.evidence;

    const resolved = await resolvePending(db, embedder, llm, now);
    stats.initiatives_new = resolved.new;
    stats.initiatives_merged = resolved.merged;
    stats.merge_llm_calls = resolved.llm_decisions;

    stats.scored = await scoreInitiatives(db, llm, now, settings.llmConcurrency);

    stats.queued = buildQueue(
      db,
      weekStartFor(now, settings.timezone),
      settings.queueSize,
      rng,
      false,
      settings.queueTechSize,
    );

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
