import { existsSync } from "node:fs";
import { join } from "node:path";
import { createUser } from "../src/auth.ts";
import { loadSettings } from "../src/config.ts";
import { closeDb, initDb, openDb } from "../src/db/index.ts";
import { Fetcher } from "../src/fetch/http.ts";
import { runPipeline } from "../src/pipeline.ts";
import { loadRegister } from "../src/seed/register.ts";
import { fakeWorld, WORLD_REGISTER } from "./fake-world.ts";

const folder = process.argv[2];
if (folder === undefined) {
  console.error("Usage: node test/demo-db.ts <folder>");
  process.exit(1);
}
const path = join(folder, "techscan.db");
if (existsSync(path)) {
  console.error(`${path} already exists`);
  process.exit(1);
}

const base = new Date();
const db = openDb(path);
try {
  initDb(db);
  loadRegister(db, WORLD_REGISTER);
  createUser(db, "demo", "demo-password", "reviewer");
  const settings = loadSettings({}, { dataDir: folder, deepseekApiKey: "demo" });
  const world = fakeWorld(base);
  const fetcher = new Fetcher({ userAgent: "demo", fetch: world.fetch, sleep: async () => {} });
  const deps = { fetcher, llm: world.llm, nowFn: () => world.now };
  console.log(`Demo database ready: ${path}`);
  for (const day of [new Date(base.getTime() - 7 * 86_400_000), base]) {
    world.now = day;
    const summary = await runPipeline(db, settings, deps);
    if (summary.status !== "success") {
      console.error(summary.error ?? "Run failed");
      process.exitCode = 1;
      break;
    }
    console.log(`Week of ${String(summary.stats.list_week)}: ${String(summary.stats.listed)} publications`);
  }
} finally {
  closeDb(db);
}
