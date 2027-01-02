# Design improvements, second round: plan

- Plan: `design-improvements-2`
- Source: `docs/design-improvements/prd.md`
- Base branch: `main`
- Feature branch: `feature/design-improvements-2`
- Worker model: `opencode-go/deepseek-v4.1-flash`
- Max parallel: `3`

## Goal

Each row of the weekly list says what kind of source stands behind it and why to be careful, the points add up to the score, and
all ten titles fit on a laptop. A technology's page offers the same copy as the list, counts its unchecked publications by month,
and leads back to where the reader came from. A search never says that something is missing when another choice only hides it, and
Sources shows how many sources work in every country at once.

## Value

- Users: the reviewer compares ten entries without opening any (10 today), copies a development at step 3 of the technology task (step 5 today), and no longer reads "No source matches" about a working source
- Operations: a country that drops out of the scan is named on the weekly list, where today someone has to check 13 countries one by one
- Maintainers: one function decides the points behind a score, and one text is copied from both pages

Added complexity:

| Item | Who benefits | What changes for them | Without it |
|---|---|---|---|
| API fields `points`, `cautions` and `sources.countries_out`, and `date_kind` and `notes` on a technology's publications | The reviewer | Scores add up, rows give a reason, a lost country is named, and both pages copy the same text | A9.1, A9.2, A10.1 and A13.2 can't be met, or the frontend repeats the scan's weights and rules |
| `NoMatch` component | The reviewer | An empty result says what hides the match and shows it in one click | Technologies and Sources each repeat the same wording and logic |
| `months.ts` | The reviewer | Reads how many publications came this month and last | 46 publications stay one list, 8 screens long |
| Arrow keys on the weekly list | A reviewer who uses the keyboard | The next entry opens with one key | 10 Tab presses from entry 2 to its copy button |

## Scope

In scope:
- Areas A8, A9, A10 and A13 of the PRD

Out of scope:
- Areas A11 and A12, and ideas I1 and I3. Sources still scrolls 17 px sideways at 768 px, which is A11.2
- Any change to how publications are found, scored, checked or chosen, and any database migration
- New colours, dark mode, and marking, sharing or tracking entries

## Requirements

| Requirement | Tasks | Proven by |
|---|---|---|
| A8.1 Says what hides a match, and shows it | T2 | J3, "shows a source that the status hides" |
| A8.2 Clear every choice at once | T2 | J3, "clears every choice at once" |
| A8.3 Says that there is nothing yet | T2 | J3, "says when there are no sources yet" |
| A9.1 Type of source and reason in each row | T1, T4 | J1, "gives the type of source and the reason for care in a row" |
| A9.2 Points that add up to the score | T1, T4 | J1, "shows points that add up to the score" |
| A9.3 Ten titles on a laptop, no two scroll bars side by side | T4 | J1 |
| A9.4 One key to the next entry, one to its text | T5 | J1, "moves through the list with the arrow keys" |
| A10.1 The same copy on a technology's page | T1, T6 | J2, "copies a checked publication as the weekly list does" |
| A10.2 Unchecked publications by month | T6 | J2, "groups unchecked publications by month" |
| A10.3 Back to where the reader came from | T6 | J2, "leads back to the entry on the weekly list" |
| A13.1 Working sources in every country, weakest first | T3 | J3, "counts the working sources in each country" |
| A13.2 The weekly list names a country with none | T1, T4 | J3, "names a country with no working source" |
| A13.3 From a country to its sources in one action | T3 | J3, "opens a country whatever was chosen before" |

## Constraints and assumptions

- "Working" means the status Working. A country of quiet sources counts as having none, and one that only waits for its first scan is not reported.
- Only the newest list names a country without a working source, because the sources' state is today's.
- From 1280 px wide and below 860 px high, each row has one line of facts. The field comes last and is left out when it doesn't fit. A reason for care always fits.
- Below 760 px high, such as a small laptop with the browser's own bars, a title takes one line and may end in "…". The open entry has it in full.
- From 1024 to 1279 px wide, the list scrolls inside its own column, because ten full rows don't fit there.
- The bars of five steps leave the rows of the list on a wide screen, where the stage's name stays. Entries keep them.
- Points replace the grades from 0 to 5, so "32 of 40" stands where "4" did, and the help text explains points.
- On a technology's page, this month is open and older months are closed. This month and last are always named, even with none.
- Only checked publications can be copied on a technology's page.
- The API changes without a version, because this dashboard is its only user and both parts are deployed together.

## Shared context

