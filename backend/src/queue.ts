import { and, desc, eq, inArray, isNotNull, isNull, notInArray } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { initiatives, queueItems } from "./db/schema.ts";

/** The Monday 00:00 week start containing `now`, as YYYY-MM-DD in time zone `tz`. */
export function weekStartFor(now: Date, tz: string): string {
  const local = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(tz).toPlainDate();
  return local.subtract({ days: local.dayOfWeek - 1 }).toString();
}

/** The instant of Monday 00:00 for `weekStart` in time zone `tz`. */
export function weekStartUtc(weekStart: string, tz: string): Date {
  return new Date(Temporal.PlainDate.from(weekStart).toZonedDateTime({ timeZone: tz }).epochMilliseconds);
}

/** Tops up the review list for `weekStart` to `size` technologies, highest priority first. Those suggested as not
 *  relevant or already in Singapore stay in the library only. With `replacePending`, items not reviewed yet are
 *  chosen again. Returns the number of items added. */
export function buildQueue(db: Db, weekStart: string, size: number, replacePending = false): number {
  return db.transaction((tx) => {
    if (replacePending) {
      tx.delete(queueItems)
        .where(and(eq(queueItems.week_start, weekStart), eq(queueItems.status, "pending")))
        .run();
    }
    const existing = tx
      .select({ position: queueItems.position })
      .from(queueItems)
      .where(eq(queueItems.week_start, weekStart))
      .all();
    const slots = size - existing.length;
    if (slots <= 0) return 0;

    const chosen = tx
      .select({ id: initiatives.id })
      .from(initiatives)
      .where(
        and(
          isNull(initiatives.label),
          isNotNull(initiatives.priority),
          inArray(initiatives.suggested_label, ["shortlist", "file"]),
          notInArray(initiatives.id, tx.select({ id: queueItems.initiative_id }).from(queueItems)),
        ),
      )
      .orderBy(desc(initiatives.priority), desc(initiatives.first_seen_at), desc(initiatives.id))
      .limit(slots)
      .all();
    if (chosen.length === 0) return 0;

    const startPosition = existing.reduce((max, item) => Math.max(max, item.position), 0) + 1;
    tx.insert(queueItems)
      .values(chosen.map(({ id }, index) => ({ week_start: weekStart, initiative_id: id, position: startPosition + index })))
      .run();
    return chosen.length;
  });
}
