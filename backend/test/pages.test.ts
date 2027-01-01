import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.ts";
import { publications } from "../src/db/schema.ts";
import { FetchError, Fetcher } from "../src/fetch/http.ts";
import { openPages, readPage } from "../src/fetch/pages.ts";
import { textKey } from "../src/util.ts";
import { fakeFetch, testDb, type Handler } from "./helpers.ts";

const BODY =
  "The institute said on Monday that the quantum link held for thirty days without error, a result that " +
  "researchers said brings practical quantum networks closer to use in cities.";

function makeFetcher(handler: Handler) {
  const fetch = fakeFetch((req) => {
    if (new URL(req.url).pathname === "/robots.txt") return new Response("", { status: 404 });
    return handler(req);
  });
  const fetcher = new Fetcher({ userAgent: "test", fetch, sleep: async () => {}, clock: () => 100 });
  return { fetcher, fetch };
}

function articleHtml(opts: { title: string; date?: string; extra?: string }): string {
  const meta = opts.date ? `<meta property="article:published_time" content="${opts.date}">` : "";
  return (
    `<html><head><title>${opts.title}</title>${meta}</head><body>` +
    `<nav><a href="https://nav.example/menu">Menu link</a></nav>` +
    `<article><h1>${opts.title}</h1><p>${BODY}</p><p>${BODY}</p><p>${BODY}</p>${opts.extra ?? ""}</article>` +
    `</body></html>`
  );
}

function addItem(
  db: Db,
  url: string,
  title: string,
  extra: Partial<typeof publications.$inferInsert> = {},
) {
  return db
    .insert(publications)
    .values({
      url,
      title,
      title_key: textKey(title),
      publisher_name: "Test Publisher",
      publisher_type: "university",
      date_kind: "unknown",
      ...extra,
    })
    .returning()
    .get();
}

function getItem(db: Db, id: number) {
  return db.select().from(publications).where(eq(publications.id, id)).get()!;
}

const NOW = new Date(Date.UTC(2026, 11, 24, 6, 0, 0));

