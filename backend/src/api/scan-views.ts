import { and, asc, count, desc, eq, isNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Db } from "../db/index.ts";
import {
  feeds,
  listEntries,
  publications,
  publishers,
  runs,
  technologies,
  type Feed,
  type Publication,
  type Publisher,
  type Technology,
} from "../db/schema.ts";
import { pointsOf, type Points } from "../sort.ts";
import { FIELDS, MSF_LINKS, PUBLISHER_TYPES, STAGES } from "../taxonomy.ts";
import { textKey } from "../util.ts";
import { weekStartFor, weekStartUtc } from "../week.ts";
import { HttpError } from "./deps.ts";
import { iso } from "./schemas.ts";

export type TechnologyLink = { id: number; name: string; is_new: boolean; msf_link: string | null };

export type ListEntryView = {
  position: number;
  id: number;
  title: string;
  title_english: string | null;
  url: string;
  publisher: string;
  publisher_type: string;
  country: string | null;
  published_at: string | null;
  date_kind: "published" | "found" | "unknown";
  via: { publisher: string; url: string } | null;
  technology: TechnologyLink;
  field: string;
  stage: string;
  technology_stage: string;
  whats_new: string;
  application: string | null;
  main_limit: string | null;
  points: Points;
  score: number;
  cautions: string[];
  notes: string[];
};

export type LastScan = {
  status: "running" | "success" | "failed";
  started_at: string;
  finished_at: string | null;
  new_publications: number;
};

export type ThisWeek = {
  week_start: string;
  status: "listed" | "running" | "failed" | "not_scanned" | "nothing_passed";
};

export type WeeklyList = {
  week_start: string | null;
  weeks: string[];
  this_week: ThisWeek;
  sources: { total: number; failed: number; countries_out: string[] };
  entries: ListEntryView[];
  last_scan: LastScan | null;
};

export type TechnologyRow = TechnologyLink & {
  field: string;
  stage: string;
  description: string | null;
  publications: number;
  latest_at: string | null;
};

export type TechnologyPublication = {
  id: number;
  title: string;
  title_english: string | null;
  url: string;
  publisher: string;
  country: string | null;
  published_at: string | null;
  date_kind: "published" | "found" | "unknown";
  stage: string | null;
  score: number;
  summary: string;
  main_limit: string | null;
  notes: string[];
  checked: boolean;
  listed_week: string | null;
};

export type TechnologyDetail = TechnologyRow & { items: TechnologyPublication[] };

export type SourceStatus = "failed" | "quiet" | "not_read" | "working";

export type SourceView = {
  id: number;
  name: string;
  homepage: string;
  type: string;
  country: string;
  note: string | null;
  status: SourceStatus;
  errors: string[];
  last_read_at: string | null;
  last_new_at: string | null;
};

const DAY_MS = 86_400_000;

function nameOf(list: Record<string, string>, code: string): string {
  return list[code] ?? code;
}

function englishTitle(title: string, titleEnglish: string | null): string | null {
  if (titleEnglish === null) return null;
  return textKey(titleEnglish) === textKey(title) ? null : titleEnglish;
}

function technologyLink(tech: Technology, now: Date): TechnologyLink {
  return {
    id: tech.id,
    name: tech.name,
    is_new: tech.origin === "scan" && now.getTime() - tech.first_seen_at.getTime() < 30 * DAY_MS,
    msf_link: tech.msf_link === null ? null : nameOf(MSF_LINKS, tech.msf_link),
  };
}

function entryNotes(pub: Publication): string[] {
  const notes: string[] = [];
  if (pub.publisher_type === "company_research") notes.push("Company announcement");
  if (pub.publisher_type === "state_media") notes.push("State media. Performance claims need a second source");
  if (pub.read_from === "summary") notes.push("Only the abstract or summary could be read");
  return notes;
}

function entryCautions(pub: Publication): string[] {
  const cautions: string[] = [];
  if (pub.publisher_type === "company_research") cautions.push("Self-reported");
  if (pub.publisher_type === "state_media") cautions.push("Needs a second source");
  if (pub.read_from === "summary") cautions.push("Abstract only");
  return cautions;
}

function countriesOut(sources: SourceView[]): string[] {
  const working = new Set<string>();
  const notWorking = new Set<string>();
  for (const source of sources) {
    if (source.status === "working") working.add(source.country);
    else if (source.status !== "not_read") notWorking.add(source.country);
  }
  return [...notWorking].filter((country) => !working.has(country)).sort();
}