- Stack: Node 26, TypeScript 7.1. Backend: Fastify 5, better-sqlite3, drizzle-orm 0.45, Vitest 5. Frontend: React 19.3, Vite 8, react-router-dom 7.18, TanStack Query 5.108, `@govtechsg/sgds-web-component` 3.34, Vitest 5 with jsdom, Testing Library
- Install: `(cd backend && npm ci) && (cd frontend && npm ci)`
- Build: `(cd frontend && npm run build)`
- Typecheck: `(cd backend && npm run typecheck) && (cd frontend && npm run typecheck)`
- Lint: `(cd backend && npm run lint) && (cd frontend && npm run lint)`
- Test, whole suite: `(cd backend && npm test) && (cd frontend && npm test)`
- Test, one file: `(cd frontend && npx vitest run src/test/<name>.test.tsx)` or `(cd backend && npx vitest run test/<name>.test.ts)`
- Conventions:
  - Run every command from the repo root.
  - Frontend components are functions with typed props that return `JSX.Element`; see `PageHeader` in `frontend/src/components/ui.tsx:37-58`. Two-space indent, double quotes, semicolons, named exports except pages, which are default exports.
  - Frontend tests mock the API with `mockApi` and render with `renderWithProviders` from `frontend/src/test/utils.tsx:31-88`. Made-up data comes from `frontend/src/test/scan-fixtures.ts`, whose functions take the fields to override.
  - Text on screen is plain English. Copy every string in a task exactly. Quotation marks in a message are “ and ”.
- Gotchas:
  - Tests do not load CSS, so they can't check how something looks.
  - Copy stylesheets from `docs/design-improvements-2/references/` with `cp`. Don't edit them or write other CSS than a task gives.
  - The frontend's TypeScript library is ES2022: there is no `toSorted`. Use `[...list].sort(...)`.
  - `role="status"` and `role="alert"` are deliberate: screen readers announce them.
  - Add no dependency. All tests pass on the base branch.
- Supporting docs:
  - [interfaces.md](interfaces.md): types, component signatures and class names. Read the section your task lists.
  - [e2e.md](e2e.md): how to run the app with made-up data. Only for the user journeys.

## Task overview

| Task | Title | Depends on | Wave | Executor |
|---|---|---|---|---|
| T1 | Send points, cautions and lost countries | - | 1 | worker |
| T2 | Say what hides a search result | - | 1 | worker |
| T3 | Count the working sources in each country | T2 | 2 | worker |
| T4 | Let each row explain itself, ten to a screen | T1 | 2 | worker |
| T5 | Move through the list with the arrow keys | T4 | 3 | worker |
| T6 | Copy, count by month and go back from a technology | T2, T4 | 3 | worker |

## Tasks

### T1: Send points, cautions and lost countries
- depends_on: []
- executor: worker
- spec: outcome
- files: `backend/src/sort.ts`, `backend/src/api/scan-views.ts`, `backend/test/sort.test.ts`, `backend/test/api-scan.test.ts`
- read_first: `docs/design-improvements-2/interfaces.md#api`
- context:
  - Outcome: `GET /api/list` and `GET /api/technologies/:id` return the shapes in `interfaces.md`, section API, which also fixes the texts and rules of `cautions` and `countries_out`.
  - `scoreOf` in `backend/src/sort.ts:20-22` keeps its signature and results. Write it as the sum of `pointsOf`, next to it.
  - An entry is built in `backend/src/api/scan-views.ts:173-203`. Its points are `pointsOf({ advance: pub.advance ?? 0, movement: pub.movement ?? 0, reach: pub.reach ?? 0 }, pub.publisher_type)`. `score` stays `pub.score ?? 0`.
  - Write `entryCautions(pub: Publication): string[]` beside `entryNotes` (`backend/src/api/scan-views.ts:132-138`), and `countriesOut(sources: SourceView[]): string[]`. `getWeeklyList` already has the sources at `:240`.
  - In `getTechnology` (`backend/src/api/scan-views.ts:337-354`), `date_kind` is `pub.date_kind as TechnologyPublication["date_kind"]` and `notes` is `entryNotes(pub)`.
- steps:
  1. Add `Points` and `pointsOf` to `backend/src/sort.ts`, and use `pointsOf` in `scoreOf`.
  2. Change the types, entries, sources and technology publications in `backend/src/api/scan-views.ts`.
  3. In `backend/test/api-scan.test.ts`, update the expectations of these tests, and nothing else in them: "returns an empty list before the first scan" and "counts failed sources as the sources page does" (`countries_out: []` in `sources`), "shows names, notes and the story an entry came through" (`points: { advance: 32, movement: 18, reach: 8, source: 5 }` in place of the three grades, and `cautions: ["Needs a second source", "Abstract only"]`), "returns one technology with its publications" (`date_kind: "published"` and `notes: []` on each of the three).
  4. Add the new tests below.
