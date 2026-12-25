import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { main } from "../src/cli.ts";
import { closeDb, openDb } from "../src/db/index.ts";
import { initiatives } from "../src/db/schema.ts";
import { tempDir } from "./helpers.ts";

function collector() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    io: { out: (line: string) => out.push(line), err: (line: string) => err.push(line) },
  };
}

describe("cli", () => {
  it("sets up from the CLI", async () => {
    const dir = tempDir();
    const env = { TECHSCAN_DATA_DIR: dir };

    let c = collector();
    expect(await main(["init-db"], c.io, env)).toBe(0);
    expect(c.out).toEqual([`Database ready: ${join(dir, "techscan.db")}`]);

    c = collector();
    expect(await main(["seed"], c.io, env)).toBe(0);
    expect(c.out).toEqual(["Seeded 50 sources and 71 queries, added 7 Singapore tools"]);

    c = collector();
    expect(
      await main(["create-user", "kyle", "--role", "reviewer", "--password", "longenough1"], c.io, env),
    ).toBe(0);
    expect(c.out).toEqual(["Created reviewer kyle"]);

    c = collector();
    expect(
      await main(["create-user", "kyle", "--role", "reviewer", "--password", "longenough1"], c.io, env),
    ).toBe(1);
    expect(c.err).toContain("Error: User kyle already exists");
  });

  it("rebuilds the queue from the CLI", async () => {
    const dir = tempDir();
    const env = { TECHSCAN_DATA_DIR: dir };
    await main(["init-db"], collector().io, env);
    const db = openDb(join(dir, "techscan.db"));
    db.insert(initiatives)
      .values({
        name: "X",
        priority: 4,
        suggested_label: "file",
        suggested_confidence: 0.5,
      })
      .run();
    closeDb(db);

    const c = collector();
    expect(await main(["queue-rebuild"], c.io, env)).toBe(0);
    expect(c.out).toHaveLength(1);
    expect(c.out[0]).toMatch(/^Queued 1 items for week of \d{4}-\d{2}-\d{2}$/);
  });
});
