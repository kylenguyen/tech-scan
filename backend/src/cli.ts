import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { Command, CommanderError, Option } from "commander";
import { asc, eq } from "drizzle-orm";
import Parser from "rss-parser";
import { createApp } from "./api/app.ts";
import { createUser } from "./auth.ts";
import { dbPath, loadSettings } from "./config.ts";
import { closeDb, initDb, openDb, utcnow } from "./db/index.ts";
import { sources } from "./db/schema.ts";
import { Fetcher } from "./fetch/http.ts";
import { runPipeline } from "./pipeline.ts";
import { buildQueue, weekStartFor } from "./queue.ts";
import { PipelineScheduler } from "./scheduler.ts";
import { loadKnownTools, loadSeed } from "./seed/loader.ts";
import { InputError } from "./util.ts";

export type CliIo = { out(line: string): void; err(line: string): void };

export const defaultIo: CliIo = {
  out: (line) => console.log(line),
  err: (line) => console.error(line),
};

async function promptHidden(question: string): Promise<string> {
  process.stdout.write(question);
  const muted = new Writable({ write: (_chunk, _enc, done) => done() });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true });
  try {
    return await rl.question("");
  } finally {
    rl.close();
    process.stdout.write("\n");
  }
}

export async function main(
  argv: string[],
  io: CliIo = defaultIo,
  env: NodeJS.ProcessEnv = process.env,
): Promise<number> {
  let exitCode = 0;

  const program = new Command("techscan")
    .exitOverride()
    .configureOutput({
      writeOut: (s) => io.out(s.trimEnd()),
      writeErr: (s) => io.err(s.trimEnd()),
    });

  program
    .command("init-db")
    .description("create or migrate the tables")
    .action(async () => {
      const settings = loadSettings(env);
      const db = openDb(dbPath(settings));
      try {
        initDb(db);
        io.out(`Database ready: ${dbPath(settings)}`);
      } finally {
        closeDb(db);
      }
    });

  program
    .command("seed")
    .description("load or update the seed sources, queries and Singapore tools")
    .action(async () => {
      const settings = loadSettings(env);
      const db = openDb(dbPath(settings));
      try {
        initDb(db);
        const counts = loadSeed(db);
        const tools = loadKnownTools(db);
        io.out(`Seeded ${counts.sources} sources and ${counts.queries} queries, added ${tools} Singapore tools`);
      } finally {
        closeDb(db);
      }
    });

  program
    .command("create-user")
    .description("add a user")
    .argument("<username>")
    .addOption(new Option("--role <role>").makeOptionMandatory())
    .option("--password <password>")
    .action(async (username: string, opts: { role: string; password?: string }) => {
      const settings = loadSettings(env);
      const db = openDb(dbPath(settings));
      try {
        initDb(db);
        let password = opts.password;
        if (password === undefined) {
          password = await promptHidden("Password: ");
          const repeat = await promptHidden("Repeat password: ");
          if (password !== repeat) throw new InputError("Passwords do not match");
        }
        createUser(db, username, password, opts.role);
        io.out(`Created ${opts.role} ${username}`);
      } finally {
        closeDb(db);
      }
    });

  program
    .command("sources-check")
    .description("fetch every enabled source once and count feed entries")
    .action(async () => {
      const settings = loadSettings(env);
      const db = openDb(dbPath(settings));
      try {
        initDb(db);
        const fetcher = new Fetcher({
          userAgent: settings.userAgent,
          timeoutS: settings.requestTimeoutS,
          perDomainDelayS: settings.perDomainDelayS,
        });
        const parser = new Parser();
        const rows = db
          .select()
          .from(sources)
          .where(eq(sources.enabled, true))
          .orderBy(asc(sources.id))
          .all();
        for (const source of rows) {
          try {
            const result = await fetcher.get(source.url);
            const feed = await parser.parseString(new TextDecoder().decode(result.content));
            io.out(`OK   ${feed.items.length} entries  ${source.name}`);
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            io.out(`FAIL ${message}  ${source.name}`);
          }
        }
      } finally {
        closeDb(db);
      }
    });

  program
    .command("run")
    .description("run the pipeline once")
    .option("--skip-discover", "skip feed and query discovery")
    .action(async (opts: { skipDiscover?: boolean }) => {
      const settings = loadSettings(env);
      const db = openDb(dbPath(settings));
      try {
        initDb(db);
        const summary = await runPipeline(db, settings, { skipDiscover: opts.skipDiscover ?? false });
        if (summary.status === "skipped") {
          io.out(`Run skipped: ${summary.error ?? ""}`);
          return;
        }
        io.out(`Run ${summary.run_id} ${summary.status}`);
        for (const key of Object.keys(summary.stats).sort()) {
          const value = summary.stats[key];
          if (key === "errors") {
            if (Array.isArray(value)) {
              for (const text of value) io.out(`error: ${String(text)}`);
            }
            continue;
          }
          io.out(`${key}: ${String(value)}`);
        }
        if (summary.status === "failed") {
          const firstLine = (summary.error ?? "").split(/\r?\n/)[0];
          io.out(`error: ${firstLine}`);
          exitCode = 1;
        }
      } finally {
        closeDb(db);
      }
    });

  program
    .command("queue-rebuild")
    .description("rebuild this week's pending queue items")
    .action(async () => {
      const settings = loadSettings(env);
      const db = openDb(dbPath(settings));
      try {
        initDb(db);
        const ws = weekStartFor(utcnow(), settings.timezone);
        const n = buildQueue(db, ws, settings.queueSize, Math.random, true, settings.queueTechSize);
        io.out(`Queued ${n} items for week of ${ws}`);
      } finally {
        closeDb(db);
      }
    });

  program
    .command("serve")
    .description("start the API, the dashboard and the scheduler")
    .option("--host <host>", "host to bind", "127.0.0.1")
    .option("--port <port>", "port to bind", "8000")
    .option("--no-scheduler", "do not start the pipeline scheduler")
    .action(async (opts: { host: string; port: string; scheduler: boolean }) => {
      const settings = loadSettings(env);
      if (settings.staticDir === null) {
        settings.staticDir = fileURLToPath(new URL("../../frontend/dist", import.meta.url));
      }
      const db = openDb(dbPath(settings));
      try {
        initDb(db);
        const app = await createApp(settings, db);
        await app.listen({ host: opts.host, port: Number(opts.port) });
        io.out(`Listening on http://${opts.host}:${opts.port}`);
        let scheduler: PipelineScheduler | null = null;
        if (opts.scheduler) {
          scheduler = new PipelineScheduler(db, settings);
          scheduler.start();
        }
        await new Promise<void>((resolve) => {
          const onSignal = () => {
            process.off("SIGINT", onSignal);
            process.off("SIGTERM", onSignal);
            resolve();
          };
          process.on("SIGINT", onSignal);
          process.on("SIGTERM", onSignal);
        });
        if (scheduler !== null) await scheduler.stop();
        await app.close();
      } finally {
        closeDb(db);
      }
    });

  try {
    await program.parseAsync(argv, { from: "user" });
  } catch (err) {
    if (err instanceof CommanderError) return err.exitCode;
    if (err instanceof InputError) {
      io.err(`Error: ${err.message}`);
      return 1;
    }
    throw err;
  }
  return exitCode;
}

if (import.meta.main) {
  if (existsSync(".env")) process.loadEnvFile(".env");
  process.exitCode = await main(process.argv.slice(2));
}
