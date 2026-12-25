import { eq, sql, type SQL } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { documents, queries, sources } from "./db/schema.ts";
import type { Kind } from "./taxonomy.ts";

/** Some technology feeds list articles years old; those are no longer news. */
export const MAX_TECH_AGE_DAYS = 365;

/** The lane a document came through: that of its source or query, else "initiative". */
const laneOf = sql<Kind>`coalesce(${sources.lane}, ${queries.lane}, 'initiative')`;

export type LaneDoc = { id: number; lane: Kind };

/** Documents in one status with their lane, in the given order. */
export function documentsByLane(db: Db, status: string, order: SQL[]): LaneDoc[] {
  return db
    .select({ id: documents.id, lane: laneOf })
    .from(documents)
    .leftJoin(sources, eq(documents.source_id, sources.id))
    .leftJoin(queries, eq(documents.query_id, queries.id))
    .where(eq(documents.status, status))
    .orderBy(...order)
    .all();
}

/**
 * Up to `limit` items, with at least `techShare` of the places for the technology lane while it has items.
 * Places one lane cannot use go to the other. Input order is kept within each lane.
 */
export function shareByLane<T extends { lane: Kind }>(items: readonly T[], limit: number, techShare: number): T[] {
  const tech = items.filter((item) => item.lane === "technology");
  const other = items.filter((item) => item.lane !== "technology");
  const techPlaces = Math.max(Math.round(limit * techShare), limit - other.length);
  const chosenTech = tech.slice(0, Math.min(techPlaces, limit));
  const chosen = new Set<T>([...chosenTech, ...other.slice(0, limit - chosenTech.length)]);
  return items.filter((item) => chosen.has(item));
}