- test_cases:
  - "splits a score into points" in `backend/test/sort.test.ts`: `pointsOf({ advance: 4, movement: 3, reach: 4 }, "university")` is `{ advance: 32, movement: 18, reach: 16, source: 10 }`, which adds up to `scoreOf` of the same input, 76. With `"state_media"`, `source` is 5.
  - "names the countries with no working source" in `backend/test/api-scan.test.ts`: `/api/list` gives `sources.countries_out` `["KR", "SE"]` when SE has one failed source, KR one failed and one quiet source, JP one failed and one working source, and CH one source that was never read.
- verify:
  1. `(cd backend && npx vitest run test/api-scan.test.ts test/sort.test.ts)` → expect: exit 0, `21 passed`
  2. `(cd backend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: the prompts, the database schema, `backend/src/original.ts`, anything in `frontend`

### T2: Say what hides a search result
- depends_on: []
- executor: worker
- spec: outcome
- files: `frontend/src/components/NoMatch.tsx` (new), `frontend/src/filters.ts`, `frontend/src/pages/SourcesPage.tsx`, `frontend/src/pages/TechnologiesPage.tsx`, `frontend/src/styles.css`, `frontend/src/test/sources.test.tsx`, `frontend/src/test/scan-pages.test.tsx`
- read_first: `docs/design-improvements-2/interfaces.md#filters-and-empty-results`
- context:
  - Outcome: on Sources and Technologies, a search that another choice empties says so and shows the matches in one click, "Clear all" drops every choice, and an installation without data says so.
  - `useFilters` in `frontend/src/filters.ts:20-33` gains `clear`. It deletes every given name from one copy of the parameters, then calls `setSearchParams(next, { replace: true, state: KEEP_SCROLL })` once. Two calls of `set` in a row would lose the first.
  - `NoMatch` with `hidden` 0 renders `<p className="ts-muted">{`No ${noun.one} matches.`}</p>`, as both pages do today (`frontend/src/pages/SourcesPage.tsx:172`, `frontend/src/pages/TechnologiesPage.tsx:98`).
  - `NoMatch` with `hidden` above 0 renders, inside the existing `Notice` from `frontend/src/components/ui.tsx:25`, one `<p>` with the message and one `<p className="ts-notice-actions">` with a `Button` that calls `onShow`:
    - 1 hidden: `No source matches “Northfield University” with these choices. 1 source matches with another status.` and the button `Show it`
    - 3 hidden: `No technology matches “quantum” with these choices. 3 technologies match with another field.` and the button `Show all 3`
  - `hidden` is 0 when `q` is empty. Otherwise it is the number of sources or technologies that `matchesWords` finds with `q` alone, on the same text the page searches. The pages render `NoMatch` only when no row is left.
  - On Sources, `choices` names what is chosen: `status`, `country`, or `status or country`. `onShow` clears `status` and `country`. On Technologies it is `field`, and `onShow` clears `field`. The search stays.
  - "Clear all" is a `Button`, the last child of the `ts-filters` block, rendered only while at least one choice is set (the search counts). It clears `q`, `status` and `country` on Sources, and `q` and `field` on Technologies.
  - Both buttons disappear when pressed, so their handlers then focus the page's search input, held in a `useRef<HTMLInputElement>(null)`.
  - With no data at all (an empty array from the API), a page shows only its `PageHeader`, subtitle included, and `<p className="ts-muted">There are no sources yet.</p>` or `<p className="ts-muted">There are no technologies yet.</p>`: no legend, filters or table.
- steps:
  1. Add `clear` to `frontend/src/filters.ts` and create `frontend/src/components/NoMatch.tsx`.
  2. Use them in `frontend/src/pages/SourcesPage.tsx` and `frontend/src/pages/TechnologiesPage.tsx`.
  3. In `frontend/src/styles.css`, add this rule directly before `.ts-filters .ts-field {` (`frontend/src/styles.css:307`):
     ```css
     .ts-filters > .ts-btn {
       align-self: flex-end;
     }
     ```
  4. Add the tests: the technology tests in `frontend/src/test/scan-pages.test.tsx`, the others in `frontend/src/test/sources.test.tsx`. Change no existing test.
