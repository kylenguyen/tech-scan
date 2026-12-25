import { and, eq, isNotNull, isNull, ne, or } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { initiatives, queueItems, type Initiative } from "./db/schema.ts";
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

type Chosen = { initiative_id: number; reason: string };

/** Picks `slots` items: 60% highest priority, 25% least certain, 15% a random look at low scores. */
function choose(pool: readonly Initiative[], slots: number, rng: () => number): Chosen[] {
  let remaining = [...pool].sort(
    (a, b) =>
      (b.priority ?? 0) - (a.priority ?? 0) ||
      b.first_seen_at.getTime() - a.first_seen_at.getTime() ||
      b.id - a.id,
  );
  const chosen: Chosen[] = [];

  function take(candidates: readonly Initiative[], n: number, reason: string): void {
    const taken = candidates.slice(0, Math.max(0, n));
    const ids = new Set(taken.map((row) => row.id));
    remaining = remaining.filter((row) => !ids.has(row.id));
    chosen.push(...taken.map((row) => ({ initiative_id: row.id, reason })));
  }

  const topCount = Math.round(slots * 0.6);
  take(remaining, topCount, "top");

  const uncertainCount = Math.round(slots * 0.25);
  const uncertainTarget = chosen.length + uncertainCount;
  const uncertainOrder = [...remaining].sort(
    (a, b) =>
      (a.suggested_confidence ?? Number.POSITIVE_INFINITY) - (b.suggested_confidence ?? Number.POSITIVE_INFINITY) ||
      (b.priority ?? 0) - (a.priority ?? 0) ||
      b.id - a.id,
  );
  take(uncertainOrder, uncertainCount, "uncertain");
  take(remaining, uncertainTarget - chosen.length, "top");

  const exploreCount = slots - topCount - uncertainCount;
  const exploreTarget = chosen.length + exploreCount;
  const exploreCandidates = remaining
    .filter((row) => (row.priority ?? Number.POSITIVE_INFINITY) < 3)
    .sort((a, b) => a.id - b.id);
  take(sample(exploreCandidates, exploreCount, rng), exploreCount, "explore");
  take(remaining, exploreTarget - chosen.length, "top");
  return chosen;
}

/** Spreads the second list evenly through the first, so stopping early still covers both kinds. */
function interleave<T>(main: readonly T[], extra: readonly T[]): T[] {
  const at = (index: number, length: number) => (index + 1) / (length + 1);
  return [
    ...main.map((item, i) => ({ item, place: at(i, main.length) })),
    ...extra.map((item, i) => ({ item, place: at(i, extra.length) })),
  ]
    .sort((a, b) => a.place - b.place)
    .map(({ item }) => item);
}

/** Fills the weekly review queue for `weekStart` with up to `size` items, `techSize` of them new technologies.
 *  Places one kind cannot fill go to the other. Returns the number of items created. */
export function buildQueue(
  db: Db,
  weekStart: string,
  size: number,
  rng: () => number,
  replacePending = false,
  techSize = 0,
): number {
  return db.transaction((tx) => {
    const existing = tx
      .select({ status: queueItems.status, position: queueItems.position, kind: initiatives.kind })
      .from(queueItems)
      .innerJoin(initiatives, eq(initiatives.id, queueItems.initiative_id))
      .where(eq(queueItems.week_start, weekStart))
      .all();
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
    const technologies = eligible.filter((row) => row.kind === "technology");
    const programmes = eligible.filter((row) => row.kind !== "technology");

    const techDone = done.filter((item) => item.kind === "technology").length;
    const techWanted = Math.min(slots, Math.max(0, techSize - techDone));
    const techSlots = Math.min(technologies.length, Math.max(techWanted, slots - programmes.length));
    const chosen = interleave(choose(programmes, slots - techSlots, rng), choose(technologies, techSlots, rng));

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
