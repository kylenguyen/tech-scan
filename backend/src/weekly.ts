import { eq } from "drizzle-orm";
import { checkPublication } from "./check.ts";
import type { Db } from "./db/index.ts";
import { listEntries } from "./db/schema.ts";
import type { Fetcher } from "./fetch/http.ts";
import type { LLMClient } from "./llm.ts";
import { chooseList, loadCandidates, type Candidate } from "./select.ts";
import { weekStartFor } from "./week.ts";

const MAX_CHECKS = 40;

export type ListStats = {
  list_week: string;
  list_made: boolean;
  listed: number;
  checked: number;
  check_failed: number;
  check_errors: number;
};

export async function makeWeeklyList(
  db: Db,
  fetcher: Fetcher,
  llm: LLMClient,
  now: Date,
  timezone: string,
): Promise<ListStats> {
  const listWeek = weekStartFor(now, timezone);
  const existing = db
    .select({ id: listEntries.id })
    .from(listEntries)
    .where(eq(listEntries.week_start, listWeek))
    .limit(1)
    .get();
  if (existing !== undefined) {
    return {
      list_week: listWeek,
      list_made: false,
      listed: 0,
      checked: 0,
      check_failed: 0,
      check_errors: 0,
    };
  }

  const anyEntry = db.select({ id: listEntries.id }).from(listEntries).limit(1).get();
  const windowDays = anyEntry === undefined ? 90 : 30;
  const errored = new Set<number>();
  let checked = 0;
  let checkFailed = 0;
  let checkErrors = 0;

  function candidates(): Candidate[] {
    return loadCandidates(db, now, windowDays).filter((candidate) => !errored.has(candidate.id));
  }

  for (;;) {
    const picks = chooseList(candidates());
    const next = picks.find((pick) => pick.check_passed === null);
    if (next === undefined || checked >= MAX_CHECKS) break;

    const outcome = await checkPublication(db, fetcher, llm, next.id, now);
    checked += 1;
    if (outcome === "failed") checkFailed += 1;
    if (outcome === "error") {
      checkErrors += 1;
      errored.add(next.id);
    }
  }

  if (checked > 0 && checkErrors === checked) throw new Error("Every check failed");

  const list = chooseList(candidates().filter((candidate) => candidate.check_passed === true));
  if (list.length === 0) {
    return {
      list_week: listWeek,
      list_made: false,
      listed: 0,
      checked,
      check_failed: checkFailed,
      check_errors: checkErrors,
    };
  }

  db.transaction((tx) => {
    list.forEach((candidate, index) => {
      tx.insert(listEntries)
        .values({
          week_start: listWeek,
          position: index + 1,
          publication_id: candidate.id,
        })
        .run();
    });
  });

  return {
    list_week: listWeek,
    list_made: true,
    listed: list.length,
    checked,
    check_failed: checkFailed,
    check_errors: checkErrors,
  };
}
