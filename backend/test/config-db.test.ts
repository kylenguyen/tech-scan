import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dbPath, loadSettings, snapshotDir } from "../src/config.ts";
import { closeDb, openDb } from "../src/db/index.ts";
import { mapLimit, sample, seededRandom } from "../src/util.ts";
import { fakeFetch, tempDir } from "./helpers.ts";

describe("config and database", () => {
  it("uses the defaults", () => {
    const settings = loadSettings({});
    expect(settings.deepseekModel).toBe("deepseek-flash");
    expect(settings.deepseekApiKey).toBe("");
    expect(settings.queueSize).toBe(35);
    expect(settings.timezone).toBe("Asia/Singapore");
    expect(settings.cookieSecure).toBe(false);
    expect(settings.embedDtype).toBe("q8");
    expect(dbPath(settings)).toMatch(/\/\.local\/share\/techscan\/techscan\.db$/);
  });

  it("reads the environment", () => {
    const dir = tempDir();
    const settings = loadSettings({
      TECHSCAN_DATA_DIR: dir,
      DEEPSEEK_API_KEY: "abc",
      TECHSCAN_QUEUE_SIZE: "10",
      TECHSCAN_COOKIE_SECURE: "true",
    });
    expect(settings.dataDir).toBe(dir);
    expect(settings.deepseekApiKey).toBe("abc");
    expect(settings.queueSize).toBe(10);
    expect(settings.cookieSecure).toBe(true);
    expect(dbPath(settings)).toBe(join(dir, "techscan.db"));
    expect(snapshotDir(settings)).toBe(join(dir, "snapshots"));
    expect(() => loadSettings({ TECHSCAN_QUEUE_SIZE: "x" })).toThrow();
  });

  it("opens a file database with pragmas", () => {
    const dir = tempDir();
    const path = join(dir, "sub", "t.db");
    const db = openDb(path);
    expect(existsSync(join(dir, "sub"))).toBe(true);
    expect(db.$client.pragma("journal_mode", { simple: true })).toBe("wal");
    expect(db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(db.$client.pragma("busy_timeout", { simple: true })).toBe(5000);
    closeDb(db);
  });

  it("opens an in-memory database", () => {
    const db = openDb(":memory:");
    db.$client.exec("create table t (x)");
    expect(db.$client.prepare("select count(*) as n from t").get()).toEqual({ n: 0 });
    closeDb(db);
    expect(db.$client.open).toBe(false);
  });

  it("maps with a concurrency limit", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const fn = async (item: number) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight--;
      return item * 2;
    };
    const result = await mapLimit([1, 2, 3, 4, 5], 2, fn);
    expect(result).toEqual([2, 4, 6, 8, 10]);
    expect(maxInFlight).toBeLessThanOrEqual(2);
    expect(await mapLimit([], 3, fn)).toEqual([]);
  });

  it("samples deterministically", () => {
    const items = [1, 2, 3, 4, 5, 6];
    const first = sample(items, 3, seededRandom(1));
    const second = sample(items, 3, seededRandom(1));
    expect(first).toEqual(second);
    expect(new Set(first).size).toBe(3);
    expect(first.every((x) => items.includes(x))).toBe(true);
    expect(sample([1], 5, seededRandom(2))).toEqual([1]);
  });

  it("fakes fetch", async () => {
    const fetch = fakeFetch((req) => new Response(`ok ${req.headers.get("x-test")}`, { status: 200 }));
    const res = await fetch("https://example.com/a", { headers: { "x-test": "yes" } });
    expect(await res.text()).toBe("ok yes");
    expect(fetch.requests).toHaveLength(1);
    expect(fetch.requests[0].url).toBe("https://example.com/a");
    expect(fetch.requests[0].headers.get("x-test")).toBe("yes");
    const notModified = fakeFetch(() => new Response(null, { status: 304 }));
    const res2 = await notModified("https://example.com/b");
    expect(res2.status).toBe(304);
  });
});
