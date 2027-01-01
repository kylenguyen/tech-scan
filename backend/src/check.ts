import { eq } from "drizzle-orm";
import { z } from "zod";
import { askModel, ModelError } from "./ask.ts";
import type { Db } from "./db/index.ts";
import { publications, technologies, type Publication, type Technology } from "./db/schema.ts";
import { FetchError, type Fetcher } from "./fetch/http.ts";
import { MAX_TEXT_CHARS, readPage, type PageContent } from "./fetch/pages.ts";
import { loadPrompt, type LLMClient } from "./llm.ts";
import { findOriginal } from "./original.ts";
import { quoteFound } from "./quotes.ts";
import { codeNamed, STAGES } from "./taxonomy.ts";
import { findTechnology, promptWithTechnologies } from "./technologies.ts";
import { technologyKey } from "./util.ts";

export type CheckOutcome = "passed" | "failed" | "error";

const PROMPT_VERSION = "check_v1";
const MIN_TEXT_CHARS = 200;
const TITLE_THRESHOLD = 80;

const textOrNull = z
  .string()
  .nullable()
  .optional()
  .transform((value) => (value == null || value.trim() === "" ? null : value));

const Reply = z.object({
  same_publication: z.boolean(),
  emerging: z.boolean(),
  reason: textOrNull,
  title_english: textOrNull,
  technology: textOrNull,
  new_technology: textOrNull,
  stage: textOrNull,
  stage_quote: textOrNull,
  whats_new: textOrNull,
  whats_new_quote: textOrNull,
  application: textOrNull,
  application_quote: textOrNull,
  limit: textOrNull,
  limit_quote: textOrNull,
});

type ReplyData = z.infer<typeof Reply>;

type ChosenText = { text: string; readFrom: "full" | "summary" };

function chooseText(pub: Publication, page: PageContent | null): ChosenText | { reason: string } {
  if (page !== null) {
    const pageTitle = page.title ?? "";
    const showsTitle =
      quoteFound(pub.title, pageTitle, TITLE_THRESHOLD) ||
      quoteFound(pageTitle, pub.title, TITLE_THRESHOLD) ||
      quoteFound(pub.title, page.text.slice(0, 2000), TITLE_THRESHOLD);
    if (showsTitle && page.text.length >= MIN_TEXT_CHARS) {
      return { text: page.text.slice(0, MAX_TEXT_CHARS), readFrom: "full" };
    }
  } else if (pub.page_text !== null && pub.page_text.length >= MIN_TEXT_CHARS) {
    return { text: pub.page_text.slice(0, MAX_TEXT_CHARS), readFrom: "full" };
  }
  if (pub.summary.length >= MIN_TEXT_CHARS) {
    return { text: pub.summary.slice(0, MAX_TEXT_CHARS), readFrom: "summary" };
  }
  return {
    reason:
      page !== null && page.text.length >= MIN_TEXT_CHARS
        ? "The page does not show this title"
        : "The page could not be read, and the source gives no summary",
  };
}

function userMessage(pub: Publication, text: string): string {
  return JSON.stringify({
    title: pub.title,
    publisher: pub.publisher_name,
    finding: pub.finding,
    text: text.slice(0, MAX_TEXT_CHARS),
  });
}

function ask(db: Db, llm: LLMClient, system: string, user: string): Promise<ReplyData> {
  return askModel(db, llm, {
    purpose: "check",
    prompt: PROMPT_VERSION,
    system,
    user,
    parse: (data) => Reply.parse(data),
  });
}

function fail(db: Db, id: number, reason: string, now: Date): CheckOutcome {
  db.update(publications)
    .set({ check_passed: false, check_reason: reason, checked_at: now })
    .where(eq(publications.id, id))
    .run();
  return "failed";
}

function claimGood(value: string | null, quote: string | null, haystack: string): boolean {
  return value !== null && quote !== null && quoteFound(quote, haystack);
}

function badQuoteNames(reply: ReplyData, haystack: string): string[] {
  const names: string[] = [];
  const stage = codeNamed(STAGES, reply.stage);
  if (stage === null || reply.stage_quote === null || !quoteFound(reply.stage_quote, haystack)) {
    names.push("stage");
  }
  if (!claimGood(reply.whats_new, reply.whats_new_quote, haystack)) names.push("whats_new");
  if (
    reply.application !== null &&
    (reply.application_quote === null || !quoteFound(reply.application_quote, haystack))
  ) {
    names.push("application");
  }
  if (reply.limit !== null && (reply.limit_quote === null || !quoteFound(reply.limit_quote, haystack))) {
    names.push("limit");
  }
  return names;
}

