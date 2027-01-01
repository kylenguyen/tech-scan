import { and, asc, eq, isNull, lte, or } from "drizzle-orm";
import Parser from "rss-parser";
import type { Db } from "./db/index.ts";
import { feeds, publications, publishers } from "./db/schema.ts";
import { readLinks } from "./discover/page.ts";
import { searchPapers } from "./discover/pubmed.ts";
import type { Fetcher } from "./fetch/http.ts";
import { MAX_TEXT_CHARS } from "./fetch/pages.ts";
import { normaliseUrl } from "./fetch/text.ts";
import { textKey } from "./util.ts";

export const COLLECT_DAYS = 90;
const MAX_ITEMS = 200;

export type FeedItem = {
  url: string;
  title: string;
  summary: string; // plain text, "" when the source gives none
  published_at: Date | null;
  publisher_name: string | null; // set for PubMed papers: the journal
  country: string | null; // set for PubMed papers: the authors' country
};

function cleanSummary(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseIsoDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function finishItems(items: readonly FeedItem[], now: Date): FeedItem[] {
  const result: FeedItem[] = [];
  for (const item of items) {
    const title = item.title.replace(/\s+/g, " ").trim();
    if (title === "") continue;
    const publishedAt =
      item.published_at === null
        ? null
        : item.published_at.getTime() > now.getTime()
          ? now
          : item.published_at;
    result.push({
      ...item,
      url: normaliseUrl(item.url),
      title,
      published_at: publishedAt,
    });
    if (result.length === MAX_ITEMS) break;
  }
  return result;
}

/** Reads one feed without saving anything; null when it has not changed. Throws when it cannot be read. */
export async function readFeed(
  fetcher: Fetcher,
  feed: typeof feeds.$inferSelect,
  now: Date,
): Promise<{ items: FeedItem[]; etag: string | null; last_modified: string | null } | null> {
  if (feed.kind === "pubmed") {
    if (!feed.country) throw new Error("Feed without country");
    const days = feed.last_new_at ? 30 : COLLECT_DAYS;
    const from = new Date(now.getTime() - days * 86_400_000);
    const papers = await searchPapers(fetcher, feed.country, from, now);
    return {
      items: finishItems(
        papers.map((paper) => ({
          url: paper.url,
          title: paper.title,
          summary: paper.abstract,
          published_at: paper.published_at,
          publisher_name: paper.journal,
          country: paper.country,
        })),
        now,
      ),
      etag: null,
      last_modified: null,
    };
  }

  if (feed.kind === "page" && !feed.links) throw new Error("Feed without links");
  const result = await fetcher.get(feed.url, { etag: feed.etag, lastModified: feed.last_modified });
  if (result.not_modified) return null;
  const html = new TextDecoder().decode(result.content);

  if (feed.kind === "page") {
    const links = readLinks(html, result.url, feed.links!);
    if (links.length === 0) throw new Error("No article links found");
    return {
      items: finishItems(
        links.map((link) => ({
          url: link.url,
          title: link.title,
          summary: "",
          published_at: link.published_at,
          publisher_name: null,
          country: null,
        })),
        now,
      ),
      etag: result.etag,
      last_modified: result.last_modified,
    };
  }

  const parsed = await new Parser().parseString(html);
  const items: FeedItem[] = [];
  for (const item of parsed.items) {
    const link = item.link?.trim();
    if (!link) continue;
    const fields: unknown[] = [item.contentSnippet, item["content:encodedSnippet"], item.summary];
    const longest = fields.reduce<string>(
      (best, value) => (typeof value === "string" && value.length > best.length ? value : best),
      "",
    );
    items.push({
      url: new URL(link, feed.url).href,
      title: item.title ?? "",
      summary: cleanSummary(longest).slice(0, MAX_TEXT_CHARS),
      published_at: parseIsoDate(item.isoDate),
      publisher_name: null,
      country: null,
    });
  }
  return {
    items: finishItems(items, now),
    etag: result.etag,
    last_modified: result.last_modified,
  };
}

export type CollectStats = {
  feeds_read: number;
  feeds_failed: number;
  new_publications: number;
  errors: string[];
};

export async function collect(db: Db, fetcher: Fetcher, now: Date): Promise<CollectStats> {
  const stats: CollectStats = { feeds_read: 0, feeds_failed: 0, new_publications: 0, errors: [] };
  const cutoff = new Date(now.getTime() - 20 * 3_600_000);
  const due = db
    .select({ feed: feeds, publisher: publishers })
    .from(feeds)
    .innerJoin(publishers, eq(feeds.publisher_id, publishers.id))
    .where(
      and(
        eq(feeds.enabled, true),
        eq(publishers.enabled, true),
        or(isNull(feeds.last_polled_at), lte(feeds.last_polled_at, cutoff)),
      ),
    )
    .orderBy(asc(feeds.id))
    .all();
  const knownUrls = new Set(
    db
      .select({ url: publications.url })
      .from(publications)
      .all()
      .map((row) => row.url),
  );
  const knownTitles = new Set(
    db
      .select({ title_key: publications.title_key })
      .from(publications)
      .all()
      .map((row) => row.title_key),
  );
  const oldest = now.getTime() - COLLECT_DAYS * 86_400_000;

  for (const { feed, publisher } of due) {
    const hadNewBefore = feed.last_new_at !== null;
    try {
      const read = await readFeed(fetcher, feed, now);
      if (read === null) {
        db.update(feeds)
          .set({ last_polled_at: now, last_error: null })
          .where(eq(feeds.id, feed.id))
          .run();
        stats.feeds_read++;
        continue;
      }
      let saved = 0;
      for (const item of read.items) {
        if (item.published_at !== null && item.published_at.getTime() < oldest) continue;
        if (knownUrls.has(item.url)) continue;
        const key = textKey(item.title);
        if (key.length >= 20 && knownTitles.has(key)) continue;
        const dated = item.published_at !== null;
        db.insert(publications)
          .values({
            url: item.url,
            feed_id: feed.id,
            publisher_id: publisher.id,
            publisher_name: item.publisher_name ?? feed.name ?? publisher.name,
            publisher_type: publisher.type,
            country: item.country ?? publisher.country,
            language: publisher.language,
            title: item.title,
            title_key: key,
            summary: item.summary,
            needs_page: !dated || feed.kind === "page" || item.summary.length < 80,
            published_at: dated ? item.published_at : hadNewBefore ? now : null,
            date_kind: dated ? "published" : hadNewBefore ? "found" : "unknown",
            discovered_at: now,
          })
          .run();
        knownUrls.add(item.url);
        knownTitles.add(key);
        saved++;
        stats.new_publications++;
      }
      db.update(feeds)
        .set({
          etag: read.etag,
          last_modified: read.last_modified,
          last_polled_at: now,
          last_error: null,
          ...(saved > 0 ? { last_new_at: now } : {}),
        })
        .where(eq(feeds.id, feed.id))
        .run();
      stats.feeds_read++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      stats.feeds_failed++;
      stats.errors.push(`${publisher.name}: ${message}`);
      db.update(feeds)
        .set({ last_polled_at: now, last_error: message.slice(0, 300) })
        .where(eq(feeds.id, feed.id))
        .run();
    }
  }

  return stats;
}
