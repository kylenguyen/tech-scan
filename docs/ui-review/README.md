# Dashboard UI review

Review of the dashboard's layout, look and interactions, 24 Dec 2026, at commit `d8f3557`. It covers every
page: Login, Overview, Review, Library and Initiative.

## How it was tested

- A scratch database filled with fake data by [`tools/seed-fake.ts`](tools/seed-fake.ts): 40 initiatives (20
  in this week's review queue), a reviewer `kyle` and a viewer `vera`. The text is made up; ignore summary
  wording in the screenshots.
- The built dashboard served from that database on port 8765, with the scheduler off.
- Google Chrome on sovrin, run headless and driven over the DevTools protocol by [`tools/cdp.mjs`](tools/cdp.mjs)
  with the steps in [`tools/steps1.mjs`](tools/steps1.mjs) (screenshots of each page) and
  [`tools/steps2.mjs`](tools/steps2.mjs) (Review interactions, element sizes, tablet and phone widths).
- Widths: desktop 1440 × 900, tablet 1024 × 768, phone 390 × 844.

To run the walk-through again:

```sh
W=$(mktemp -d)
cd backend
node ../docs/ui-review/tools/seed-fake.ts $W/fake.db
(cd ../frontend && npm run build)
TECHSCAN_DATA_DIR=$W/data TECHSCAN_DATABASE_PATH=$W/fake.db node src/cli.ts serve --port 8765 --no-scheduler &
mkdir -p $W/shots
node ../docs/ui-review/tools/cdp.mjs $W $PWD/../docs/ui-review/tools/steps1.mjs
node ../docs/ui-review/tools/cdp.mjs $W $PWD/../docs/ui-review/tools/steps2.mjs
# screenshots land in $W/shots
```

T3's built-in preview browser does not start on sovrin until `t3 browser setup` has been run once with sudo,
which is why headless Chrome was used.

## Findings

### 1. Two text sizes cause most of the "weird sizes"

Native buttons, inputs and selects use the browser default of 13.3 px; body text and SGDS buttons use 16 px.
This affects the review queue items, the "Why not …?" reason buttons, every filter dropdown, the search box and
the Login button.

- On the Library page the search box is 62 px tall and the dropdowns beside it are 44 px.
- The header shows the user name and role run together ("kylereviewer"), and "Sign out" is larger than the
  navigation links.
- Pillar badges are smaller than the technology chips next to them.
- Three button styles are in use: SGDS buttons, the custom `.ts-button-primary` (Login) and plain buttons
  (reason buttons).
- Pillars are shown four ways: `A · Families` badges, bare letters `A B` in the queue, `A · Families and
  society` in the Overview filter, and taxonomy names in the Library filter.
- No dark theme, although `docs/design.md` §6.5 asks for one.

![Review page, desktop](screenshots/03-review.png)

### 2. Review page interactions

| Action | Result |
|---|---|
| Open an item in a 900 px tall window | Label buttons start 1074 px down: scroll needed on every item |
| Click a label other than the suggestion | "Why not …?" panel opens **above** the buttons and pushes them 206 px further down |
| Click a second label while the panel is open | Pending label switches silently; the panel never says which label was picked |
| Press Esc in the reason panel | **Saves** the label without a reason (queue 0/20 → 1/20); Esc usually means cancel |
| Press Enter | Accepts the suggestion; works, but nothing on screen says so |
| Type a note, then press j/k | **Note is erased** |
| Press u twice | Undo works (back to 0/20) |
| Look for shortcut hints | None on the page |

Also:

- The suggestion ("Suggested: File (94%) — reason") is grey text at the bottom of the item, far from the
  buttons; its only other sign is the one filled button.
- Undo sits in the same row as the labels.
- No feedback after a save: no busy state, no "Saved as … · Undo" message; a double click is silently ignored.
- Reason buttons are smaller and styled differently from the label buttons.
- Evidence repeats the same source URL under every quote and shows field keys (`initiative_name`,
  `outcomes_claimed`); the Initiative page already maps these to names.
- Scores are one run-on line ("Priority 4.6 · Relevance 5 · …").
- Risk is red whatever its level.
- The queue panel is 1475 px tall and scrolls away with the page; it shows no suggested label or priority, and
  "done" is a small dot.
- No link from a review item to its Initiative page.

![Reason panel open](screenshots/06-reason-panel.png)

Full page: [screenshots/03-review-full.png](screenshots/03-review-full.png).

### 3. Phone and tablet

- **Review is unusable on a phone**: the two-column grid has no breakpoint, so the item column shrinks to about
  40 px, one word per line.
- Library on a phone: the seven filters fill the whole first screen before any result.
- No bottom navigation on phones (`docs/design.md` §6.5).

![Review on a phone](screenshots/09-review-phone.png)

Library on a phone: [screenshots/10-library-phone.png](screenshots/10-library-phone.png).

### 4. Overview

- The five KPI cards stay in one row at 1440 and 1024 px; at 1024 px the "Last scan" date wraps to two lines.
  "Last scan" is the only card that is not a link, and it shows a date at the size of the numbers.
- "New this week" and "Updates" both link to the same Library view.
- Top picks: each is one underlined run-on link with badges wrapped inside it.
- The 12-week trend chart is about 90 px wide with no axis and only "A/B/C" as a legend; at 1024 px it drops to
  a row of its own with empty space beside it.
- No direct call to action such as "Start review · 20 items · ~30 min".

![Overview, desktop](screenshots/02-overview-full.png)

Tablet: [screenshots/08-overview-tablet.png](screenshots/08-overview-tablet.png).

### 5. Library

- The filters share equal-width columns: the search box is as narrow as each dropdown, and "Sort by" sits alone
  on a second row.
- Pillar badges touch each other and wrap inconsistently (stacked in some rows, side by side in others).
- Most "First seen" dates wrap to two lines.
- Rows have no hover state and only the name is clickable; priority is not right-aligned; headers do not sort.
- Active filters are not shown; "Clear filters" appears only when nothing matches.
- Pagination is Previous/Next only.

![Library, desktop](screenshots/04-library-full.png)

### 6. Initiative page

- Scores and Checklist tables have centred headers and row names and no cell padding, so they look cramped.
- One long single column; no breadcrumb or link back to the Library.
- A reviewer cannot label from this page.
- Checklist answers are plain text, not status badges.

![Initiative, desktop](screenshots/05-initiative-full.png)

### 7. Login

- The username and password boxes stretch the full 1280 px container.
- The Sign in button uses the 13 px browser default and a custom style.

![Login](screenshots/01-login.png)

## Recommendations, in order

1. **Text sizes and form fields.** One font and size for all controls (or SGDS form components), one field
   height, spacing in the header. One button component. Shared `PageHeader`, `KpiCard`, `PillarBadge` (one
   compact style with a tooltip), `LabelBadge`, `ScoreBar` and `Kbd` components. Skeleton loading states;
   hover and focus states on everything clickable.
2. **Review action bar.** Fixed to the bottom of the item panel:
   - the AI suggestion card ("Shortlist · 82% · reason") with **Accept (Enter)** as the main button;
   - the other labels as one button group with key hints;
   - a note button that opens a small box, and the note kept when moving between items.

   Choosing another label swaps the bar into the reason step ("Why not Shortlist? You picked File"), with
   **Save without reason (Enter)** and **Back (Esc)**; nothing on the page moves. After a save, a short
   "Saved as File · Undo (u)" message. Shortcut legend under the bar and a `?` overlay. Queue panel sticky with
   its own scroll, Pending/Done tabs, and suggested label and priority on each row. Scores as five small bars,
   risk as a coloured badge, readable quote field names, one source link per document, a link to the
   Initiative page.
3. **Phone layout for Review.** Stack the queue above the item; bottom navigation on phones.
4. **Overview.** Header with week, pillar filter, last-scan status line and a "Start review" button; four KPI
   cards with distinct links; top picks as a compact table; a full-width stacked trend chart with an axis and
   pillar names.
5. **Library.** Full-width search row, compact filter row, active filters as removable chips with "Clear all",
   result count and sort on the right; clickable rows, sortable headers, right-aligned priority, dates on one
   line, page numbers.
6. **Initiative page.** Breadcrumb; two columns (summary and evidence; side column with label status and label
   buttons, scores, key facts, timeline); checklist answers as coloured badges; padded tables.
7. **Login.** A centred card about 400 px wide with an SGDS button.

Each step is one commit with the existing tests updated; re-run the walk-through above after each.