- test_cases:
  - "shows a source that the status hides": at `/sources?status=failed&q=harbour`, with Harbour Labs working and another source failed, the message for one hidden source and another status appears. After "Show it", the table has Harbour Labs, the Status select has the value "", the search still has `harbour` and has focus.
  - "names every choice that hides a source": at `/sources?status=failed&country=JP&q=harbour` with two working Harbour sources in GB, the message ends with `2 sources match with another status or country.`, and the button is "Show all 2".
  - "clears every choice at once": at `/sources?status=failed&country=GB&q=harbour`, "Clear all" brings back every row, empties all three controls, focuses the search input, and is then gone.
  - "says when there are no sources yet": with `sources: []`, the page says "There are no sources yet.", and neither "No source matches." nor the search input exists.
  - "shows a technology that the field hides": at `/technologies?field=Quantum&q=post-quantum`, with Post-quantum cryptography in Security and privacy and one technology in Quantum, the message for another field appears, and "Show it" shows the technology.
  - "says when there are no technologies yet": with `technologies: []`, the page says "There are no technologies yet.", and "No technology matches." is absent.
- verify:
  1. `(cd frontend && npx vitest run src/test/sources.test.tsx src/test/scan-pages.test.tsx src/test/navigation.test.tsx)` → expect: exit 0, no failed test, and the six names above among the tests
  2. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: how words are matched, the order of rows, `frontend/src/pages/WeeklyListPage.tsx`

