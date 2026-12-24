import { desc, eq } from "drizzle-orm";
import type { Settings } from "./config.ts";
import { utcnow, type Db } from "./db/index.ts";
import { runs } from "./db/schema.ts";
import { runPipeline, type RunSummary } from "./pipeline.ts";

export function isDue(lastSuccessFinished: Date | null, now: Date, intervalHours: number): boolean {
  if (lastSuccessFinished === null) return true;
  return now.getTime() - lastSuccessFinished.getTime() >= intervalHours * 3_600_000;
}

export type RunFn = (db: Db, settings: Settings) => Promise<RunSummary>;

export type SchedulerOptions = {
  run?: RunFn;
  checkMinutes?: number;
  firstDelayS?: number;
  nowFn?: () => Date;
  log?: (message: string, err: unknown) => void;
};

export class PipelineScheduler {
  private readonly db: Db;
  private readonly settings: Settings;
  private readonly run: RunFn;
  private readonly checkMs: number;
  private readonly firstDelayMs: number;
  private readonly nowFn: () => Date;
  private readonly log: (message: string, err: unknown) => void;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<void> | null = null;

  constructor(db: Db, settings: Settings, opts: SchedulerOptions = {}) {
    this.db = db;
    this.settings = settings;
    this.run = opts.run ?? runPipeline;
    this.checkMs = (opts.checkMinutes ?? 30) * 60_000;
    this.firstDelayMs = (opts.firstDelayS ?? 60) * 1000;
    this.nowFn = opts.nowFn ?? utcnow;
    this.log = opts.log ?? ((message, err) => console.error(message, err));
  }

  start(): void {
    this.stopped = false;
    this.schedule(this.firstDelayMs);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.inFlight !== null) await this.inFlight;
  }

  private schedule(delayMs: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.inFlight = this.check().finally(() => {
        this.inFlight = null;
      });
    }, delayMs);
    this.timer.unref();
  }

  private async check(): Promise<void> {
    try {
      const last = this.db
        .select({ finished_at: runs.finished_at })
        .from(runs)
        .where(eq(runs.status, "success"))
        .orderBy(desc(runs.finished_at))
        .limit(1)
        .get();
      if (isDue(last?.finished_at ?? null, this.nowFn(), this.settings.runIntervalHours)) {
        await this.run(this.db, this.settings);
      }
    } catch (err) {
      this.log("Scheduled run failed", err);
    }
    if (!this.stopped) this.schedule(this.checkMs);
  }
}
