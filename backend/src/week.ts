/** How far back a scan looks, for reading the sources and for choosing the list. */
export const SCAN_DAYS = 7;

/** The start of the UTC day `days` before `now`. Whole days, because many sources give a date without a time. */
export function scanStart(now: Date, days: number = SCAN_DAYS): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days));
}

/** The Monday 00:00 week start containing `now`, as YYYY-MM-DD in time zone `tz`. */
export function weekStartFor(now: Date, tz: string): string {
  const local = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(tz).toPlainDate();
  return local.subtract({ days: local.dayOfWeek - 1 }).toString();
}

/** The instant of Monday 00:00 for `weekStart` in time zone `tz`. */
export function weekStartUtc(weekStart: string, tz: string): Date {
  return new Date(Temporal.PlainDate.from(weekStart).toZonedDateTime({ timeZone: tz }).epochMilliseconds);
}
