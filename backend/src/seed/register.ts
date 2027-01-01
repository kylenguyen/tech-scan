import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import YAML from "yaml";
import { z } from "zod";
import type { Db } from "../db/index.ts";
import { feeds, publishers, technologies } from "../db/schema.ts";
import { codes, FIELDS, MSF_LINKS, PUBLISHER_TYPES, STAGES } from "../taxonomy.ts";
import { InputError, technologyKey } from "../util.ts";

const DEFAULT_PUBLISHERS = fileURLToPath(new URL("./publishers.yaml", import.meta.url));
const DEFAULT_TECHNOLOGIES = fileURLToPath(new URL("./technologies.yaml", import.meta.url));

const LANGUAGE = /^[A-Za-z]{2}$/;
const COUNTRY = /^[A-Za-z]{2,3}$/;

const FeedSeed = z
  .strictObject({
    kind: z.enum(["feed", "page", "pubmed"]),
    url: z.string(),
    links: z.string().optional(),
    name: z.string().optional(),
    country: z.string().regex(COUNTRY).optional(),
  })
  .superRefine((feed, ctx) => {
    if (feed.kind === "page" && feed.links === undefined) {
      ctx.addIssue({ code: "custom", path: ["links"], message: "a page feed needs links" });
    }
    if (feed.links !== undefined) {
      try {
        new RegExp(feed.links);
      } catch {
        ctx.addIssue({ code: "custom", path: ["links"], message: "links must be a valid regular expression" });
      }
    }
    if (feed.kind === "pubmed" && feed.country === undefined) {
      ctx.addIssue({ code: "custom", path: ["country"], message: "a pubmed feed needs country" });
    }
    if (feed.kind !== "pubmed" && !z.url().safeParse(feed.url).success) {
      ctx.addIssue({ code: "custom", path: ["url"], message: "must be a URL" });
    }
  });

const PublisherSeed = z.strictObject({
  name: z.string(),
  homepage: z.url(),
  type: z.enum(codes(PUBLISHER_TYPES)),
  country: z.string().regex(COUNTRY),
  language: z.string().regex(LANGUAGE),
  note: z.string().optional(),
  feeds: z.array(FeedSeed),
});

const TechnologySeed = z.strictObject({
  name: z.string(),
  field: z.enum(codes(FIELDS)),
  description: z.string(),
  stage: z.enum(codes(STAGES)),
  msf_link: z.enum(codes(MSF_LINKS)),
});

