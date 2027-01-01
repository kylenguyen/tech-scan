import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { main } from "../src/cli.ts";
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
    expect(c.out).toEqual(["Seeded 134 publishers, 182 feeds and 51 technologies, switched off 0"]);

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
});
