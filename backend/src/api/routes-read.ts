import { readFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import type { FastifyInstance } from "fastify";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, like, lt, or, sql } from "drizzle-orm";
import { snapshotDir } from "../config.ts";
import type { Db } from "../db/index.ts";
import {
  documents,
  extractions,
  initiativeEvents,
  initiatives,
  labels,
  queueItems,
  runs,
  sources,
  users,
  type Initiative,
} from "../db/schema.ts";
import { weekStartFor, weekStartUtc } from "../queue.ts";
import {
  AREAS,
  CHECKLIST_ITEMS,
  ECOSYSTEM_MECHANISMS,
  EVIDENCE_LEVELS,
  KINDS,
  LABELS,
  LABEL_KEYS,
  PILLARS,
  PROBLEMS,
  PROFESSIONAL_TASKS,
  READINESS,
  REASON_CODES,
  RISKS,
  STAGES,
  TECH_AREAS,
  TECH_TYPES,
  type Kind,
} from "../taxonomy.ts";
import {
  LibraryQuerySchema,
  iso,
  toSummary,
  type ChecklistEntry,
  type CodeLabel,
  type EvidenceItem,
  type InitiativeDetail,
  type InitiativePage,
  type InitiativeSummary,
  type LabelEntry,
  type Meta,
  type Overview,
  type TimelineEvent,
} from "./schemas.ts";
import { HttpError, currentUser, parseOr422, type AppContext } from "./deps.ts";

function codeLabels(list: Record<string, string>): CodeLabel[] {
  return Object.entries(list).map(([code, name]) => ({ code, name }));
}

function evidenceCounts(db: Db, ids: number[]): Map<number, number> {
  if (ids.length === 0) return new Map();
  const rows = db
    .select({ id: extractions.initiative_id, n: count() })
    .from(extractions)
    .where(inArray(extractions.initiative_id, ids))
    .groupBy(extractions.initiative_id)
    .all();
  const counts = new Map<number, number>();
  for (const row of rows) {
    if (row.id !== null) counts.set(row.id, row.n);
  }
  return counts;
}

function toSummaries(db: Db, rows: Initiative[]): InitiativeSummary[] {
  const counts = evidenceCounts(
    db,
    rows.map((row) => row.id),
  );
  return rows.map((row) => toSummary(row, counts.get(row.id) ?? 0));
}

