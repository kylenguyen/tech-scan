import { and, asc, eq, isNull, lte, or } from "drizzle-orm";
import Parser from "rss-parser";
import type { Db } from "../db/index.ts";
import { documents, sources } from "../db/schema.ts";
import type { Fetcher } from "../fetch/http.ts";
import { normaliseUrl } from "../fetch/text.ts";
import { MAX_TECH_AGE_DAYS } from "../lanes.ts";

export type DiscoverStats = { sources_polled: number; queries_run: number; new_documents: number; errors: string[] };

export function emptyDiscoverStats(): DiscoverStats {
  return { sources_polled: 0, queries_run: 0, new_documents: 0, errors: [] };
}

/** For the technology lane, recent items only, newest first; items without a date are kept, last. */
function recentFirst<T extends { isoDate?: string }>(items: readonly T[], now: Date): T[] {
  const age = (item: T) => (item.isoDate ? now.getTime() - new Date(item.isoDate).getTime() : Number.MAX_VALUE);
  return items
    .filter((item) => !item.isoDate || age(item) <= MAX_TECH_AGE_DAYS * 86_400_000)
    .sort((a, b) => age(a) - age(b));
}

export async function discoverFeeds(
  db: Db,
  fetcher: Fetcher,
  now: Date,
  maxItemsPerSource: number,
): Promise<DiscoverStats> {
  const stats = emptyDiscoverStats();
  const cutoff = new Date(now.getTime() - 20 * 3_600_000);
  const due = db
    .select()
    .from(sources)
    .where(
      and(
        eq(sources.enabled, true),
        eq(sources.kind, "rss"),
        or(isNull(sources.last_polled_at), lte(sources.last_polled_at, cutoff)),
      ),
    )
    .orderBy(asc(sources.id))
    .all();
  const known = new Set(db.select({ url: documents.url }).from(documents).all().map((row) => row.url));

  for (const source of due) {
    stats.sources_polled++;
    try {
      const result = await fetcher.get(source.url, { etag: source.etag, lastModified: source.last_modified });
      if (result.not_modified) {
        db.update(sources).set({ last_polled_at: now }).where(eq(sources.id, source.id)).run();
        continue;
      }
      const feed = await new Parser().parseString(new TextDecoder().decode(result.content));
      const linked = feed.items.filter((item) => item.link);
      const items = (source.lane === "technology" ? recentFirst(linked, now) : linked).slice(0, maxItemsPerSource);
      for (const item of items) {
        const link = item.link;
        if (!link) continue;
        const url = normaliseUrl(link);
        if (known.has(url)) continue;
        db.insert(documents)
          .values({
            url,
            source_id: source.id,
            title: item.title ?? null,
            published_at: item.isoDate ? new Date(item.isoDate) : null,
            language: source.language,
            status: "new",
            discovered_at: now,
          })
          .run();
        known.add(url);
        stats.new_documents++;
      }
      db.update(sources)
        .set({
          etag: result.etag,
          last_modified: result.last_modified,
          last_polled_at: now,
        })
        .where(eq(sources.id, source.id))
        .run();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      stats.errors.push(`Source ${source.name}: ${message}`);
      db.update(sources).set({ last_polled_at: now }).where(eq(sources.id, source.id)).run();
    }
  }

  return stats;
}
