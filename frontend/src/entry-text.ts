import type { ListEntryView } from "./api/types";
import { formatDate } from "./components/common";

export function dateText(entry: ListEntryView): string {
  if (entry.published_at === null) return "no date found";
  if (entry.date_kind === "found") return `found ${formatDate(entry.published_at)}`;
  return formatDate(entry.published_at);
}

export function entryText(entry: ListEntryView): string {
  const lines: string[] = [entry.title];
  if (entry.title_english) lines.push(`In English: ${entry.title_english}`);
  lines.push(`${entry.publisher}, ${dateText(entry)}`);
  lines.push(entry.url);
  lines.push(`What is new: ${entry.whats_new}`);
  lines.push(`Main limit: ${entry.main_limit ?? "none found on its page"}`);
  for (const note of entry.notes) lines.push(`Note: ${note}`);
  return lines.join("\n");
}
