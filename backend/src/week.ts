/** The Monday 00:00 week start containing `now`, as YYYY-MM-DD in time zone `tz`. */
export function weekStartFor(now: Date, tz: string): string {
  const local = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(tz).toPlainDate();
  return local.subtract({ days: local.dayOfWeek - 1 }).toString();
}

/** The instant of Monday 00:00 for `weekStart` in time zone `tz`. */
export function weekStartUtc(weekStart: string, tz: string): Date {
  return new Date(Temporal.PlainDate.from(weekStart).toZonedDateTime({ timeZone: tz }).epochMilliseconds);
}
