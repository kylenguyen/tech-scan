# Interfaces

## API

Backend types live in `backend/src/api/scan-views.ts`. `frontend/src/api/types.ts` repeats them by hand. Only the types below
change; every field not shown stays as it is.

```ts
export type ThisWeek = {
  week_start: string; // the Monday of the current week, YYYY-MM-DD
  status: "listed" | "running" | "failed" | "not_scanned" | "nothing_passed";
};

export type LastScan = {
  status: "running" | "success" | "failed";
  started_at: string;
  finished_at: string | null;
  new_publications: number;
}; // feeds_read and feeds_failed are gone

export type WeeklyList = {
  week_start: string | null;
  weeks: string[]; // newest first
  this_week: ThisWeek;
  sources: { total: number; failed: number }; // counted exactly as /api/sources counts them
  entries: ListEntryView[];
  last_scan: LastScan | null;
};

// ListEntryView gains, after `stage` (the stage this publication shows):
technology_stage: string; // the technology's overall stage, such as "Prototype"

// TechnologyPublication gains:
stage: string | null; // the stage this publication shows, before `score`
main_limit: string | null; // after `summary`
```

`GET /api/technologies/:id` returns checked publications first, then the others, each group newest first.

`this_week.status`, first match wins:

| Status | When |
|---|---|
| `listed` | `weeks` includes this week |
| `running` | the last scan has status `running` |
| `not_scanned` | there is no scan, or the last one started before this week's Monday 00:00 |
| `failed` | the last scan failed |
| `nothing_passed` | otherwise |

## Shared components

```ts
// frontend/src/components/ui.tsx
/** A message on a tile with a rule beside it. "error" is announced at once (role="alert"). */
export function Notice(props: { variant?: "info" | "error"; children: ReactNode }): JSX.Element;

// frontend/src/components/common.tsx
export function usePageTitle(title: string): void; // document.title = `${title} · Tech Scan`
export function LoadingState(): JSX.Element;
export function errorText(error: unknown): string;
export function ErrorState(props: { error: unknown; onRetry?: () => void }): JSX.Element;
/** What a page shows while it has no data: loading, a way to another page (404 or 422), or the error with "Try again". */
export function QueryState(props: {
  query: { error: unknown; isFetching: boolean; refetch: () => unknown };
  notFound?: { message: string; to: string; label: string };
}): JSX.Element;

// frontend/src/components/ScoreHelp.tsx
export function ScoreHelp(): JSX.Element;

// frontend/src/components/CopyButton.tsx
/** A "Copy for email" button. `label` is its accessible name. */
export function CopyButton(props: { text: string; label: string }): JSX.Element;
```

## Navigation helpers

```ts
// frontend/src/scroll.ts
export const KEEP_SCROLL: { keepScroll: true };
/** Opens a page at its top. The browser handles Back and Forward. Called once, in AppShell. */
export function useScrollToTop(): void;
/** Moves focus to the element the address names and scrolls it to the top, once `ready` is true. */
export function useScrollToHash(ready: boolean): void;

// frontend/src/filters.ts
/** True when every word of `query` starts a word of `text`. Ignores case. An empty query matches everything. */
export function matchesWords(query: string, text: string): boolean;
/** Filters kept in the page's address. `get` gives "" when a filter is not set; `set` with "" removes it. */
export function useFilters(): { get(name: string): string; set(name: string, value: string): void };
```

An entry on the weekly list has the address `/?week=<YYYY-MM-DD>#entry-<publication id>`, and its element has the id `at-entry-<publication id>`.
The two differ on purpose: with equal names, the browser jumps to the entry on Back instead of restoring the position.

## Entry text

```ts
// frontend/src/entry-text.ts
export function dateText(entry: ListEntryView): string;
export function entryText(entry: ListEntryView): string;
```

`entryText` joins these lines with `\n`, with no trailing newline. A line in brackets is left out when there is nothing to show.

```text
<title>
[In English: <title_english>]
<publisher>, <dateText>
<url>
What is new: <whats_new>
Main limit: <main_limit, or "none found on its page">
[Note: <note>]   one line for each note
```

`dateText` is `no date found` when `published_at` is null, `found 3 Jan 2027` when `date_kind` is `found`, else `3 Jan 2027`.

## CSS

The finished stylesheets are in [references](references/), already tried in a browser. The tasks copy each one over the file
of the same name, so the markup must use these class names.

| File | Classes |
|---|---|
| `styles.css` | `ts-notice`, `ts-notice--error`, `ts-notice-actions`; `ts-filters`, `ts-field--search`; `ts-help` (on a `details`); `ts-copy`; `ts-table--stack` with `ts-cell-lead`, `ts-cell-empty` and `data-label` |
| `WeeklyListPage.css` | `weekly-overview`, `weekly-overview-stage`, `weekly-overview-score`, `weekly-address`, `weekly-stages`, `weekly-foot`, `weekly-notes` |
| `scan-pages.css` | `scan-heading`, `scan-publication--unchecked`, `scan-checked`, `scan-date`, `scan-status--<status>`, `scan-legend`, `scan-reason` |
| `LoginPage.css` | `login-field-error` |

Below 768 px, `ts-table--stack` turns each row into a block. The row's `th` and its `ts-cell-lead` cell share the first line.
Every other cell takes a line of its own, labelled by its `data-label`, and `ts-cell-empty` hides a cell.
