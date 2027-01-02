# Interfaces

## API

Backend types live in `backend/src/api/scan-views.ts`. `frontend/src/api/types.ts` repeats them by hand. Only the types below
change; every field not shown stays as it is.

```ts
// backend/src/sort.ts
export type Points = { advance: number; movement: number; reach: number; source: number };
/** The points behind a score. They add up to it. */
export function pointsOf(
  parts: { advance: number; movement: number; reach: number },
  publisherType: string,
): Points; // advance * 8, movement * 6, reach * 4, sourcePoints(publisherType)

// ListEntryView: `points` takes the place of `advance`, `movement` and `reach`, and `cautions` comes before `notes`
points: Points; // the frontend writes the type out: { advance: number; movement: number; reach: number; source: number }
cautions: string[];

// WeeklyList
sources: { total: number; failed: number; countries_out: string[] }; // country codes, in code order

// TechnologyPublication gains
date_kind: "published" | "found" | "unknown"; // after `published_at`
notes: string[]; // after `main_limit`; the same texts as ListEntryView.notes
```

`cautions` are the reasons in `notes`, short enough for a row that already shows the type of source. The order is the same:

| When | Caution |
|---|---|
| `publisher_type` is `company_research` | `Self-reported` |
| `publisher_type` is `state_media` | `Needs a second source` |
| `read_from` is `summary` | `Abstract only` |

`countries_out` has each country where no source has the status `working` and at least one has a status other than `not_read`.
A country whose sources all wait for their first scan is left out.

## Filters and empty results

```ts
// frontend/src/filters.ts: useFilters() also returns
clear(names: string[]): void; // removes all of them in one change of address

// frontend/src/components/NoMatch.tsx
/** An empty result. When only the other choices hide what the search finds, it says so and offers to drop them. */
export function NoMatch(props: {
  noun: { one: string; many: string }; // "source", "sources"
  query: string;
  hidden: number; // how many match the search without the other choices
  choices: string; // what those choices are about: "status", "country", "status or country" or "field"
  onShow: () => void;
}): JSX.Element;
```

## Copied text

```ts
// frontend/src/entry-text.ts
/** What a copy needs, which both the weekly list and a technology's page have. */
export type CopiedEntry = Pick<
  ListEntryView,
  "title" | "title_english" | "publisher" | "published_at" | "date_kind" | "url" | "whats_new" | "main_limit" | "notes"
>;
export function dateText(entry: Pick<ListEntryView, "published_at" | "date_kind">): string;
export function entryText(entry: CopiedEntry): string;
```

The text itself does not change.

## Months

```ts
// frontend/src/months.ts
export type MonthGroup<T> = { key: string; name: string; items: T[] }; // key "2027-01", name "January 2027"
/** Groups by month, newest first. This month and last are always there, and items without a date come at the end. */
export function byMonth<T extends { published_at: string | null }>(items: T[], now: Date): MonthGroup<T>[];
```

Months are those of the time zone `Asia/Singapore`. Any other month without items has no group. Items without a date form a last group with the key `none` and the name `No date`,
which exists only when there are any.

## The way back

Every link to a technology's page carries the state `{ from: string }`, the address it was on: `/technologies?field=Quantum`, or
`/?week=2027-01-04#entry-42` for an entry on the weekly list. Without a state, the page takes `/technologies`.

## CSS

The markup must use these class names, which the stylesheets define.

| File | Classes |
|---|---|
| `WeeklyListPage.css` | `weekly-out`, `weekly-keys`, `weekly-points`, and `weekly-care` for a caution |
| `scan-pages.css` | `scan-countries`, `scan-share`, `scan-share--none`, `scan-month`, `scan-notes` |
