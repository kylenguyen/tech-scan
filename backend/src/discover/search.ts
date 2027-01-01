import { and, asc, eq, isNull, lte, or } from "drizzle-orm";
import type { Db } from "../db/index.ts";
import { documents, queries } from "../db/schema.ts";
import { FetchError, type Fetcher } from "../fetch/http.ts";
import { normaliseUrl } from "../fetch/text.ts";
import { ymd } from "../util.ts";
import { emptyDiscoverStats, type DiscoverStats } from "./feeds.ts";

export type SearchHit = {
  url: string;
  title: string | null;
  published_at: Date | null;
  language: string | null;
  text: string | null;
};

const OPENALEX_URL = "https://api.openalex.org/works";
/** OpenAlex refuses requests at busy times and accepts them again shortly after. */
const RETRY_WAITS_S = [15, 40];
/** After this many failed queries in a row the search is left alone for the rest of the run. */
export const FAILURE_LIMIT = 4;
/** Searches are broad, so only their best matches are read. */
export const MAX_ITEMS_PER_QUERY = 10;

type OpenAlexWork = {
  id?: string;
  doi?: string | null;
  title?: string | null;
  publication_date?: string | null;
  language?: string | null;
  primary_location?: { landing_page_url?: string | null } | null;
  abstract_inverted_index?: Record<string, number[]> | null;
};
type OpenAlexResponse = { results?: OpenAlexWork[] };

function parsePublicationDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

export function reconstructAbstract(inverted: Record<string, number[]> | null | undefined): string {
  if (!inverted) return "";
  const words: (string | undefined)[] = [];
  for (const [word, positions] of Object.entries(inverted)) {
    for (const position of positions) words[position] = word;
  }
  return words.filter((word): word is string => word !== undefined && word !== "").join(" ");
}

export async function openalexSearch(
  fetcher: Fetcher,
  query: string,
  fromDate: string,
  perPage = 25,
  apiKey = "",
): Promise<SearchHit[]> {
  const params: Record<string, string> = {
    search: query,
    filter: `from_publication_date:${fromDate}`,
    "per-page": String(perPage),
    select: "id,doi,title,publication_date,language,primary_location,abstract_inverted_index",
  };
  if (apiKey !== "") params.api_key = apiKey;
  const result = await fetcher
    .get(OPENALEX_URL, { checkRobots: false, params, retryWaitsS: RETRY_WAITS_S })
    .catch((err: unknown) => {
      if (err instanceof FetchError && err.message.startsWith("HTTP 429")) {
        throw new FetchError("OpenAlex rate limited");
      }
      throw err;
    });
  const data = JSON.parse(new TextDecoder().decode(result.content)) as OpenAlexResponse | null;
  const works = data?.results;
  if (!Array.isArray(works)) return [];
  const hits: SearchHit[] = [];
  for (const work of works) {
    const abstract = reconstructAbstract(work.abstract_inverted_index);
    if (!abstract) continue;
    const url = work.primary_location?.landing_page_url ?? work.doi ?? work.id;
    if (!url) continue;
    const title = work.title ?? null;
    hits.push({
      url,
      title,
      published_at: parsePublicationDate(work.publication_date),
      language: work.language ?? null,
      text: `${title ?? ""}\n\n${abstract}`,
    });
  }
  return hits;
}

/** Starts the list at a different place each day, so a service that stops answering part-way through a run
 *  does not always miss the same queries. */
export function rotateDaily<T>(items: readonly T[], now: Date): T[] {
  if (items.length === 0) return [];
  const start = (Math.floor(now.getTime() / 86_400_000) * 17) % items.length;
  return [...items.slice(start), ...items.slice(0, start)];
}

export async function discoverQueries(
  db: Db,
  fetcher: Fetcher,
  now: Date,
  openalexApiKey = "",
): Promise<DiscoverStats> {
  const stats = emptyDiscoverStats();
  const cutoff = new Date(now.getTime() - 20 * 3_600_000);
  const due = db
    .select()
    .from(queries)
    .where(and(eq(queries.enabled, true), or(isNull(queries.last_run_at), lte(queries.last_run_at, cutoff))))
    .orderBy(asc(queries.id))
    .all();
  const known = new Set(db.select({ url: documents.url }).from(documents).all().map((row) => row.url));

  const fromDate = ymd(new Date(now.getTime() - 90 * 86_400_000));
  let failuresInARow = 0;
  for (const query of rotateDaily(due, now)) {
    stats.queries_run++;
    try {
      const hits = await openalexSearch(fetcher, query.text, fromDate, 25, openalexApiKey);
      failuresInARow = 0;
      for (const hit of hits.slice(0, MAX_ITEMS_PER_QUERY)) {
        const url = normaliseUrl(hit.url);
        if (known.has(url)) continue;
        db.insert(documents)
          .values({
            url,
            query_id: query.id,
            title: hit.title,
            published_at: hit.published_at,
            language: hit.language ?? query.language,
            text: hit.text,
            status: "new",
            discovered_at: now,
          })
          .run();
        known.add(url);
        stats.new_documents++;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      stats.errors.push(`Query '${query.text}': ${message}`);
      failuresInARow++;
    }
    db.update(queries).set({ last_run_at: now }).where(eq(queries.id, query.id)).run();
    if (failuresInARow === FAILURE_LIMIT) {
      stats.errors.push(`Search stopped for this run after ${FAILURE_LIMIT} failures in a row`);
      break;
    }
  }

  return stats;
}
