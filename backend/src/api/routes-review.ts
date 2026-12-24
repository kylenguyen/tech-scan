import { and, desc, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { extractions, initiatives, labels, queueItems, type Initiative } from "../db/schema.ts";
import { weekStartFor } from "../queue.ts";
import { currentUser, HttpError, parseOr422, requireReviewer, type AppContext } from "./deps.ts";
import { LabelRequestSchema, toSummary, type QueueEntry, type ReviewQueue } from "./schemas.ts";

function evidenceCount(ctx: AppContext, initiativeId: number): number {
  return (
    ctx.db
      .select({ count: sql<number>`count(*)` })
      .from(extractions)
      .where(eq(extractions.initiative_id, initiativeId))
      .get()?.count ?? 0
  );
}

function requireInitiative(ctx: AppContext, id: number): Initiative {
  const initiative = Number.isInteger(id)
    ? ctx.db.select().from(initiatives).where(eq(initiatives.id, id)).get()
    : undefined;
  if (!initiative) throw new HttpError(404, "Initiative not found");
  return initiative;
}

export function registerReviewRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get("/api/review/queue", async (req) => {
    currentUser(ctx, req);
    const week = weekStartFor(ctx.nowFn(), ctx.settings.timezone);
    const rows = ctx.db
      .select({ item: queueItems, initiative: initiatives })
      .from(queueItems)
      .innerJoin(initiatives, eq(initiatives.id, queueItems.initiative_id))
      .where(eq(queueItems.week_start, week))
      .orderBy(queueItems.position)
      .all();
    const done = rows.filter((row) => row.item.status === "done").length;
    const pending = rows.length - done;
    const items: QueueEntry[] = rows.map(({ item, initiative }) => ({
      queue_item_id: item.id,
      position: item.position,
      reason: item.reason as QueueEntry["reason"],
      status: item.status as QueueEntry["status"],
      initiative: toSummary(initiative, evidenceCount(ctx, initiative.id)),
    }));
    const queue: ReviewQueue = {
      week_start: week,
      total: rows.length,
      done,
      minutes_left: Math.ceil(pending * 1.5),
      items,
    };
    return queue;
  });

  app.post<{ Params: { id: string } }>("/api/initiatives/:id/label", async (req) => {
    const user = requireReviewer(ctx, req);
    const body = parseOr422(LabelRequestSchema, req.body);
    const id = Number(req.params.id);
    const initiative = requireInitiative(ctx, id);
    const now = ctx.nowFn();
    const week = weekStartFor(now, ctx.settings.timezone);

    const updated = ctx.db.transaction((tx) => {
      tx.insert(labels)
        .values({
          initiative_id: id,
          user_id: user.id,
          label: body.label,
          reason_code: body.reason_code,
          note: body.note,
          suggested_label: initiative.suggested_label,
          created_at: now,
        })
        .run();
      const row = tx
        .update(initiatives)
        .set({ label: body.label, labelled_at: now })
        .where(eq(initiatives.id, id))
        .returning()
        .get();
      tx.update(queueItems)
        .set({ status: "done" })
        .where(and(eq(queueItems.week_start, week), eq(queueItems.initiative_id, id)))
        .run();
      return row;
    });

    return toSummary(updated, evidenceCount(ctx, id));
  });

  app.delete<{ Params: { id: string } }>("/api/initiatives/:id/label", async (req) => {
    requireReviewer(ctx, req);
    const id = Number(req.params.id);
    requireInitiative(ctx, id);
    const history = ctx.db
      .select()
      .from(labels)
      .where(eq(labels.initiative_id, id))
      .orderBy(desc(labels.created_at), desc(labels.id))
      .all();
    if (history.length === 0) throw new HttpError(409, "No label to undo");

    const newest = history[0];
    const next = history[1] ?? null;
    const now = ctx.nowFn();
    const week = weekStartFor(now, ctx.settings.timezone);

    const updated = ctx.db.transaction((tx) => {
      tx.delete(labels).where(eq(labels.id, newest.id)).run();
      const row = tx
        .update(initiatives)
        .set({ label: next?.label ?? null, labelled_at: next?.created_at ?? null })
        .where(eq(initiatives.id, id))
        .returning()
        .get();
      if (next === null) {
        tx.update(queueItems)
          .set({ status: "pending" })
          .where(and(eq(queueItems.week_start, week), eq(queueItems.initiative_id, id)))
          .run();
      }
      return row;
    });

    return toSummary(updated, evidenceCount(ctx, id));
  });
}
