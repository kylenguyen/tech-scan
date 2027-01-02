import type { ListEntryView } from "./api/types";
import { formatDate } from "./components/common";

/** What a copy needs, which both the weekly list and a technology's page have. */
export type CopiedEntry = Pick<
  ListEntryView,
  | "title"
  | "title_english"
  | "publisher"
  | "published_at"
  | "date_kind"
  | "url"
  | "whats_new"
  | "main_limit"
  | "notes"
>;

export function dateText(entry: Pick<ListEntryView, "published_at" | "date_kind">): string {
  if (entry.published_at === null) return "no date found";
  if (entry.date_kind === "found") return `found ${formatDate(entry.published_at)}`;
  return formatDate(entry.published_at);
}

export function entryText(entry: CopiedEntry): string {
  const lines: string[] = [entry.title];
  if (entry.title_english) lines.push(`In English: ${entry.title_english}`);
  lines.push(`${entry.publisher}, ${dateText(entry)}`);
  lines.push(entry.url);
  lines.push(`What is new: ${entry.whats_new}`);
  lines.push(`Main limit: ${entry.main_limit ?? "none found on its page"}`);
  for (const note of entry.notes) lines.push(`Note: ${note}`);
  return lines.join("\n");
}