const TechnologyFileSeed = z.strictObject({
  technologies: z.array(z.unknown()),
  not_followed: z.array(z.string()),
});

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.length > 0 ? issue.path.join(".") : "(root)"}: ${issue.message}`)
    .join("; ");
}

function parsePublishers(path: string) {
  const data: unknown = YAML.parse(readFileSync(path, "utf8"));
  const file = basename(path);
  if (!Array.isArray(data)) throw new InputError(`Invalid seed file ${file}: expected a list`);
  return data.map((entry, index) => {
    const result = PublisherSeed.safeParse(entry);
    if (!result.success) {
      throw new InputError(`Invalid publisher ${index} in ${file}: ${formatIssues(result.error)}`);
    }
    return result.data;
  });
}

function parseTechnologies(path: string) {
  const data: unknown = YAML.parse(readFileSync(path, "utf8"));
  const file = basename(path);
  const shape = TechnologyFileSeed.safeParse(data);
  if (!shape.success) throw new InputError(`Invalid seed file ${file}: ${formatIssues(shape.error)}`);
  const rows = shape.data.technologies.map((entry, index) => {
    const result = TechnologySeed.safeParse(entry);
    if (!result.success) {
      throw new InputError(`Invalid technology ${index} in ${file}: ${formatIssues(result.error)}`);
    }
    return result.data;
  });
  return { technologies: rows, not_followed: shape.data.not_followed };
}

export type SeedCounts = { publishers: number; feeds: number; technologies: number; disabled: number };

/** Loads the register files, updating rows, switching off what is no longer listed and returning the counts. */
export function loadRegister(db: Db, paths: { publishers?: string; technologies?: string } = {}): SeedCounts {
  const publishersPath = paths.publishers ?? DEFAULT_PUBLISHERS;
  const technologiesPath = paths.technologies ?? DEFAULT_TECHNOLOGIES;
  const publisherRows = parsePublishers(publishersPath);
  const { technologies: technologyRows, not_followed: notFollowedNames } = parseTechnologies(technologiesPath);

  const publisherFile = basename(publishersPath);
  const listedNames = new Set<string>();
  const listedUrls = new Set<string>();
  for (const publisher of publisherRows) {
    if (listedNames.has(publisher.name)) {
      throw new InputError(`Listed twice in ${publisherFile}: ${publisher.name}`);
    }
    listedNames.add(publisher.name);
    for (const feed of publisher.feeds) {
      if (listedUrls.has(feed.url)) {
        throw new InputError(`Listed twice in ${publisherFile}: ${feed.url}`);
      }
      listedUrls.add(feed.url);
    }
  }

  const technologyFile = basename(technologiesPath);
  const listedKeys = new Set<string>();
  for (const technology of technologyRows) {
    const key = technologyKey(technology.name);
    if (listedKeys.has(key)) {
      throw new InputError(`Listed twice in ${technologyFile}: ${technology.name}`);
    }
    listedKeys.add(key);
  }

  const feedCount = publisherRows.reduce((count, publisher) => count + publisher.feeds.length, 0);
  const disabled = db.transaction((tx) => {
    const feedRows: {
      publisher_id: number;
      url: string;
      kind: string;
      name: string | null;
      links: string | null;
      country: string | null;
    }[] = [];
    for (const publisher of publisherRows) {
      const set = {
        name: publisher.name,
        homepage: publisher.homepage,
        type: publisher.type,
        country: publisher.country,
        language: publisher.language,
        note: publisher.note ?? null,
        enabled: true,
      };
      tx.insert(publishers).values(set).onConflictDoUpdate({ target: publishers.name, set }).run();
      const publisherId = tx
        .select({ id: publishers.id })
        .from(publishers)
        .where(eq(publishers.name, publisher.name))
        .get()!.id;
      for (const feed of publisher.feeds) {
        feedRows.push({
          publisher_id: publisherId,
          url: feed.url,
          kind: feed.kind,
          name: feed.name ?? null,
          links: feed.links ?? null,
          country: feed.country ?? null,
        });
      }
    }
    for (const feed of feedRows) {
      const set = { ...feed, enabled: true };
      tx.insert(feeds).values(set).onConflictDoUpdate({ target: feeds.url, set }).run();
    }
    for (const technology of technologyRows) {
      const set = {
        name: technology.name,
        name_key: technologyKey(technology.name),
        field: technology.field,
        description: technology.description,
        stage: technology.stage,
        msf_link: technology.msf_link,
        origin: "register",
        enabled: true,
      };
      tx.insert(technologies).values(set).onConflictDoUpdate({ target: technologies.name_key, set }).run();
    }

    const publisherNames = publisherRows.map((row) => row.name);
    const feedUrls = feedRows.map((row) => row.url);
    const technologyKeys = technologyRows.map((row) => technologyKey(row.name));
    const notFollowedKeys = notFollowedNames.map(technologyKey);
    let switchedOff = 0;
    switchedOff += tx
      .update(publishers)
      .set({ enabled: false })
      .where(and(eq(publishers.enabled, true), notInArray(publishers.name, publisherNames)))
      .run().changes;
    switchedOff += tx
      .update(feeds)
      .set({ enabled: false })
      .where(and(eq(feeds.enabled, true), notInArray(feeds.url, feedUrls)))
      .run().changes;
    switchedOff += tx
      .update(technologies)
      .set({ enabled: false })
      .where(
        and(
          eq(technologies.enabled, true),
          eq(technologies.origin, "register"),
          notInArray(technologies.name_key, technologyKeys),
        ),
      )
      .run().changes;
    switchedOff += tx
      .update(technologies)
      .set({ enabled: false })
      .where(and(eq(technologies.enabled, true), inArray(technologies.name_key, notFollowedKeys)))
      .run().changes;
    return switchedOff;
  });

  return {
    publishers: publisherRows.length,
    feeds: feedCount,
    technologies: technologyRows.length,
    disabled,
  };
}
