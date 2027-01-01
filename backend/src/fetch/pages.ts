import { and, asc, eq } from "drizzle-orm";
import { COLLECT_DAYS } from "../collect.ts";
import type { Db } from "../db/index.ts";
import { publications } from "../db/schema.ts";
import { outsideLinks, pageDate } from "../discover/page.ts";
import { textKey } from "../util.ts";
import { FetchError, type Fetcher } from "./http.ts";
import { htmlToText, pdfToText } from "./text.ts";

export const MAX_TEXT_CHARS = 30_000;

export type PageContent = {
  url: string; // after redirects
  title: string | null;
  text: string; // at most MAX_TEXT_CHARS
  published_at: Date | null;
  links: { text: string; url: string }[]; // to other sites, from the article itself
};

/** Reads an article page or PDF. Throws FetchError when it cannot be opened or has no text. */
export async function readPage(fetcher: Fetcher, url: string): Promise<PageContent> {
  try {
    const result = await fetcher.get(url);
    const pdf =
      result.content_type.includes("application/pdf") || new URL(result.url).pathname.endsWith(".pdf");
    if (pdf) {
      const text = (await pdfToText(result.content)).slice(0, MAX_TEXT_CHARS);
      if (text === "") throw new FetchError(`No text on the page: ${url}`);
      return { url: result.url, title: null, text, published_at: null, links: [] };
    }
    const html = new TextDecoder().decode(result.content);
    const page = htmlToText(html);
    if (page.text === null) throw new FetchError(`No text on the page: ${url}`);
    return {
      url: result.url,
      title: page.title,
      text: page.text.slice(0, MAX_TEXT_CHARS),
      published_at: pageDate(html) ?? page.published_at,
      links: outsideLinks(page.html ?? "", result.url),
    };
  } catch (err) {
    if (err instanceof FetchError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    throw new FetchError(`Could not read ${url}: ${message}`);
  }
}

export type PageStats = { pages_opened: number; pages_failed: number };

export async function openPages(db: Db, fetcher: Fetcher, limit: number, now: Date): Promise<PageStats> {
  const stats: PageStats = { pages_opened: 0, pages_failed: 0 };
  const waiting = db
    .select()
    .from(publications)
    .where(and(eq(publications.status, "new"), eq(publications.needs_page, true)))
    .orderBy(asc(publications.id))
    .limit(limit)
    .all();
  const cutoff = now.getTime() - COLLECT_DAYS * 86_400_000;

  for (const publication of waiting) {
    let page: PageContent | null = null;
    try {
      page = await readPage(fetcher, publication.url);
    } catch {
      stats.pages_failed++;
    }

    let dateKind = publication.date_kind;
    let publishedAt = publication.published_at;
    const update: Partial<typeof publications.$inferInsert> = { needs_page: false };
    if (page !== null) {
      stats.pages_opened++;
      update.page_text = page.text;
      if (page.published_at !== null) {
        publishedAt = page.published_at.getTime() > now.getTime() ? now : page.published_at;
        dateKind = "published";
        update.published_at = publishedAt;
        update.date_kind = "published";
      }
      if (page.title !== null && page.title.length >= 20) {
        const key = textKey(page.title);
        if (publication.title_key.includes(key)) {
          update.title = page.title;
          update.title_key = key;
        }
      }
      if (publishedAt !== null && publishedAt.getTime() < cutoff) {
        update.status = "too_old";
      }
    }

    if (update.status === undefined && dateKind === "unknown") {
      update.status = "no_date";
    }
    db.update(publications).set(update).where(eq(publications.id, publication.id)).run();
  }

  return stats;
}
