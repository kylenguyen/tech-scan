import robotsParser from "robots-parser";
import type { FetchFn } from "../util.ts";

export type FetchResult = {
  url: string;
  status: number;
  content: Uint8Array;
  content_type: string;
  etag: string | null;
  last_modified: string | null;
  not_modified: boolean;
};

export class FetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FetchError";
  }
}

export class RobotsDisallowed extends FetchError {
  constructor(message: string) {
    super(message);
    this.name = "RobotsDisallowed";
  }
}

export type FetcherOptions = {
  userAgent: string;
  timeoutS?: number;
  perDomainDelayS?: number;
  domainDelays?: Record<string, number>;
  fetch?: FetchFn;
  sleep?: (seconds: number) => Promise<void>;
  clock?: () => number;
};

type Robots = ReturnType<typeof robotsParser>;

export const GDELT_HOST = "api.gdeltproject.org";
export const MAX_BYTES = 15_000_000;
/** Longest wait between tries, whatever Retry-After asks for. */
export const MAX_RETRY_WAIT_S = 90;

/** Seconds to wait before trying again: Retry-After when the server gives it in seconds, else `fallback`. */
function retryWait(res: Response, fallback: number): number {
  const header = Number(res.headers.get("retry-after") ?? Number.NaN);
  const wait = Number.isFinite(header) && header > 0 ? header + 1 : fallback;
  return Math.min(wait, MAX_RETRY_WAIT_S);
}

export class Fetcher {
  private readonly userAgent: string;
  private readonly timeoutS: number;
  private readonly perDomainDelayS: number;
  private readonly domainDelays: Record<string, number>;
  private readonly fetchFn: FetchFn;
  private readonly sleep: (seconds: number) => Promise<void>;
  private readonly clock: () => number;
  private readonly robotsByOrigin = new Map<string, Promise<Robots | null>>();
  private readonly lastRequest = new Map<string, number>();

  constructor(opts: FetcherOptions) {
    this.userAgent = opts.userAgent;
    this.timeoutS = opts.timeoutS ?? 30;
    this.perDomainDelayS = opts.perDomainDelayS ?? 2;
    this.domainDelays = opts.domainDelays ?? {};
    this.fetchFn = opts.fetch ?? ((input, init) => globalThis.fetch(input, init));
    this.sleep = opts.sleep ?? ((s) => new Promise<void>((resolve) => setTimeout(resolve, s * 1000)));
    this.clock = opts.clock ?? (() => performance.now() / 1000);
  }

  async get(
    url: string,
    opts: {
      params?: Record<string, string>;
      etag?: string | null;
      lastModified?: string | null;
      checkRobots?: boolean;
      /** Seconds to wait before each further try after HTTP 429 or 503; no retries when absent. */
      retryWaitsS?: readonly number[];
    } = {},
  ): Promise<FetchResult> {
    const target = new URL(url);
    if (opts.params) {
      for (const [key, value] of Object.entries(opts.params)) target.searchParams.set(key, value);
    }
    const host = target.hostname;

    if (opts.checkRobots !== false) {
      const robots = await this.robotsFor(target.origin);
      if (robots && robots.isAllowed(target.href, this.userAgent) === false) {
        throw new RobotsDisallowed("Blocked by robots.txt: " + url);
      }
    }

    const headers: Record<string, string> = { "User-Agent": this.userAgent };
    if (opts.etag) headers["If-None-Match"] = opts.etag;
    if (opts.lastModified) headers["If-Modified-Since"] = opts.lastModified;

    const waits = [...(opts.retryWaitsS ?? [])];
    let res: Response;
    for (;;) {
      await this.waitForSlot(host);
      try {
        res = await this.fetchFn(target.href, {
          headers,
          redirect: "follow",
          signal: AbortSignal.timeout(this.timeoutS * 1000),
        });
      } catch (err) {
        this.lastRequest.set(host, this.clock());
        const name = (err as { name?: string } | null)?.name ?? "Error";
        throw new FetchError(`${name}: ${url}`);
      }
      this.lastRequest.set(host, this.clock());
      if (res.status !== 429 && res.status !== 503) break;
      const fallback = waits.shift();
      if (fallback === undefined) break;
      await this.sleep(retryWait(res, fallback));
    }

    const result: FetchResult = {
      url: res.url || target.href,
      status: res.status,
      content: new Uint8Array(0),
      content_type: res.headers.get("content-type") ?? "",
      etag: res.headers.get("etag"),
      last_modified: res.headers.get("last-modified"),
      not_modified: res.status === 304,
    };
    if (res.status === 304) return result;
    if (res.status >= 400) throw new FetchError(`HTTP ${res.status} for ${url}`);

    const content = new Uint8Array(await res.arrayBuffer());
    if (content.byteLength > MAX_BYTES) throw new FetchError("Response too large: " + url);
    result.content = content;
    return result;
  }

  private async waitForSlot(host: string): Promise<void> {
    const delay = this.domainDelays[host] ?? this.perDomainDelayS;
    const last = this.lastRequest.get(host);
    if (last === undefined) return;
    const elapsed = this.clock() - last;
    if (elapsed < delay) await this.sleep(delay - elapsed);
  }

  private robotsFor(origin: string): Promise<Robots | null> {
    let pending = this.robotsByOrigin.get(origin);
    if (!pending) {
      pending = this.loadRobots(origin);
      this.robotsByOrigin.set(origin, pending);
    }
    return pending;
  }

  private async loadRobots(origin: string): Promise<Robots | null> {
    const robotsUrl = `${origin}/robots.txt`;
    const host = new URL(origin).hostname;
    try {
      await this.waitForSlot(host);
      const res = await this.fetchFn(robotsUrl, {
        headers: { "User-Agent": this.userAgent },
        redirect: "follow",
        signal: AbortSignal.timeout(this.timeoutS * 1000),
      });
      this.lastRequest.set(host, this.clock());
      if (res.status !== 200) return null;
      return robotsParser(robotsUrl, await res.text());
    } catch {
      return null;
    }
  }
}
