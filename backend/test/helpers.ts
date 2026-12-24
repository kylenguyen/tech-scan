import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadSettings, type Settings } from "../src/config.ts";
import type { FetchFn } from "../src/util.ts";

export function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "techscan-test-"));
}

export function testSettings(overrides: Partial<Settings> = {}): Settings {
  return loadSettings({}, { dataDir: tempDir(), databasePath: ":memory:", deepseekApiKey: "test-key", ...overrides });
}

export type Handler = (req: Request) => Response | Promise<Response>;

/** A fetch that never touches the network: each call becomes a Request passed to handler. */
export function fakeFetch(handler: Handler): FetchFn & { requests: Request[] } {
  const requests: Request[] = [];
  const fn = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    requests.push(req.clone());
    return handler(req);
  };
  return Object.assign(fn, { requests });
}