function lastScan(db: Db): LastScan | null {
  const run = db.select().from(runs).orderBy(desc(runs.id)).limit(1).get();
  if (!run) return null;
  const numberFromStats = (key: string) => {
    const value = run.stats[key];
    return typeof value === "number" ? value : 0;
  };
  return {
    status: run.status as LastScan["status"],
    started_at: iso(run.started_at)!,
    finished_at: iso(run.finished_at),
    new_publications: numberFromStats("new_publications"),
  };
}

function entryViews(db: Db, week: string, now: Date): ListEntryView[] {
  const via = alias(publications, "via");
  const rows = db
    .select({
      position: listEntries.position,
      publication: publications,
      technology: technologies,
      viaPublisher: via.publisher_name,
      viaUrl: via.url,
    })
    .from(listEntries)
    .innerJoin(publications, eq(publications.id, listEntries.publication_id))
    .innerJoin(technologies, eq(technologies.id, publications.technology_id))
    .leftJoin(via, eq(via.id, publications.via_id))
    .where(eq(listEntries.week_start, week))
    .orderBy(asc(listEntries.position))
    .all();

  return rows.map((row) => {
    const pub = row.publication;
    return {
      position: row.position,
      id: pub.id,
      title: pub.title,
      title_english: englishTitle(pub.title, pub.title_english),
      url: pub.url,
      publisher: pub.publisher_name,
      publisher_type: nameOf(PUBLISHER_TYPES, pub.publisher_type),
      country: pub.country,
      published_at: iso(pub.published_at),
      date_kind: pub.date_kind as ListEntryView["date_kind"],
      via:
        row.viaPublisher === null || row.viaUrl === null
          ? null
          : { publisher: row.viaPublisher, url: row.viaUrl },
      technology: technologyLink(row.technology, now),
      field: nameOf(FIELDS, pub.field ?? ""),
      stage: nameOf(STAGES, pub.stage ?? ""),
      technology_stage: nameOf(STAGES, row.technology.stage),
      whats_new: pub.whats_new ?? "",
      application: pub.application,
      main_limit: pub.main_limit,
      points: pointsOf(
        { advance: pub.advance ?? 0, movement: pub.movement ?? 0, reach: pub.reach ?? 0 },
        pub.publisher_type,
      ),
      score: pub.score ?? 0,
      cautions: entryCautions(pub),
      notes: entryNotes(pub),
    };
  });
}

export function getWeeklyList(db: Db, now: Date, week: string | null, timezone: string): WeeklyList {
  const weeks = db
    .selectDistinct({ week_start: listEntries.week_start })
    .from(listEntries)
    .orderBy(desc(listEntries.week_start))
    .all()
    .map((row) => row.week_start);

  let target: string | null;
  if (week !== null) {
    if (!weeks.includes(week)) throw new HttpError(404, "No list for that week");
    target = week;
  } else {
    target = weeks[0] ?? null;
  }

  const weekStart = weekStartFor(now, timezone);
  const last_scan = lastScan(db);
  let status: ThisWeek["status"];
  if (weeks.includes(weekStart)) {
    status = "listed";
  } else if (last_scan?.status === "running") {
    status = "running";
  } else if (
    last_scan === null ||
    new Date(last_scan.started_at).getTime() < weekStartUtc(weekStart, timezone).getTime()
  ) {
    status = "not_scanned";
  } else if (last_scan.status === "failed") {
    status = "failed";
  } else {
    status = "nothing_passed";
  }

  const sources = listSources(db, now);
  return {
    week_start: target,
    weeks,
    this_week: { week_start: weekStart, status },
    sources: {
      total: sources.length,
      failed: sources.filter((source) => source.status === "failed").length,
      countries_out: countriesOut(sources),
    },
    entries: target === null ? [] : entryViews(db, target, now),
    last_scan,
  };
}

type TechStats = { publications: number; latest_at: string | null };

function technologyStats(db: Db): Map<number, TechStats> {
  const rows = db
    .select({
      technology_id: publications.technology_id,
      publications: count(),
      latest_at: sql<number | null>`max(${publications.published_at})`,
    })
    .from(publications)
    .where(
      and(
        eq(publications.status, "sorted"),
        or(isNull(publications.check_passed), eq(publications.check_passed, true)),
      ),
    )
    .groupBy(publications.technology_id)
    .all();

  const stats = new Map<number, TechStats>();
  for (const row of rows) {
    if (row.technology_id === null) continue;
    stats.set(row.technology_id, {
      publications: row.publications,
      latest_at: row.latest_at === null ? null : iso(new Date(Number(row.latest_at))),
    });
  }
  return stats;
}

