import { asc, eq, or } from "drizzle-orm";
import { z } from "zod";
import { askModel, ModelError } from "./ask.ts";
import type { Db } from "./db/index.ts";
import { listEntries, publications, publishers, type Publication } from "./db/schema.ts";
import { FetchError, type Fetcher } from "./fetch/http.ts";
import { readPage, type PageContent } from "./fetch/pages.ts";
import { normaliseUrl } from "./fetch/text.ts";
import { loadPrompt, type LLMClient } from "./llm.ts";
import { scoreOf } from "./sort.ts";
import { textKey } from "./util.ts";

export type OriginalResult =
  | { kind: "none" }
  | { kind: "listed" }
  | { kind: "found"; publication: Publication; content: PageContent };

const EXCLUDED_HOSTS = [
  "arxiv.org",
  "medrxiv.org",
  "biorxiv.org",
  "ssrn.com",
  "researchgate.net",
  "github.com",
  "techxplore.com",
  "phys.org",
  "sciencedaily.com",
  "thequantuminsider.com",
  "x.com",
  "twitter.com",
  "facebook.com",
  "linkedin.com",
  "youtube.com",
  "instagram.com",
  "t.co",
  "bsky.app",
  "reddit.com",
];

const ORIGINAL_TYPES = new Set([
  "government",
  "research_institute",
  "university",
  "journal",
  "international_body",
  "company_research",
]);

const PROMPT_VERSION = "original_v1";
const MIN_TEXT_CHARS = 200;
const MIN_TITLE_KEY_CHARS = 20;
const STORY_TEXT_CHARS = 6000;

const Reply = z.object({
  link: z.number().nullable().default(null),
  publisher: z.string().nullable().default(null),
  publisher_type: z.string().nullable().default(null),
});

function hostOf(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}

function isExcludedHost(host: string): boolean {
  return EXCLUDED_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export async function findOriginal(
  db: Db,
  fetcher: Fetcher,
  llm: LLMClient,
  story: Publication,
  page: PageContent,
  now: Date,
): Promise<OriginalResult> {
  if (story.publisher_type !== "media" && story.publisher_type !== "state_media") return { kind: "none" };
  const links: { n: number; text: string; url: string }[] = [];
  for (const item of page.links) {
    if (!isExcludedHost(hostOf(item.url))) {
      links.push({ n: links.length + 1, text: item.text, url: item.url });
    }
  }
  if (links.length === 0) return { kind: "none" };

  let reply: z.infer<typeof Reply>;
  try {
    reply = await askModel(db, llm, {
      purpose: "original",
      prompt: PROMPT_VERSION,
      system: loadPrompt(PROMPT_VERSION),
      user: JSON.stringify({ title: story.title, story: page.text.slice(0, STORY_TEXT_CHARS), links }),
      parse: (data) => Reply.parse(data),
    });
  } catch (err) {
    if (err instanceof ModelError) return { kind: "none" };
    throw err;
  }

  if (reply.link === null) return { kind: "none" };
  const link = links.find((item) => item.n === reply.link);
  if (link === undefined) return { kind: "none" };
  const publisherName = reply.publisher;
  const publisherType = reply.publisher_type;
  if (publisherName === null || publisherName.trim() === "") return { kind: "none" };
  if (publisherType === null || !ORIGINAL_TYPES.has(publisherType)) return { kind: "none" };

  let content: PageContent;
  try {
    content = await readPage(fetcher, link.url);
  } catch (err) {
    if (err instanceof FetchError) return { kind: "none" };
    throw err;
  }
  if (content.text.length < MIN_TEXT_CHARS || content.title === null) return { kind: "none" };
  const contentHost = hostOf(content.url);
  if (isExcludedHost(contentHost) || contentHost === hostOf(story.url)) return { kind: "none" };
  const title = content.title;
  const titleKey = textKey(title);

  const contentUrl = normaliseUrl(content.url);
  const linkUrl = normaliseUrl(link.url);
  const matches = [eq(publications.url, contentUrl), eq(publications.url, linkUrl)];
  if (titleKey.length >= MIN_TITLE_KEY_CHARS) matches.push(eq(publications.title_key, titleKey));
  const existing = db
    .select()
    .from(publications)
    .where(or(...matches))
    .orderBy(asc(publications.id))
    .get();

  if (existing !== undefined) {
    const listed = db.select().from(listEntries).where(eq(listEntries.publication_id, existing.id)).get();
    if (listed !== undefined) return { kind: "listed" };
    if (existing.check_passed === false) return { kind: "none" };
  }

  const publisher = db
    .select()
    .from(publishers)
    .where(eq(publishers.enabled, true))
    .orderBy(asc(publishers.id))
    .all()
    .find((row) => hostOf(row.homepage) === contentHost);
  const originalType = publisher?.type ?? publisherType;

  const values = {
    publisher_id: publisher?.id ?? null,
    via_id: story.id,
    publisher_name: publisher?.name ?? publisherName,
    publisher_type: originalType,
    country: publisher?.country ?? null,
    language: publisher?.language ?? null,
    title,
    title_key: titleKey,
    page_text: content.text,
    needs_page: false,
    published_at:
      content.published_at === null
        ? story.published_at
        : content.published_at.getTime() > now.getTime()
          ? now
          : content.published_at,
    date_kind: content.published_at === null ? "found" : "published",
    discovered_at: now,
    status: "sorted",
    field: story.field,
    technology_id: story.technology_id,
    new_technology: story.new_technology,
    stage: story.stage,
    advance: story.advance,
    movement: story.movement,
    reach: story.reach,
    finding: story.finding,
    check_passed: null,
    check_reason: null,
    checked_at: null,
    read_from: null,
    whats_new: null,
    application: null,
    main_limit: null,
    title_english: null,
    score: scoreOf(
      { advance: story.advance ?? 0, movement: story.movement ?? 0, reach: story.reach ?? 0 },
      originalType,
    ),
  };

  let publication: Publication;
  if (existing === undefined) {
    publication = db
      .insert(publications)
      .values({ url: contentUrl, ...values })
      .returning()
      .get();
  } else {
    publication = db.update(publications).set(values).where(eq(publications.id, existing.id)).returning().get();
  }
  return { kind: "found", publication, content };
}
