import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import { runs } from "../src/db/schema.ts";
import { PipelineScheduler, isDue } from "../src/scheduler.ts";
import { testDb, testSettings } from "./helpers.ts";

describe("scheduler", () => {
  it("decides when a run is due", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    expect(isDue(null, now, 24)).toBe(true);
    expect(isDue(new Date(now.getTime() - 23 * 3_600_000), now, 24)).toBe(false);
    expect(isDue(new Date(now.getTime() - 24 * 3_600_000), now, 24)).toBe(true);
  });

  it("runs when due and stops", async () => {
    const db = testDb();
    const settings = testSettings();
    let calls = 0;
    const scheduler = new PipelineScheduler(db, settings, {
      firstDelayS: 0,
      checkMinutes: 0.001,
      run: async (runDb: Db) => {
        calls += 1;
        const finishedAt = new Date();
        runDb
          .insert(runs)
          .values({ status: "success", started_at: finishedAt, finished_at: finishedAt, stats: {} })
          .run();
        return { run_id: 1, status: "success", stats: {}, error: null };
      },
    });
    scheduler.start();
    const deadline = Date.now() + 2000;
    while (calls === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await scheduler.stop();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(calls).toBe(1);
  });
});