async function checkAgainst(
  db: Db,
  llm: LLMClient,
  system: string,
  pub: Publication,
  page: PageContent | null,
  now: Date,
): Promise<CheckOutcome> {
  const chosen = chooseText(pub, page);
  if ("reason" in chosen) return fail(db, pub.id, chosen.reason, now);
  let text = chosen.text;
  let readFrom = chosen.readFrom;

  let reply: ReplyData;
  try {
    reply = await ask(db, llm, system, userMessage(pub, text));
  } catch (err) {
    if (err instanceof ModelError) return "error";
    throw err;
  }

  if (!reply.same_publication) {
    if (readFrom === "full" && pub.summary.length >= MIN_TEXT_CHARS) {
      text = pub.summary.slice(0, MAX_TEXT_CHARS);
      readFrom = "summary";
      try {
        reply = await ask(db, llm, system, userMessage(pub, text));
      } catch (err) {
        if (err instanceof ModelError) return "error";
        throw err;
      }
    }
    if (!reply.same_publication) return fail(db, pub.id, "Not the same publication", now);
  }
  if (!reply.emerging) {
    return fail(db, pub.id, `Not emerging: ${reply.reason ?? "no reason given"}`, now);
  }

  const haystack = `${pub.title}\n${text}`;
  const bad = badQuoteNames(reply, haystack);
  if (bad.length > 0) {
    const secondUser =
      userMessage(pub, text) +
      `\n\nThese quotes were not found in the text: ${bad.join(", ")}. ` +
      "Copy each quote exactly from the text, or use null.";
    let second: ReplyData | null = null;
    try {
      second = await ask(db, llm, system, secondUser);
    } catch (err) {
      if (!(err instanceof ModelError)) throw err;
    }
    if (second !== null) {
      if (!second.same_publication) return fail(db, pub.id, "Not the same publication", now);
      if (!second.emerging) {
        return fail(db, pub.id, `Not emerging: ${second.reason ?? "no reason given"}`, now);
      }
      reply = second;
    }
  }

  const whatsNew = claimGood(reply.whats_new, reply.whats_new_quote, haystack) ? reply.whats_new : null;
  if (whatsNew === null) return fail(db, pub.id, "No quote supports what is new", now);
  const stage = codeNamed(STAGES, reply.stage);
  if (stage === null || reply.stage_quote === null || !quoteFound(reply.stage_quote, haystack)) {
    return fail(db, pub.id, "No quote supports the stage", now);
  }
  const application = claimGood(reply.application, reply.application_quote, haystack) ? reply.application : null;
  const mainLimit = claimGood(reply.limit, reply.limit_quote, haystack) ? reply.limit : null;

  let name = reply.technology ?? reply.new_technology;
  if (name === null && pub.technology_id !== null) {
    const current = db.select().from(technologies).where(eq(technologies.id, pub.technology_id)).get();
    name = current?.name ?? null;
  }
  if (name === null) {
    name = pub.new_technology !== null && pub.new_technology.trim() !== "" ? pub.new_technology : null;
  }
  if (name === null) return fail(db, pub.id, "No technology named", now);

  const existing = findTechnology(db, name);
  let technology: Technology;
  if (existing !== undefined) {
    if (!existing.enabled) return fail(db, pub.id, "Technology not followed", now);
    technology = existing;
  } else {
    technology = db
      .insert(technologies)
      .values({
        name,
        name_key: technologyKey(name),
        field: pub.field ?? "",
        description: null,
        stage,
        msf_link: null,
        origin: "scan",
        first_seen_at: now,
      })
      .returning()
      .get();
  }

  db.update(publications)
    .set({
      check_passed: true,
      check_reason: null,
      checked_at: now,
      read_from: readFrom,
      stage,
      whats_new: whatsNew,
      application,
      main_limit: mainLimit,
      title_english: reply.title_english,
      technology_id: technology.id,
      new_technology: null,
      field: technology.field,
    })
    .where(eq(publications.id, pub.id))
    .run();
  return "passed";
}

export async function checkPublication(
  db: Db,
  fetcher: Fetcher,
  llm: LLMClient,
  id: number,
  now: Date,
): Promise<CheckOutcome> {
  const publication = db.select().from(publications).where(eq(publications.id, id)).get();
  if (publication === undefined) throw new Error(`Publication not found: ${id}`);
  const system = promptWithTechnologies(db, loadPrompt(PROMPT_VERSION));

  let page: PageContent | null = null;
  try {
    page = await readPage(fetcher, publication.url);
  } catch (err) {
    if (!(err instanceof FetchError)) throw err;
  }

  if (page !== null) {
    const original = await findOriginal(db, fetcher, llm, publication, page, now);
    if (original.kind === "listed") {
      return fail(db, publication.id, "Its original publication is already listed", now);
    }
    if (original.kind === "found") {
      const outcome = await checkAgainst(db, llm, system, original.publication, original.content, now);
      if (outcome === "passed") {
        fail(db, publication.id, "Listed as its original publication", now);
        return "passed";
      }
      if (outcome === "error") return "error";
    }
  }

  return checkAgainst(db, llm, system, publication, page, now);
}
