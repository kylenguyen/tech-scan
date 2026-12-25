import { describe, expect, it } from "vitest";
import {
  FetchError,
  Fetcher,
  GDELT_HOST,
  MAX_BYTES,
  MAX_RETRY_WAIT_S,
  RobotsDisallowed,
} from "../src/fetch/http.ts";
import { fakeFetch, type Handler } from "./helpers.ts";

function fakeClock(values: number[]): () => number {
  let i = 0;
  return () => {
    const value = values[Math.min(i, values.length - 1)];
    i++;
    return value;
  };
}

function makeFetcher(
  handler: Handler,
  options: {
    clock?: number[];
    domainDelays?: Record<string, number>;
  } = {},
) {
  const fetch = fakeFetch(handler);
  const sleeps: number[] = [];
  const fetcher = new Fetcher({
    userAgent: "TechScan/0.1 (test)",
    fetch,
    sleep: async (seconds) => {
      sleeps.push(seconds);
    },
    clock: fakeClock(options.clock ?? [100]),
    domainDelays: options.domainDelays,
  });
  return { fetcher, fetch, sleeps };
}

describe("polite HTTP fetcher", () => {
  it("returns content and headers", async () => {
    const { fetcher } = makeFetcher(() =>
      new Response("hello", {
        status: 200,
        headers: {
          "Content-Type": "text/plain",
          ETag: '"v1"',
          "Last-Modified": "Wed, 01 Jan 2025 00:00:00 GMT",
        },
      }),
    );
    const result = await fetcher.get("https://ex.org/a", { checkRobots: false });
    expect(result.etag).toBe('"v1"');
    expect(result.last_modified).toBe("Wed, 01 Jan 2025 00:00:00 GMT");
    expect(result.content_type).toBe("text/plain");
    expect(result.status).toBe(200);
    expect(result.not_modified).toBe(false);
    expect(new TextDecoder().decode(result.content)).toBe("hello");
    expect(result.url).toBe("https://ex.org/a");
  });

  it("refuses paths robots.txt disallows", async () => {
    const { fetcher, fetch } = makeFetcher((req) => {
      if (req.url === "https://ex.org/robots.txt") {
        return new Response("User-agent: *\nDisallow: /private", { status: 200 });
      }
      return new Response("ok", { status: 200 });
    });
    await expect(fetcher.get("https://ex.org/private/a")).rejects.toBeInstanceOf(RobotsDisallowed);
    const result = await fetcher.get("https://ex.org/public");
    expect(result.status).toBe(200);
    expect(fetch.requests.filter((req) => req.url === "https://ex.org/robots.txt")).toHaveLength(1);
  });

  it("allows everything when robots.txt is missing", async () => {
    const { fetcher } = makeFetcher((req) => {
      if (req.url === "https://ex.org/robots.txt") return new Response("missing", { status: 404 });
      return new Response("page", { status: 200 });
    });
    const result = await fetcher.get("https://ex.org/page");
    expect(new TextDecoder().decode(result.content)).toBe("page");
  });

  it("skips robots when asked", async () => {
    const { fetcher, fetch } = makeFetcher(() => new Response("ok", { status: 200 }));
    await fetcher.get("https://ex.org/a", { checkRobots: false });
    expect(fetch.requests.some((req) => req.url.endsWith("/robots.txt"))).toBe(false);
    expect(fetch.requests).toHaveLength(1);
  });

  it("sends conditional headers", async () => {
    const { fetcher, fetch } = makeFetcher(() => new Response(null, { status: 304 }));
    const result = await fetcher.get("https://ex.org/a", {
      checkRobots: false,
      etag: '"v1"',
      lastModified: "Wed, 01 Jan 2025 00:00:00 GMT",
    });
    expect(fetch.requests[0].headers.get("if-none-match")).toBe('"v1"');
    expect(fetch.requests[0].headers.get("if-modified-since")).toBe("Wed, 01 Jan 2025 00:00:00 GMT");
    expect(result.not_modified).toBe(true);
    expect(result.content).toHaveLength(0);
  });

  it("turns HTTP errors into FetchError", async () => {
    const { fetcher } = makeFetcher(() => new Response("boom", { status: 500 }));
    const error = await fetcher.get("https://ex.org/a", { checkRobots: false }).catch((err) => err);
    expect(error).toBeInstanceOf(FetchError);
    expect(error.name).toBe("FetchError");
    expect(error.message).toBe("HTTP 500 for https://ex.org/a");
  });

  it("turns network errors into FetchError", async () => {
    const { fetcher } = makeFetcher(() => {
      throw new TypeError("fetch failed");
    });
    const error = await fetcher.get("https://ex.org/a", { checkRobots: false }).catch((err) => err);
    expect(error).toBeInstanceOf(FetchError);
    expect(error.message.startsWith("TypeError:")).toBe(true);
  });

  it("waits between requests to one host", async () => {
    const { fetcher, sleeps } = makeFetcher(() => new Response("ok", { status: 200 }), {
      clock: [100, 100.5],
    });
    await fetcher.get("https://ex.org/a", { checkRobots: false });
    await fetcher.get("https://ex.org/b", { checkRobots: false });
    expect(sleeps).toEqual([1.5]);
    await fetcher.get("https://other.org/a", { checkRobots: false });
    expect(sleeps).toEqual([1.5]);
  });

  it("retries when rate limited, waiting as long as the server asks", async () => {
    const replies = [
      new Response("slow down", { status: 429, headers: { "Retry-After": "40" } }),
      new Response("busy", { status: 503 }),
      new Response("ok", { status: 200 }),
    ];
    const { fetcher, fetch, sleeps } = makeFetcher(() => replies.shift()!, { clock: [100, 200, 300, 400] });
    const result = await fetcher.get("https://ex.org/a", { checkRobots: false, retryWaitsS: [10, 30] });
    expect(new TextDecoder().decode(result.content)).toBe("ok");
    expect(fetch.requests).toHaveLength(3);
    expect(sleeps).toEqual([41, 30]);
  });

  it("gives up after the last retry and caps the wait", async () => {
    const { fetcher, fetch, sleeps } = makeFetcher(
      () => new Response("slow down", { status: 429, headers: { "Retry-After": "86400" } }),
      { clock: [100, 200, 300, 400] },
    );
    const error = await fetcher
      .get("https://ex.org/a", { checkRobots: false, retryWaitsS: [10] })
      .catch((err: unknown) => err);
    expect((error as Error).message).toBe("HTTP 429 for https://ex.org/a");
    expect(fetch.requests).toHaveLength(2);
    expect(sleeps).toEqual([MAX_RETRY_WAIT_S]);
  });

  it("uses per-domain delays", async () => {
    const { fetcher, sleeps } = makeFetcher(() => new Response("ok", { status: 200 }), {
      clock: [100, 101],
      domainDelays: { [GDELT_HOST]: 6 },
    });
    const url = `https://${GDELT_HOST}/api/v2/doc/doc`;
    await fetcher.get(url, { checkRobots: false });
    await fetcher.get(url, { checkRobots: false });
    expect(sleeps).toEqual([5]);
  });

  it("refuses huge responses", async () => {
    const { fetcher } = makeFetcher(() => new Response(new Uint8Array(MAX_BYTES + 1), { status: 200 }));
    const error = await fetcher.get("https://ex.org/huge", { checkRobots: false }).catch((err) => err);
    expect(error).toBeInstanceOf(FetchError);
    expect(error.message.startsWith("Response too large")).toBe(true);
  });
});