function toTechnologyRow(tech: Technology, stat: TechStats | undefined, now: Date): TechnologyRow {
  return {
    ...technologyLink(tech, now),
    field: nameOf(FIELDS, tech.field),
    stage: nameOf(STAGES, tech.stage),
    description: tech.description,
    publications: stat?.publications ?? 0,
    latest_at: stat?.latest_at ?? null,
  };
}

export function listTechnologies(db: Db, now: Date): TechnologyRow[] {
  const stats = technologyStats(db);
  const rows = db
    .select()
    .from(technologies)
    .where(eq(technologies.enabled, true))
    .orderBy(asc(sql`lower(${technologies.name})`))
    .all();
  return rows.map((row) => toTechnologyRow(row, stats.get(row.id), now));
}

export function getTechnology(db: Db, id: number, now: Date): TechnologyDetail {
  const tech = Number.isInteger(id)
    ? db
        .select()
        .from(technologies)
        .where(and(eq(technologies.id, id), eq(technologies.enabled, true)))
        .get()
    : undefined;
  if (!tech) throw new HttpError(404, "Technology not found");

  const items = db
    .select({
      publication: publications,
      listed_week: listEntries.week_start,
    })
    .from(publications)
    .leftJoin(listEntries, eq(listEntries.publication_id, publications.id))
    .where(
      and(
        eq(publications.technology_id, tech.id),
        eq(publications.status, "sorted"),
        or(isNull(publications.check_passed), eq(publications.check_passed, true)),
      ),
    )
    .orderBy(
      desc(sql`coalesce(${publications.check_passed}, 0)`),
      desc(publications.published_at),
      desc(publications.id),
    )
    .limit(100)
    .all()
    .map((row) => {
      const pub = row.publication;
      return {
        id: pub.id,
        title: pub.title,
        title_english: englishTitle(pub.title, pub.title_english),
        url: pub.url,
        publisher: pub.publisher_name,
        country: pub.country,
        published_at: iso(pub.published_at),
        date_kind: pub.date_kind as TechnologyPublication["date_kind"],
        stage: pub.stage === null ? null : nameOf(STAGES, pub.stage),
        score: pub.score ?? 0,
        summary: pub.whats_new ?? pub.finding ?? "",
        main_limit: pub.main_limit,
        notes: entryNotes(pub),
        checked: pub.check_passed === true,
        listed_week: row.listed_week,
      };
    });

  return { ...toTechnologyRow(tech, technologyStats(db).get(tech.id), now), items };
}

function newestOf(values: (Date | null)[]): Date | null {
  let newest: Date | null = null;
  for (const value of values) {
    if (value === null) continue;
    if (newest === null || value.getTime() > newest.getTime()) newest = value;
  }
  return newest;
}

function sourceView(publisher: Publisher, active: Feed[], now: Date): SourceView {
  const errors = active.filter((feed) => feed.last_error !== null).map((feed) => feed.last_error!);
  let status: SourceStatus;
  if (errors.length > 0) {
    status = "failed";
  } else if (active.every((feed) => feed.last_polled_at === null)) {
    status = "not_read";
  } else {
    const newest = newestOf(active.map((feed) => feed.last_new_at ?? feed.created_at))!;
    status = now.getTime() - newest.getTime() > 60 * DAY_MS ? "quiet" : "working";
  }

  return {
    id: publisher.id,
    name: publisher.name,
    homepage: publisher.homepage,
    type: nameOf(PUBLISHER_TYPES, publisher.type),
    country: publisher.country,
    note: publisher.note,
    status,
    errors,
    last_read_at: iso(newestOf(active.map((feed) => feed.last_polled_at))),
    last_new_at: iso(newestOf(active.map((feed) => feed.last_new_at))),
  };
}

export function listSources(db: Db, now: Date): SourceView[] {
  const publisherRows = db.select().from(publishers).where(eq(publishers.enabled, true)).all();
  const feedRows = db.select().from(feeds).where(eq(feeds.enabled, true)).orderBy(asc(feeds.id)).all();
  const feedsByPublisher = new Map<number, Feed[]>();
  for (const feed of feedRows) {
    const list = feedsByPublisher.get(feed.publisher_id);
    if (list) list.push(feed);
    else feedsByPublisher.set(feed.publisher_id, [feed]);
  }

  const rank: Record<SourceStatus, number> = { failed: 0, quiet: 1, not_read: 2, working: 3 };
  const sources: SourceView[] = [];
  for (const publisher of publisherRows) {
    const active = feedsByPublisher.get(publisher.id);
    if (!active) continue;
    sources.push(sourceView(publisher, active, now));
  }
  sources.sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name));
  return sources;
}
