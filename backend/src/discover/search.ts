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

const LANG: Record<string, string> = { en: "english", ja: "japanese", ko: "korean", zh: "chinese" };
const GDELT_URL = "https://api.gdeltproject.org/api/v2/doc/doc";
const OPENALEX_URL = "https://api.openalex.org/works";

type GdeltArticle = { url?: string; title?: string | null; seendate?: string | null };
type GdeltResponse = { articles?: GdeltArticle[] };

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

function parseSeenDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(value);
  if (!m) return null;
  return new Date(
    Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])),
  );
}

function parsePublicationDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

export async function gdeltSearch(
  fetcher: Fetcher,
  query: string,
  language: string,
  timespan = "7d",
  maxRecords = 50,
): Promise<SearchHit[]> {
  const params: Record<string, string> = {
    query: `${query} sourcelang:${LANG[language]}`,
    mode: "artlist",
    format: "json",
    maxrecords: String(maxRecords),
    timespan,
    sort: "datedesc",
  };
  const result = await fetcher
    .get(GDELT_URL, { checkRobots: false, params })
    .catch((err: unknown) => {
      if (err instanceof FetchError && err.message.startsWith("HTTP 429")) {
        throw new FetchError("GDELT rate limited");
      }
      throw err;
    });
  const body = new TextDecoder().decode(result.content);
  if (body.startsWith("Please limit requests")) throw new FetchError("GDELT rate limited");
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    throw new FetchError("GDELT returned non-JSON: " + body.slice(0, 80));
  }
  const articles = (data as GdeltResponse | null)?.articles;
  if (!Array.isArray(articles)) return [];
  const hits: SearchHit[] = [];
  for (const article of articles) {
    if (!article || typeof article !== "object" || !article.url) continue;
    hits.push({
      url: article.url,
      title: article.title ?? null,
      published_at: parseSeenDate(article.seendate),
      language,
      text: null,
    });
  }
  return hits;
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
): Promise<SearchHit[]> {
  const params = {
    search: query,
    filter: `from_publication_date:${fromDate}`,
    "per-page": String(perPage),
    select: "id,doi,title,publication_date,language,primary_location,abstract_inverted_index",
  };
  const result = await fetcher.get(OPENALEX_URL, { checkRobots: false, params });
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

export async function discoverQueries(
  db: Db,
  fetcher: Fetcher,
  now: Date,
  maxItemsPerQuery = 25,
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

  for (const query of due) {
    stats.queries_run++;
    for (const engine of query.engines) {
      try {
        let hits: SearchHit[];
        if (engine === "gdelt") {
          const timespan = query.last_run_at ? "7d" : "30d";
          hits = await gdeltSearch(fetcher, query.text, query.language, timespan);
        } else if (engine === "openalex") {
          const fromDate = ymd(new Date(now.getTime() - 90 * 86_400_000));
          hits = await openalexSearch(fetcher, query.text, fromDate);
        } else {
          continue;
        }
        for (const hit of hits.slice(0, maxItemsPerQuery)) {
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
        stats.errors.push(`Query '${query.text}' (${engine}): ${message}`);
      }
    }
    db.update(queries).set({ last_run_at: now }).where(eq(queries.id, query.id)).run();
  }

  return stats;
}