### T3: Count the working sources in each country
- depends_on: [T2]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/SourcesPage.tsx`, `frontend/src/pages/scan-pages.css`, `frontend/src/test/sources.test.tsx`
- context:
  - Outcome: between the legend and the filters, Sources lists every country with its working sources, and each leads to that country's sources.
  - `docs/design-improvements-2/references/scan-pages.css` is the whole finished stylesheet of the scan pages.
  - The counts come from all of `data.sources`, whatever is chosen. `working` counts sources whose `status` is `"working"`.
  - Order: the smallest `working / total` first, then by country name with `localeCompare`.
  - Markup, with `KEEP_SCROLL` from `frontend/src/scroll.ts` and `Link` from `react-router-dom`:
    ```tsx
    <section className="scan-countries">
      <h2 className="scan-heading">Working sources in each country</h2>
      <ul>
        {shares.map((item) => (
          <li key={item.code}>
            <Link
              to={{ search: `?country=${item.code}` }}
              replace
              state={KEEP_SCROLL}
              aria-current={item.code === country ? "true" : undefined}
            >
              <span>{item.name}</span>{" "}
              <span className={item.working === 0 ? "scan-share scan-share--none" : "scan-share"}>
                {`${item.working} of ${item.total}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
    ```
    The address holds only the country, so following a link drops the status and the search.
  - The Country select keeps its options in order of name.
- steps:
  1. Run `cp docs/design-improvements-2/references/scan-pages.css frontend/src/pages/scan-pages.css`.
  2. Add the counts and the section to `frontend/src/pages/SourcesPage.tsx`.
  3. Add the tests to `frontend/src/test/sources.test.tsx`. Where an existing test now finds a country name twice, look for it inside the table or the select. Change nothing else in it.
- test_cases:
  - "counts the working sources in each country": KR with one of two working, GB with two of two, SE with none of one, and FR with one of one give the links, in this order, `Sweden 0 of 1`, `South Korea 1 of 2`, `France 1 of 1`, `United Kingdom 2 of 2`. Quiet and unread sources do not count as working. Sweden's count has the class `scan-share--none`, and South Korea's does not.
  - "opens a country whatever was chosen before": at `/sources?status=failed&q=zzz`, following South Korea's link shows both its sources, empties the search, sets Status to "" and Country to `KR`, and gives the link `aria-current="true"`.
- verify:
  1. `(cd frontend && npx vitest run src/test/sources.test.tsx src/test/scan-pages.test.tsx)` → expect: exit 0, no failed test, and the two names above among the tests
  2. `cmp docs/design-improvements-2/references/scan-pages.css frontend/src/pages/scan-pages.css` → expect: exit 0, no output
  3. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: the table of sources, the reasons for a failure, the weekly list

### T4: Let each row explain itself, ten to a screen
- depends_on: [T1]
- executor: worker
- spec: outcome
- files: `frontend/src/api/types.ts`, `frontend/src/test/scan-fixtures.ts`, `frontend/src/pages/WeeklyListPage.tsx`, `frontend/src/pages/WeeklyListPage.css`, `frontend/src/components/ScoreHelp.tsx`, `frontend/src/test/weekly-list.test.tsx`, `frontend/src/test/entry-parts.test.tsx`, `frontend/src/test/shell.test.tsx`
- read_first: `docs/design-improvements-2/interfaces.md#api`
- context:
  - Outcome: a row gives the type of source and the reasons for care, an entry's four points add up to its score, the newest list names any country without a working source, and the finished stylesheet is in place.
  - `docs/design-improvements-2/references/WeeklyListPage.css` is the whole finished stylesheet of the page.
  - The types in `frontend/src/api/types.ts` must match `interfaces.md`, section API, including the two new fields of `TechnologyPublication`.
  - Fixtures in `frontend/src/test/scan-fixtures.ts`: `listEntry` gets `points: { advance: 32, movement: 18, reach: 12, source: 10 }` in place of the grades, and `cautions: []`. `weeklyList` gets `countries_out: []`. The item of `technologyDetail` gets `date_kind: "published"` and `notes: []`.
  - Row facts (`frontend/src/pages/WeeklyListPage.tsx:293-299`), in this order: `<span>{entry.publisher_type}</span>`, one `<span className="weekly-care">` for each caution with its text, `<Stage name={entry.stage} />`, `<span>{entry.field}</span>`. "Read with care" goes. The order matters: on a laptop the stylesheet drops what doesn't fit from the end.
  - Points (`frontend/src/pages/WeeklyListPage.tsx:61` and `:129-141`): four parts, `Advance` of 40, `Movement` of 30, `Reach` of 20 and `Source` of 10. Each bar's width is the part's points as a percentage of its own maximum: 32 of 40 is 80%. Beside it, `<span className="weekly-points">` holds `32 of 40`.
  - Countries: on the newest list (`data.week_start === (weeks[0] ?? null)`), directly before the list or the "No list yet" text and after any notice, when `countries_out` is not empty:
    ```tsx
    <p className="weekly-out">
      {"No working source in "}
      {data.sources.countries_out.map((code, index, all) => (
        <span key={code}>
          {index === 0 ? "" : index === all.length - 1 ? " or " : ", "}
          <Link to={`/sources?country=${code}`}>{countryName(code)}</Link>
        </span>
      ))}
      . Developments from there may be missing.
    </p>
    ```
  - `TERMS` in `frontend/src/components/ScoreHelp.tsx:3-10` explains points. Replace the first four terms with these five, and keep the last two:
    - `Score, out of 100`: `The four parts below add up to it. The link to MSF does not affect the score or the order.`
    - `Advance, up to 40 points`: `How much it changes what is possible. 40: a first. 24: a clear improvement or an important finding. 8: routine.`
    - `Movement, up to 30 points`: `How far it moved towards real use. 30: in real use, or a binding standard, for the first time. 18: a first trial outside the lab, or an official plan with dates. 6: in the lab only.`
    - `Reach, up to 20 points`: `How widely it could spread. 20: most organisations. 12: several sectors. 4: one narrow use.`
    - `Source, up to 10 points`: `Company research and state media get 5. Every other source gets 10.`
- steps:
  1. Run `cp docs/design-improvements-2/references/WeeklyListPage.css frontend/src/pages/WeeklyListPage.css`.
  2. Change `frontend/src/api/types.ts` and `frontend/src/test/scan-fixtures.ts`.
  3. Change `frontend/src/pages/WeeklyListPage.tsx` and `frontend/src/components/ScoreHelp.tsx`.
  4. Update existing tests, and nothing else in them. In `frontend/src/test/weekly-list.test.tsx`: `countries_out: []` in both `sources` objects; in "shows each publication with its source, technology and claims", the values `/^32 of 40$/`, `/^18 of 30$/`, `/^12 of 20$/` and, new, Source `/^10 of 10$/`; in "marks a new technology, a found date and notes", drop the line that looks for "Read with care". In `frontend/src/test/shell.test.tsx:94`, add `countries_out: []`. In `frontend/src/test/entry-parts.test.tsx`, "Movement, 0 to 5" becomes "Movement, up to 30 points".
  5. Add the new tests to `frontend/src/test/weekly-list.test.tsx`.
- test_cases:
  - "gives the type of source and the reason for care in a row": an entry of type `State media` with cautions `["Needs a second source", "Abstract only"]` shows all three texts in the navigation "Publications in this list", before its stage, and "Read with care" is nowhere on the page.
  - "shows points that add up to the score": points 32, 18, 16 and 10 with score 76 give `32 of 40`, `18 of 30`, `16 of 20` and `10 of 10` in the entry, next to `76`.
  - "names a country with no working source": `countries_out: ["KR", "SE"]` gives a paragraph with the text `No working source in South Korea or Sweden. Developments from there may be missing.`, where South Korea links to `/sources?country=KR`. It is absent for `[]`, and for an older week with the same sources.
- verify:
  1. `(cd frontend && npx vitest run src/test/weekly-list.test.tsx src/test/entry-parts.test.tsx src/test/shell.test.tsx)` → expect: exit 0, `31 passed`
  2. `cmp docs/design-improvements-2/references/WeeklyListPage.css frontend/src/pages/WeeklyListPage.css` → expect: exit 0, no output
  3. `(cd frontend && npm run typecheck && npm run lint && npx vitest run)` → expect: exit 0, no failed test
- out_of_scope: keyboard handling (T5), the page of a technology (T6), the class `weekly-keys`, which T5 uses

### T5: Move through the list with the arrow keys
- depends_on: [T4]
- executor: worker
- files: `frontend/src/pages/WeeklyListPage.tsx`, `frontend/src/test/weekly-list.test.tsx`
- context:
  - All of this applies only when `wide` is true, the value of `useWide()` in `WeeklyListPage`. On a narrow screen the handlers are `undefined`.
  - Choosing an entry means changing the address's hash to `#entry-<id>`, replacing the current address. With the state `KEEP_SCROLL`, focus stays put. Without a state, `useScrollToHash` (`frontend/src/scroll.ts:22-39`) moves focus to the entry's `article`.
  - A click made with Enter has `event.detail === 0`. A mouse click has 1 or more, and keeps today's behaviour.
  - Code for the page component, after `entries` and `selected` are set. `navigate` is `useNavigate()` from `react-router-dom`; `MouseEvent` and `KeyboardEvent` are types from `react`:
    ```tsx
    const entryAddress = (id: number) => ({ search: searchParams.toString(), hash: `entry-${id}` });

    /** A click made with the keyboard goes on to the entry's text. */
    function readEntry(event: MouseEvent, id: number): void {
      if (event.detail !== 0) return;
      event.preventDefault();
      void navigate(entryAddress(id), { replace: true });
    }

    /** How far an arrow key moves along the list, or 0 for any other key. */
    function stepOf(event: KeyboardEvent, back: string, forward: string): number {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return 0;
      return event.key === forward ? 1 : event.key === back ? -1 : 0;
    }

    function moveInList(event: KeyboardEvent<HTMLAnchorElement>, index: number): void {
      const step = stepOf(event, "ArrowUp", "ArrowDown");
      if (step === 0) return;
      event.preventDefault();
      const target = entries[index + step];
      if (target === undefined) return;
      const row = event.currentTarget.closest("li");
      const next = step === 1 ? row?.nextElementSibling : row?.previousElementSibling;
      next?.querySelector("a")?.focus();
      void navigate(entryAddress(target.id), { replace: true, state: KEEP_SCROLL });
    }

    function moveInEntry(event: KeyboardEvent): void {
      const step = stepOf(event, "ArrowLeft", "ArrowRight");
      if (step === 0 || selected === undefined) return;
      const target = entries[entries.indexOf(selected) + step];
      if (target === undefined) return;
      event.preventDefault();
      void navigate(entryAddress(target.id), { replace: true });
    }
    ```
- steps:
  1. In `frontend/src/pages/WeeklyListPage.tsx`, add the code above to `WeeklyListPage`.
  2. On the `Link` of each row in the navigation "Publications in this list", use `entryAddress(entry.id)` for `to`, and add `onClick={wide ? (event) => readEntry(event, entry.id) : undefined}` and `onKeyDown={wide ? (event) => moveInList(event, index) : undefined}`. Take `index` from the `map` over `entries`.
  3. On `<ol className="weekly-list">`, add `onKeyDown={wide ? moveInEntry : undefined}`.
  4. After the `</ol>` inside the navigation, when there is more than one entry, add `<p className="weekly-keys">` with the text `By keyboard: up and down change the entry, and Enter goes to its text. There, left and right change it.`
  5. Add the tests below to `frontend/src/test/weekly-list.test.tsx`, modelled on "shows the chosen entry beside the list on a wide screen", with three entries.
- test_cases:
  - "moves through the list with the arrow keys": on a wide screen with the first row's link focused, `{ArrowDown}` selects and focuses the second row, `{ArrowUp}` the first again, and another `{ArrowUp}` changes nothing. `{ArrowDown}` then `{Enter}` gives focus to the article `at-entry-43`.
  - "moves to the next entry from an entry's text": on a wide screen with the article `at-entry-42` focused, `{ArrowRight}` selects entry 43 and focuses its article, and `{ArrowLeft}` goes back. `{Alt>}{ArrowRight}{/Alt}` changes nothing.
  - "leaves the arrow keys alone on a narrow screen": with the first row's link focused, `{ArrowDown}` leaves focus there.
- verify:
  1. `(cd frontend && npx vitest run src/test/weekly-list.test.tsx)` → expect: exit 0, `20 passed`
  2. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: `frontend/src/scroll.ts`, other keyboard shortcuts, any stylesheet

### T6: Copy, count by month and go back from a technology
- depends_on: [T2, T4]
- executor: worker
- spec: outcome
- files: `frontend/src/entry-text.ts`, `frontend/src/months.ts` (new), `frontend/src/pages/TechnologyPage.tsx`, `frontend/src/pages/TechnologiesPage.tsx`, `frontend/src/pages/WeeklyListPage.tsx`, `frontend/src/pages/scan-pages.css`, `frontend/src/test/scan-pages.test.tsx`, `frontend/src/test/months.test.ts` (new)
- read_first: `docs/design-improvements-2/interfaces.md#copied-text`, `docs/design-improvements-2/interfaces.md#months`, `docs/design-improvements-2/interfaces.md#the-way-back`
- context:
  - Outcome: a technology's page copies a checked publication with the same text as the weekly list, counts its unchecked publications by month, and leads back to where the reader came from.
  - `docs/design-improvements-2/references/scan-pages.css` is the whole finished stylesheet of the scan pages.
  - T4 added `date_kind` and `notes` to `TechnologyPublication` in `frontend/src/api/types.ts`. Import the type, don't redefine it.
  - Checked publications only, in `Publication` (`frontend/src/pages/TechnologyPage.tsx:12-57`):
    - with any notes, `<p className="scan-notes">{item.notes.join(". ")}</p>` directly before the summary
    - last in the article, a `<p>` holding the existing `CopyButton` (`frontend/src/components/CopyButton.tsx:4`) with the text `entryText({ ...item, whats_new: item.summary })` and the label `Copy for email: ${item.title_english ?? item.title}`
  - Unchecked publications (`frontend/src/pages/TechnologyPage.tsx:135-139`) are grouped with `byMonth(unchecked, new Date())`:
    - a month without any: `<p className="scan-month ts-muted">January 2027: none</p>`
    - any other group: `<details className="scan-month">` with the summary `December 2026 (15)` and then its publications in a `div` with the class `scan-publications`. It has `open` only when it is the first group, which is this month, so nothing is open when this month has none. Publications keep their order within a group.
  - The note at the end (`frontend/src/pages/TechnologyPage.tsx:144`) becomes `Showing 100 of 130: the checked ones, then the latest, so the oldest month may be incomplete.`, with the real numbers.
  - The state `from` is now a whole address. On Technologies (`frontend/src/pages/TechnologiesPage.tsx:118`) it is `/technologies${location.search}`. On the weekly list, the technology link in `Entry` (`frontend/src/pages/WeeklyListPage.tsx:147`) keeps its `to` and gains ``state={{ from: `/${search}#entry-${entry.id}` }}``, with `search` from `useLocation()`.
  - On the technology's page, `from` defaults to `/technologies`. The link at the top goes to `from`. It says "Back to technologies" when `from` starts with `/technologies`, and "Back to the weekly list" otherwise. For an unknown technology, "See all technologies" goes to `from` in the first case and to `/technologies` otherwise.
- steps:
  1. Run `cp docs/design-improvements-2/references/scan-pages.css frontend/src/pages/scan-pages.css`.
  2. Change the types in `frontend/src/entry-text.ts` as `interfaces.md` gives them. The text stays as it is.
  3. Create `frontend/src/months.ts` and `frontend/src/test/months.test.ts`.
  4. Change the three pages.
  5. In `frontend/src/test/scan-pages.test.tsx`, update the sentence "Showing 1 of 3: …" in "shows a technology with its publications", and nothing else in existing tests. Add the new tests there.
- test_cases:
  - "groups by month, newest first" in `frontend/src/test/months.test.ts`: with `now` 2027-01-06T04:00:00Z and items of 2026-11-10, 2027-01-03 and 2026-12-31T17:00:00Z (1 January in Singapore), the names are `January 2027`, `December 2026`, `November 2026` with 2, 0 and 1 items.
  - "puts items without a date last" in `frontend/src/test/months.test.ts`: an item without a date gives a last group `No date`, which is missing when every item has a date.
  - "copies a checked publication as the weekly list does": a checked publication with a note puts on the clipboard exactly what `entryText` gives for a `listEntry` with the same title, publisher, date, address, text, limit and notes. The note is also shown in the article. An unchecked one has no "Copy for email" button.
  - "groups unchecked publications by month": with the clock at 2027-01-06T04:00:00Z (`vi.useFakeTimers({ toFake: ["Date"], now: ... })`, undone with `vi.useRealTimers()` in `afterEach`), one publication of January and two of November give the summary `January 2027 (1)` in an open `details`, the text `December 2026: none`, and the summary `November 2026 (2)` in a closed one.
  - "leads back to the entry on the weekly list": with routes for `/` and `/technologies/:id`, at `/?week=2027-01-04#entry-42`, following the technology's link gives a page whose link "Back to the weekly list" has the address `/?week=2027-01-04#entry-42`. Following it shows the weekly list with the article `at-entry-42` in focus.
- verify:
  1. `(cd frontend && npx vitest run src/test/months.test.ts src/test/scan-pages.test.tsx src/test/entry-parts.test.tsx src/test/weekly-list.test.tsx)` → expect: exit 0, no failed test, and the five names above among the tests
  2. `cmp docs/design-improvements-2/references/scan-pages.css frontend/src/pages/scan-pages.css` → expect: exit 0, no output
  3. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: the copied text itself, the order of publications, the arrow keys of T5, anything in `backend`

## End-to-end verification

Run in the integration worktree on `feature/design-improvements-2` once every task is merged. Every check must pass and every journey be proven before the feature is reported done.

### J1: Compare the week's entries on a laptop
- proves: rows say enough to choose from, points add up, ten titles fit, and the keyboard moves through them
- start: follow `docs/design-improvements-2/e2e.md`, open http://127.0.0.1:8791/ at 1366 × 768 with scroll bars showing, sign in as `reviewer` with `walkthrough-demo`
- do: without opening an entry, read the ten rows; add up the points of entry 1; focus the first title and press the down arrow once, then Enter; look at the page again at 1440 × 900
- see: all ten rows are in view without scrolling at both sizes, and no two scroll bars are side by side. Row 2 says "Peer-reviewed journal" and "Abstract only", row 7 "State media" and "Needs a second source", row 9 "Company research" and "Self-reported". Entry 1 shows 32 of 40, 18 of 30, 16 of 20 and 10 of 10 beside 76. After the arrow entry 2 is open, and after Enter its text has focus
- evidence: screenshots at both sizes, and the focused element after each key

### J2: Take a development from a technology's page
- proves: a checked development is copied there, recent months are counted, and the way back is right
- start: as J1, on port 8791 at 1440 × 900
- do: search Technologies for "post-quantum encryption" and open the one result; copy "National plan for moving public services to post-quantum encryption by 2032"; read the numbers under "Not checked (46)"; measure the page's height. Then copy the same publication on the weekly list and compare. Last, open the entry "Ceiling sensor spots falls without a camera in 40 rental flats" on the weekly list, follow its technology, and use the link at the top of that page
- see: both copies are the same text, with its https address and "Main limit: Older equipment that cannot be updated has to be replaced, and the plan gives no budget." This month and last each have a line with a number or "none", the months' numbers add up to 46, and the page is at most 2,700 px high. The link says "Back to the weekly list" and opens the list with the ceiling sensor's entry chosen
- evidence: both copied texts, a full-page screenshot, and a screenshot after going back

### J3: Check that the scan reads every country
- proves: a working source is never reported as missing, and a lost country shows at once
- start: as J1, on port 8791 at 1440 × 900, then ports 8792 and 8793
- do: on 8791 follow "5 sources failed" and search for "Northfield University"; press "Show it"; choose a status and a country as well, then press "Clear all"; read "Working sources in each country"; type "zzz" in the search, then follow South Korea. On Technologies choose the field Quantum and search for "post-quantum". On 8792 open the weekly list and follow South Korea. On 8793 open Technologies and Sources
- see: the page says "1 source matches with another status.", and "Show it" shows Northfield University as Working. "Clear all" brings back 134 sources. All 13 countries are listed, from Sweden with 0 of 1, and South Korea has 11 of 12. Its link shows 12 sources. On Technologies the page says "1 technology matches with another field." and shows Post-quantum cryptography in one click. On 8791 the weekly list says "No working source in Sweden. Developments from there may be missing."; on 8792 it says "No working source in South Korea or Sweden." and all ten titles still fit at 1366 × 768. On 8793 the pages say "There are no technologies yet." and "There are no sources yet."
- evidence: a screenshot of each of these states

## After merge

1. Push `main`, then deploy with the repo's own script, `deploy/deploy.sh`. There is no migration. Check that the weekly list shows a type of source in every row.

## Execution notes

- The PRD's finished first round has its own plan in `docs/design-improvements/` and its own branch, `feature/design-improvements`. Leave both alone.
- Ports 8791 to 8793 must be free for the journeys. Other sessions run on this machine: start your own browser, and don't stop a process you didn't start.
