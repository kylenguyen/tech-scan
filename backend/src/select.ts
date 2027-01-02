import { and, eq, gte, isNotNull, isNull, or } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { listEntries, publications, technologies } from "./db/schema.ts";
import { sourcePoints } from "./sort.ts";
import { technologyKey } from "./util.ts";
import { scanStart } from "./week.ts";

export const LIST_SIZE = 10;
export const MAX_PER_FIELD = 2;
export const MIN_SCORE = 50;

export type Candidate = {
  id: number;
  field: string;
  technology: string;
  score: number;
  source_points: number;
  published_at: Date;
  check_passed: boolean | null;
};

/** The list, highest first. */
export function chooseList(candidates: readonly Candidate[]): Candidate[] {
  const sorted = [...candidates].sort(
    (a, b) =>
      b.score - a.score ||
      b.source_points - a.source_points ||
      b.published_at.getTime() - a.published_at.getTime() ||
      a.id - b.id,
  );

  const taken = new Set<number>();
  const technologies = new Set<string>();
  const fieldCounts = new Map<string, number>();

  function take(candidate: Candidate): void {
    taken.add(candidate.id);
    technologies.add(candidate.technology);
    fieldCounts.set(candidate.field, (fieldCounts.get(candidate.field) ?? 0) + 1);
  }

  for (const candidate of sorted) {
    if (taken.size >= LIST_SIZE) break;
    if (fieldCounts.has(candidate.field)) continue;
    if (technologies.has(candidate.technology)) continue;
    take(candidate);
  }

  for (const candidate of sorted) {
    if (taken.size >= LIST_SIZE) break;
    if (taken.has(candidate.id)) continue;
    if ((fieldCounts.get(candidate.field) ?? 0) >= MAX_PER_FIELD) continue;
    if (technologies.has(candidate.technology)) continue;
    take(candidate);
  }

  return sorted.filter((candidate) => taken.has(candidate.id));
}

export function loadCandidates(db: Db, now: Date, windowDays?: number): Candidate[] {
  const rows = db
    .select({
      id: publications.id,
      field: publications.field,
      score: publications.score,
      published_at: publications.published_at,
      via_id: publications.via_id,
      discovered_at: publications.discovered_at,
      publisher_type: publications.publisher_type,
      check_passed: publications.check_passed,
      technology_id: publications.technology_id,
      new_technology: publications.new_technology,
      technology_name: technologies.name,
      technology_enabled: technologies.enabled,
    })
    .from(publications)
    .leftJoin(technologies, eq(publications.technology_id, technologies.id))
    .leftJoin(listEntries, eq(listEntries.publication_id, publications.id))
    .where(
      and(
        eq(publications.status, "sorted"),
        gte(publications.score, MIN_SCORE),
        isNotNull(publications.field),
        isNotNull(publications.published_at),
        or(isNull(publications.check_passed), eq(publications.check_passed, true)),
        isNull(listEntries.id),
      ),
    )
    .all();

  const cutoff = scanStart(now, windowDays).getTime();
  const candidates: Candidate[] = [];

  for (const row of rows) {
    if (row.field === null || row.score === null || row.published_at === null) continue;

    let technology: string;
    if (row.technology_id !== null) {
      if (row.technology_enabled !== true || row.technology_name === null) continue;
      technology = technologyKey(row.technology_name);
    } else {
      if (row.new_technology === null || row.new_technology.trim() === "") continue;
      technology = technologyKey(row.new_technology);
    }

    const dated = row.via_id !== null ? row.discovered_at : row.published_at;
    if (dated.getTime() < cutoff) continue;

    candidates.push({
      id: row.id,
      field: row.field,
      technology,
      score: row.score,
      source_points: sourcePoints(row.publisher_type),
      published_at: row.published_at,
      check_passed: row.check_passed,
    });
  }

  return candidates;
}
