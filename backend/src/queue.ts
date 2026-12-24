import { and, eq, isNotNull, isNull, ne, or } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { initiatives, queueItems } from "./db/schema.ts";
import { sample } from "./util.ts";

/** The Monday 00:00 week start containing `now`, as YYYY-MM-DD in time zone `tz`. */
export function weekStartFor(now: Date, tz: string): string {
  const local = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(tz).toPlainDate();
  return local.subtract({ days: local.dayOfWeek - 1 }).toString();
}

/** The instant of Monday 00:00 for `weekStart` in time zone `tz`. */
export function weekStartUtc(weekStart: string, tz: string): Date {
  return new Date(Temporal.PlainDate.from(weekStart).toZonedDateTime({ timeZone: tz }).epochMilliseconds);
}

/** Fills the weekly review queue for `weekStart`; returns the number of items created. */
export function buildQueue(
  db: Db,
  weekStart: string,
  size: number,
  rng: () => number,
  replacePending = false,
): number {
  return db.transaction((tx) => {
    const existing = tx.select().from(queueItems).where(eq(queueItems.week_start, weekStart)).all();
    if (existing.length > 0 && !replacePending) return 0;

    if (replacePending) {
      tx.delete(queueItems)
        .where(and(eq(queueItems.week_start, weekStart), eq(queueItems.status, "pending")))
        .run();
    }

    const done = existing.filter((item) => item.status === "done");
    const slots = size - done.length;
    if (slots <= 0) return 0;

    const queued = new Set(
      tx
        .select({ id: queueItems.initiative_id })
        .from(queueItems)
        .all()
        .map((row) => row.id),
    );
    const eligible = tx
      .select()
      .from(initiatives)
      .where(
        and(
          isNull(initiatives.label),
          isNotNull(initiatives.priority),
          or(isNull(initiatives.suggested_label), ne(initiatives.suggested_label, "known_in_sg")),
        ),
      )
      .all()
      .filter((row) => !queued.has(row.id));

    const topOrder = [...eligible].sort(
      (a, b) =>
        (b.priority ?? 0) - (a.priority ?? 0) ||
        b.first_seen_at.getTime() - a.first_seen_at.getTime() ||
        b.id - a.id,
    );
    let remaining = [...topOrder];

    const chosen: Array<{ initiative_id: number; reason: string }> = [];

    function take(candidates: typeof remaining, n: number, reason: string): void {
      if (n <= 0) return;
      let count = 0;
      for (const candidate of candidates) {
        if (count >= n) break;
        const index = remaining.findIndex((row) => row.id === candidate.id);
        remaining.splice(index, 1);
        count++;
        chosen.push({ initiative_id: candidate.id, reason });
      }
    }

    function fill(target: number): void {
      while (chosen.length < target && remaining.length > 0) {
        const next = remaining.shift()!;
        chosen.push({ initiative_id: next.id, reason: "top" });
      }
    }

    const topCount = Math.round(slots * 0.6);
    take([...remaining], topCount, "top");

    const uncertainCount = Math.round(slots * 0.25);
    const uncertainTarget = chosen.length + uncertainCount;
    const uncertainOrder = [...remaining].sort(
      (a, b) =>
        (a.suggested_confidence ?? Number.POSITIVE_INFINITY) -
          (b.suggested_confidence ?? Number.POSITIVE_INFINITY) ||
        (b.priority ?? 0) - (a.priority ?? 0) ||
        b.id - a.id,
    );
    take(uncertainOrder, uncertainCount, "uncertain");
    fill(uncertainTarget);

    const exploreCount = slots - topCount - uncertainCount;
    const exploreTarget = chosen.length + exploreCount;
    const exploreCandidates = remaining
      .filter((row) => (row.priority ?? Number.POSITIVE_INFINITY) < 3)
      .sort((a, b) => a.id - b.id);
    take(sample(exploreCandidates, exploreCount, rng), exploreCount, "explore");
    fill(exploreTarget);

    if (chosen.length === 0) return 0;

    const startPosition = done.reduce((max, item) => Math.max(max, item.position), 0) + 1;
    tx.insert(queueItems)
      .values(
        chosen.map((item, index) => ({
          week_start: weekStart,
          initiative_id: item.initiative_id,
          position: startPosition + index,
          reason: item.reason,
        })),
      )
      .run();
    return chosen.length;
  });
}