export function registerReadRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { settings, db, nowFn } = ctx;

  app.get("/api/meta", async (req) => {
    currentUser(ctx, req);
    const countries = db
      .selectDistinct({ country: initiatives.country })
      .from(initiatives)
      .where(isNotNull(initiatives.country))
      .all()
      .map((row) => row.country)
      .filter((country): country is string => country !== null)
      .sort();
    const meta: Meta = {
      kinds: codeLabels(KINDS),
      tech_areas: codeLabels(TECH_AREAS),
      problems: codeLabels(PROBLEMS),
      readiness: codeLabels(READINESS),
      pillars: codeLabels(PILLARS),
      areas: codeLabels(AREAS),
      professional_tasks: codeLabels(PROFESSIONAL_TASKS),
      ecosystem_mechanisms: codeLabels(ECOSYSTEM_MECHANISMS),
      tech_types: codeLabels(TECH_TYPES),
      stages: codeLabels(STAGES),
      evidence_levels: codeLabels(EVIDENCE_LEVELS),
      risks: codeLabels(RISKS),
      labels: Object.entries(LABELS).map(([code, name]) => ({
        code,
        name,
        key: LABEL_KEYS[code as keyof typeof LABEL_KEYS],
      })),
      reason_codes: codeLabels(REASON_CODES),
      checklist_items: codeLabels(CHECKLIST_ITEMS),
      countries,
    };
    return meta;
  });

  app.get("/api/overview", async (req) => {
    currentUser(ctx, req);
    const now = nowFn();
    const tz = settings.timezone;
    const weekStart = weekStartFor(now, tz);
    const weekStartAt = weekStartUtc(weekStart, tz);
    const rawPillar = (req.query as { pillar?: string }).pillar;
    const pillar = typeof rawPillar === "string" && rawPillar !== "" ? rawPillar : undefined;
    const pillarWhere = pillar ? like(initiatives.pillars, `%"${pillar}"%`) : undefined;

    const newOf = (kind: Kind) =>
      and(eq(initiatives.kind, kind), gte(initiatives.first_seen_at, weekStartAt), pillarWhere);
    const countNew = (kind: Kind) => db.select({ n: count() }).from(initiatives).where(newOf(kind)).get()!.n;
    const topNew = (kind: Kind) =>
      toSummaries(
        db,
        db
          .select()
          .from(initiatives)
          .where(newOf(kind))
          .orderBy(sql`${initiatives.priority} is null`, desc(initiatives.priority), desc(initiatives.id))
          .limit(5)
          .all(),
      );

    const eventConditions = [eq(initiativeEvents.kind, "stage_change"), gte(initiativeEvents.occurred_at, weekStartAt)];
    if (pillarWhere) eventConditions.push(pillarWhere);

    const updatesThisWeek = db
      .select({ n: count() })
      .from(initiativeEvents)
      .innerJoin(initiatives, eq(initiativeEvents.initiative_id, initiatives.id))
      .where(and(...eventConditions))
      .get()!.n;

    const updateRows = db
      .select({
        initiative_id: initiativeEvents.initiative_id,
        name: initiatives.name,
        from_stage: initiativeEvents.from_stage,
        to_stage: initiativeEvents.to_stage,
        occurred_at: initiativeEvents.occurred_at,
      })
      .from(initiativeEvents)
      .innerJoin(initiatives, eq(initiativeEvents.initiative_id, initiatives.id))
      .where(and(...eventConditions))
      .orderBy(desc(initiativeEvents.occurred_at), desc(initiativeEvents.id))
      .limit(10)
      .all();
    const updates = updateRows.map((row) => ({ ...row, occurred_at: iso(row.occurred_at)! }));

    const toReview = db
      .select({ n: count() })
      .from(queueItems)
      .where(and(eq(queueItems.week_start, weekStart), eq(queueItems.status, "pending")))
      .get()!.n;

    const shortlisted = db
      .select({ n: count() })
      .from(initiatives)
      .where(inArray(initiatives.label, ["shortlist", "trial_candidate"]))
      .get()!.n;

    const currentMonday = Temporal.PlainDate.from(weekStart);
    const weekStarts = Array.from({ length: 12 }, (_, index) =>
      currentMonday.subtract({ weeks: 11 - index }).toString(),
    );
    const bounds = weekStarts.map((start, index) => ({
      week_start: start,
      start: weekStartUtc(start, tz),
      end: weekStartUtc(
        index === 11
          ? currentMonday.add({ weeks: 1 }).toString()
          : weekStarts[index + 1],
        tz,
      ),
    }));
    const newByPillar = bounds.map((bound) => ({ week_start: bound.week_start, A: 0, B: 0, C: 0 }));
    const newRows = db
      .select({ first_seen_at: initiatives.first_seen_at, pillars: initiatives.pillars })
      .from(initiatives)
      .where(
        and(
          eq(initiatives.kind, "initiative"),
          gte(initiatives.first_seen_at, bounds[0].start),
          lt(initiatives.first_seen_at, bounds[11].end),
        ),
      )
      .all();
    for (const row of newRows) {
      const time = row.first_seen_at.getTime();
      const index = bounds.findIndex(
        (bound) => time >= bound.start.getTime() && time < bound.end.getTime(),
      );
      if (index === -1) continue;
      for (const pillarCode of row.pillars) {
        if (pillarCode === "A" || pillarCode === "B" || pillarCode === "C") {
          newByPillar[index][pillarCode] += 1;
        }
      }
    }

    const run = db.select().from(runs).orderBy(desc(runs.started_at), desc(runs.id)).limit(1).get();
    const lastRun = run
      ? {
          started_at: iso(run.started_at)!,
          finished_at: iso(run.finished_at),
          status: run.status,
          new_documents: typeof run.stats.new_documents === "number" ? run.stats.new_documents : 0,
          initiatives_new: typeof run.stats.initiatives_new === "number" ? run.stats.initiatives_new : 0,
        }
      : null;

    const overview: Overview = {
      week_start: weekStart,
      kpis: {
        new_this_week: countNew("initiative"),
        new_technologies: countNew("technology"),
        updates_this_week: updatesThisWeek,
        to_review: toReview,
        review_minutes_left: Math.ceil(toReview * 1.5),
        shortlisted,
      },
      top_picks: topNew("initiative"),
      tech_picks: topNew("technology"),
      updates,
      new_by_pillar: newByPillar,
      last_run: lastRun,
    };
    return overview;
  });

  app.get("/api/initiatives", async (req) => {
    currentUser(ctx, req);
    const query = parseOr422(LibraryQuerySchema, req.query);
    const conditions = [];

    if (query.q !== undefined) {
      const needle = `%${query.q.toLowerCase()}%`;
      const qCondition = or(
        like(sql<string>`lower(${initiatives.name})`, needle),
        like(sql<string>`lower(${initiatives.summary})`, needle),
        like(sql<string>`lower(${initiatives.implementing_org})`, needle),
      );
      if (qCondition) conditions.push(qCondition);
    }
    if (query.pillar !== undefined) {
      conditions.push(like(initiatives.pillars, `%"${query.pillar}"%`));
    }
    if (query.country !== undefined) {
      conditions.push(eq(initiatives.country, query.country));
    }
    if (query.stage !== undefined) {
      conditions.push(eq(initiatives.stage, query.stage));
    }
    if (query.tech !== undefined) {
      conditions.push(like(initiatives.tech_types, `%"${query.tech}"%`));
    }
    if (query.kind !== undefined) conditions.push(eq(initiatives.kind, query.kind));
    if (query.tech_area !== undefined) {
      conditions.push(like(initiatives.tech_areas, `%"${query.tech_area}"%`));
    }
    if (query.problem !== undefined) {
      conditions.push(like(initiatives.problems, `%"${query.problem}"%`));
    }
    if (query.label !== undefined) {
      conditions.push(
        query.label === "unlabelled" ? isNull(initiatives.label) : eq(initiatives.label, query.label),
      );
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const total = db.select({ n: count() }).from(initiatives).where(where).get()!.n;

    const order =
      query.sort === "recent"
        ? [desc(initiatives.first_seen_at), desc(initiatives.id)]
        : query.sort === "name"
          ? [asc(sql`lower(${initiatives.name})`), desc(initiatives.id)]
          : [sql`${initiatives.priority} is null`, desc(initiatives.priority), desc(initiatives.id)];

    const rows = db
      .select()
      .from(initiatives)
      .where(where)
      .orderBy(...order)
      .limit(query.page_size)
      .offset((query.page - 1) * query.page_size)
      .all();

    const page: InitiativePage = {
      items: toSummaries(db, rows),
      total,
      page: query.page,
      page_size: query.page_size,
    };
    return page;
  });

  app.get("/api/initiatives/:id", async (req) => {
    currentUser(ctx, req);
    const id = Number((req.params as { id: string }).id);
    const initiative = Number.isInteger(id)
      ? db.select().from(initiatives).where(eq(initiatives.id, id)).get()
      : undefined;
    if (!initiative) throw new HttpError(404, "Initiative not found");

    const evidenceRows = db
      .select({
        document_id: documents.id,
        url: documents.url,
        title: documents.title,
        source_name: sources.name,
        published_at: documents.published_at,
        fetched_at: documents.fetched_at,
        language: documents.language,
        data: extractions.data,
        snapshot_path: documents.snapshot_path,
      })
      .from(extractions)
      .innerJoin(documents, eq(extractions.document_id, documents.id))
      .leftJoin(sources, eq(documents.source_id, sources.id))
      .where(eq(extractions.initiative_id, initiative.id))
      .orderBy(desc(documents.fetched_at), desc(documents.id), desc(extractions.id))
      .all();
    const evidence: EvidenceItem[] = evidenceRows.map((row) => ({
      document_id: row.document_id,
      url: row.url,
      title: row.title,
      source_name: row.source_name,
      published_at: iso(row.published_at),
      fetched_at: iso(row.fetched_at),
      language: row.language,
      quotes: (row.data.supporting_quotes as Record<string, string> | undefined) ?? {},
      has_snapshot: row.snapshot_path !== null,
    }));

    const timelineRows = db
      .select()
      .from(initiativeEvents)
      .where(eq(initiativeEvents.initiative_id, initiative.id))
      .orderBy(asc(initiativeEvents.occurred_at), asc(initiativeEvents.id))
      .all();
    const timeline: TimelineEvent[] = timelineRows.map((row) => ({
      kind: row.kind as TimelineEvent["kind"],
      from_stage: row.from_stage,
      to_stage: row.to_stage,
      occurred_at: iso(row.occurred_at)!,
      document_id: row.document_id,
    }));

    const labelRows = db
      .select({
        label: labels.label,
        reason_code: labels.reason_code,
        note: labels.note,
        username: users.username,
        suggested_label: labels.suggested_label,
        created_at: labels.created_at,
      })
      .from(labels)
      .innerJoin(users, eq(labels.user_id, users.id))
      .where(eq(labels.initiative_id, initiative.id))
      .orderBy(desc(labels.created_at), desc(labels.id))
      .all();
    const labelEntries: LabelEntry[] = labelRows.map((row) => ({
      label: row.label,
      reason_code: row.reason_code,
      note: row.note,
      username: row.username,
      suggested_label: row.suggested_label,
      created_at: iso(row.created_at)!,
    }));

    const checklist: ChecklistEntry[] = initiative.checklist.map((entry) => ({
      item: entry.item,
      answer: entry.answer as ChecklistEntry["answer"],
      note: entry.note,
    }));

    const detail: InitiativeDetail = {
      ...toSummary(initiative, evidence.length),
      professional_tasks: initiative.professional_tasks,
      ecosystem_mechanisms: initiative.ecosystem_mechanisms,
      partners: initiative.partners,
      vendors: initiative.vendors,
      funders: initiative.funders,
      risks: initiative.risks,
      problem_addressed: initiative.problem_addressed,
      target_population: initiative.target_population,
      evidence_level: initiative.evidence_level,
      start_date: initiative.start_date,
      scale: initiative.scale,
      funding: initiative.funding,
      outcomes_claimed: initiative.outcomes_claimed,
      score_reasons: initiative.score_reasons,
      checklist,
      risk_reasons: initiative.risk_reasons,
      evidence,
      timeline,
      labels: labelEntries,
    };
    return detail;
  });

  app.get("/api/documents/:id/snapshot", async (req, reply) => {
    currentUser(ctx, req);
    const id = Number((req.params as { id: string }).id);
    const doc = Number.isInteger(id)
      ? db.select().from(documents).where(eq(documents.id, id)).get()
      : undefined;
    if (!doc || !doc.snapshot_path) throw new HttpError(404, "Snapshot not found");

    const root = resolve(snapshotDir(settings));
    const filePath = resolve(join(snapshotDir(settings), doc.snapshot_path));
    const rel = relative(root, filePath);
    if (!rel || rel.startsWith("..") || isAbsolute(rel)) {
      throw new HttpError(404, "Snapshot not found");
    }
    let bytes: Buffer;
    try {
      bytes = readFileSync(filePath);
    } catch {
      throw new HttpError(404, "Snapshot not found");
    }
    reply.type(doc.content_type || "application/octet-stream");
    reply.header("Content-Security-Policy", "sandbox");
    reply.header("X-Content-Type-Options", "nosniff");
    return reply.send(bytes);
  });
}
