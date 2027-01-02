export type MonthGroup<T> = { key: string; name: string; items: T[] };

const TIME_ZONE = "Asia/Singapore";

const keyFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
});

const nameFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  year: "numeric",
  month: "long",
});

function keyOf(date: Date): string {
  const parts = keyFormat.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  return `${year}-${month}`;
}

function previousKey(key: string): string {
  const [year, month] = key.split("-").map(Number);
  const previous = new Date(Date.UTC(year, month - 2, 15));
  return `${previous.getUTCFullYear()}-${String(previous.getUTCMonth() + 1).padStart(2, "0")}`;
}

function nameOf(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return nameFormat.format(new Date(Date.UTC(year, month - 1, 15)));
}

/** Groups by month, newest first. This month and last are always there, and items without a date come at the end. */
export function byMonth<T extends { published_at: string | null }>(
  items: T[],
  now: Date,
): MonthGroup<T>[] {
  const current = keyOf(now);
  const keys = new Set([current, previousKey(current)]);
  const byKey = new Map<string, T[]>();
  const undated: T[] = [];

  for (const item of items) {
    if (item.published_at === null) {
      undated.push(item);
      continue;
    }
    const key = keyOf(new Date(item.published_at));
    keys.add(key);
    const group = byKey.get(key);
    if (group === undefined) byKey.set(key, [item]);
    else group.push(item);
  }

  const groups = [...keys]
    .sort((a, b) => b.localeCompare(a))
    .map((key) => ({ key, name: nameOf(key), items: byKey.get(key) ?? [] }));
  if (undated.length > 0) groups.push({ key: "none", name: "No date", items: undated });
  return groups;
}