describe("open pages", () => {
  it("reads an article's text, date and outside links", async () => {
    const url = "https://news.example/quantum";
    const html = articleHtml({
      title: "Quantum link holds for thirty days",
      date: "2026-12-03",
      extra: `<p>Read <a href="https://other.example/paper">the paper</a>.</p>`,
    });
    const { fetcher } = makeFetcher(
      () => new Response(html, { status: 200, headers: { "Content-Type": "text/html" } }),
    );

    const page = await readPage(fetcher, url);

    expect(page.url).toBe(url);
    expect(page.title).toBe("Quantum link holds for thirty days");
    expect(page.text).toContain("quantum link held for thirty days");
    expect(page.text).not.toContain("Menu link");
    expect(page.published_at).toEqual(new Date(Date.UTC(2026, 11, 3)));
    expect(page.links).toEqual([{ text: "the paper", url: "https://other.example/paper" }]);
  });

  it("reports a page without text", async () => {
    const url = "https://news.example/empty";
    const { fetcher } = makeFetcher(
      () => new Response("<html><body></body></html>", { status: 200 }),
    );
    await expect(readPage(fetcher, url)).rejects.toBeInstanceOf(FetchError);
    await expect(readPage(fetcher, url)).rejects.toMatchObject({
      name: "FetchError",
      message: `No text on the page: ${url}`,
    });
  });

  it("fills in text, title and date", async () => {
    const db = testDb();
    const savedTitle = "Quantum link holds for 30 days The institute said on Monday";
    const matching = addItem(db, "https://news.example/matching", savedTitle, { needs_page: true });
    const unrelatedTitle = "A saved headline about a battery breakthrough";
    const unrelated = addItem(db, "https://news.example/unrelated", unrelatedTitle, { needs_page: true });
    const html: Record<string, string> = {
      "/matching": articleHtml({ title: "Quantum link holds for 30 days", date: "2026-12-03" }),
      "/unrelated": articleHtml({ title: "A different page headline entirely here", date: "2026-12-02" }),
    };
    const { fetcher } = makeFetcher(
      (req) =>
        new Response(html[new URL(req.url).pathname], {
          status: 200,
          headers: { "Content-Type": "text/html" },
        }),
    );

    const stats = await openPages(db, fetcher, 10, NOW);

    expect(stats).toEqual({ pages_opened: 2, pages_failed: 0 });
    const filled = getItem(db, matching.id);
    expect(filled.title).toBe("Quantum link holds for 30 days");
    expect(filled.title_key).toBe(textKey("Quantum link holds for 30 days"));
    expect(filled.page_text).toContain("quantum link held for thirty days");
    expect(filled.published_at).toEqual(new Date(Date.UTC(2026, 11, 3)));
    expect(filled.date_kind).toBe("published");
    expect(filled.needs_page).toBe(false);
    const kept = getItem(db, unrelated.id);
    expect(kept.title).toBe(unrelatedTitle);
    expect(kept.title_key).toBe(textKey(unrelatedTitle));
    expect(kept.page_text).toContain("quantum link held for thirty days");
    expect(kept.published_at).toEqual(new Date(Date.UTC(2026, 11, 2)));
    expect(kept.needs_page).toBe(false);
  });

  it("sets aside pages that are too old or have no date", async () => {
    const db = testDb();
    const old = addItem(db, "https://news.example/old", "An old quantum story from September", {
      needs_page: true,
    });
    const undated = addItem(db, "https://news.example/nodate", "A story without any date at all", {
      needs_page: true,
    });
    const html: Record<string, string> = {
      "/old": articleHtml({ title: "An old quantum story from September", date: "2026-09-01" }),
      "/nodate": articleHtml({ title: "A story without any date at all" }),
    };
    const { fetcher } = makeFetcher(
      (req) =>
        new Response(html[new URL(req.url).pathname], {
          status: 200,
          headers: { "Content-Type": "text/html" },
        }),
    );

    await openPages(db, fetcher, 10, NOW);

    const oldRow = getItem(db, old.id);
    expect(oldRow.status).toBe("too_old");
    expect(oldRow.date_kind).toBe("published");
    expect(oldRow.needs_page).toBe(false);
    const undatedRow = getItem(db, undated.id);
    expect(undatedRow.status).toBe("no_date");
    expect(undatedRow.date_kind).toBe("unknown");
    expect(undatedRow.needs_page).toBe(false);
  });

  it("keeps a dated item whose page fails", async () => {
    const db = testDb();
    const item = addItem(db, "https://news.example/missing", "A dated story whose page is missing", {
      needs_page: true,
      date_kind: "published",
      published_at: new Date(Date.UTC(2026, 7, 1)),
    });
    const { fetcher } = makeFetcher(() => new Response("missing", { status: 404 }));

    const stats = await openPages(db, fetcher, 10, NOW);

    expect(stats).toEqual({ pages_opened: 0, pages_failed: 1 });
    const row = getItem(db, item.id);
    expect(row.status).toBe("new");
    expect(row.needs_page).toBe(false);
  });

  it("stops at the limit", async () => {
    const db = testDb();
    for (const name of ["first", "second", "third"]) {
      addItem(db, `https://news.example/${name}`, `A quantum story called ${name}`, {
        needs_page: true,
        date_kind: "published",
        published_at: new Date(Date.UTC(2026, 11, 10)),
      });
    }
    const { fetcher } = makeFetcher(
      () =>
        new Response(articleHtml({ title: "A quantum story on the page", date: "2026-12-03" }), {
          status: 200,
          headers: { "Content-Type": "text/html" },
        }),
    );

    const stats = await openPages(db, fetcher, 2, NOW);

    expect(stats).toEqual({ pages_opened: 2, pages_failed: 0 });
    const rows = db.select().from(publications).orderBy(asc(publications.id)).all();
    expect(rows.map((row) => row.needs_page)).toEqual([false, false, true]);
  });
});
