# Design improvements plan

- Plan: `design-improvements`
- Source: `docs/design-improvements/prd.md`
- Base branch: `main`
- Feature branch: `feature/design-improvements`
- Worker model: `opencode-go/deepseek-v4.1-flash`
- Max parallel: `3`

## Goal

The weekly list shows all ten titles at once, and each pick is passed on in one copy with its link. A technology's page puts
its checked publications, with their limits, first. Sources gives one failure count, plain reasons, and filters. Pages that
are slow, failing, signed out or missing say so and offer a way on, and everything works on a phone and by keyboard.

## Value

- Users: the reviewer sees the week at once (10 entries, 2 today), passes on three picks in 3 copies (6 today), and finds a technology's checked publications by step 3 (step 5 today)
- Operations: the page says which sources refused, moved or timed out, so whoever maintains the register knows what to fix
- Maintainers: one palette in `frontend/src/styles.css`, and one way to show loading, errors and filters on every page

Added complexity:

| Item | Who benefits | What changes for them | Without it |
|---|---|---|---|
| API fields `this_week`, `sources`, `technology_stage`, and `stage` and `main_limit` on a technology's publications | The reviewer | The page says why a list is missing, both pages give the same failure count, and limits and stages are shown | A2.5, A4.2, A4.3 and A5.1 can't be met |
| `Notice`, `QueryState` and `errorText` | The reviewer | Every page says what happened and offers a way on | Blank pages and "Internal Server Error" stay, or each page repeats the same code |
| A session-ended handler in `frontend/src/api/client.ts` | The reviewer | Asked to sign in, then returned to the page they wanted | "Not signed in" stays a dead end |
| `scroll.ts` | The reviewer | Pages open at the top, or at the entry a link was about | Pages open 2,000 px down |
| `filters.ts` | The reviewer | Search and filters stay in the address, so they survive Back and a reload | Filters are lost, or two pages each have their own copy |
| `ScoreHelp`, `CopyButton` and `entry-text.ts` | The reviewer | Scores are explained in place, and an entry is copied in one action | Scores stay unexplained; each pick takes two copies |
| `source-errors.ts` | The reviewer | "The site refused to let the scan in" in place of "HTTP 403 for https://…" | Failures need an IT background to read |

## Scope

In scope:
- Every requirement in areas A1 to A7 of the PRD

Out of scope:
- Ideas I1, I2 and I3
- Any change to how publications are found, scored, checked or chosen, and any database migration
- Marking, approving, sharing or tracking entries; dark mode; email; new roles

## Requirements

| Requirement | Tasks | Proven by |
|---|---|---|
| A1.1 One palette | T2, T4, T7, T8, T9 | J1, J3 |
| A1.2 Links look the same | T2, T7 | J1 |
| A1.3 Status by icon and colour | T9 | J3 |
| A1.4 Header lines up, no repeated word | T2 | J1, "shows the role only when it adds something" |
| A2.1 Every title at once | T7 | J1 |
| A2.2 Warnings before the summary | T7 | J1, "shows warnings before what is new" |
| A2.3 Scores and stages explained in place | T6, T7 | J1 |
| A2.4 Says when nothing was found | T7 | "says what the publication does not say" |
| A2.5 Says why this week has no list | T1, T7 | J3, "says why this week has no list" |
| A3.1 The address is copied with an entry | T7, T10 | J1 |
| A3.2 One action copies an entry | T6, T7 | J1 |
| A4.1 Find by name or description | T5, T8 | J2 |
| A4.2 Checked publications first | T1, T8 | J2 |
| A4.3 Two stages that can't be confused | T1, T7, T8 | J2 |
| A4.4 The filter is kept, and the count matches | T5, T8 | J2 |
| A5.1 One failure count | T1, T7 | J3, "counts failed sources as the sources page does" |
| A5.2 Plain reasons | T9 | J3 |
| A5.3 Filter by status, country or name | T5, T9 | J3 |
| A5.4 Meanings before the first row | T9 | J3 |
| A6.1 Status and stage beside the name on a phone | T2, T8, T9 | J3 |
| A6.2 Focus always in view | T2 | J3 |
| A6.3 Escape closes the phone menu | T2 | J3, "Escape closes the phone menu" |
| A6.4 A title for each page | T3, T4, T7, T8, T9 | J2 |
| A7.1 Loading looks like loading | T3, T7, T8, T9 | J3 |
| A7.2 Plain errors with a way on | T3, T4, T7, T8, T9 | J3 |
| A7.3 Sign in again and return | T4 | J3 |
| A7.4 Pages open at the top or at the entry | T5, T7, T8, T10 | J1, J2 |
| A7.5 Empty fields are named | T4 | J3 |

## Constraints and assumptions

- The teal and orange palette replaces the purple of the Singapore Government Design System (SGDS). Its fonts, spacing, header and loading bars stay.
- Both pages count failed sources, not feeds. The weekly list no longer says how many feeds were read.
- The meanings of the scores and stages come from the prompts the scan already uses, in `backend/src/prompts`.
- An entry's address is printed as plain text under its publisher. That way any copy of the entry carries it, on a phone too.
- The overview shows the English title of a foreign publication. The entry keeps the publisher's own title, as the link.
- Search matches the start of each word typed, in the name or the description, so "post-quantum encryption" finds Post-quantum cryptography.
- A search or filter replaces the current address, so Back leaves the page rather than undoing one letter.
- A failed request is tried once more after half a second. A refused one (4xx) is not.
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
  - Frontend components are functions with typed props that return `JSX.Element`; see `PageHeader` in `frontend/src/components/ui.tsx:24-45`. Two-space indent, double quotes, semicolons, named exports except pages, which are default exports.
  - Frontend tests mock the API with `mockApi` and render with `renderWithProviders` from `frontend/src/test/utils.tsx`. A route may be a function, which may throw to imitate a network failure. Made-up data comes from `frontend/src/test/scan-fixtures.ts`.
  - Text on screen is plain English. Copy every string in a task exactly.
- Gotchas:
  - Tests do not load CSS, so they can't check how something looks.
  - Copy stylesheets from `docs/design-improvements/references/` with `cp`. Don't edit them or write other CSS.
  - `role="status"` and `role="alert"` are deliberate: screen readers announce them.
  - Add no dependency. All tests pass on the base branch.
- Supporting docs:
  - [interfaces.md](interfaces.md): types, component signatures, the copied text and class names. Read the section your task lists.
  - [e2e.md](e2e.md): how to run the app with made-up data. Only for the user journeys.

## Task overview

| Task | Title | Depends on | Wave | Executor |
|---|---|---|---|---|
| T1 | Give the dashboard what it needs from the API | - | 1 | worker |
| T2 | Apply the palette and mend the page shell | - | 1 | worker |
| T3 | Say what is loading or wrong in plain words | T2 | 2 | worker |
| T4 | Ask for a sign-in when the session ends | T3 | 3 | worker |
| T5 | Open pages at the right place and keep filters | T2 | 2 | worker |
| T6 | Explain the scores and copy an entry in one action | - | 1 | worker |
| T7 | Show the whole week at once | T3, T5, T6 | 3 | worker |
| T8 | Find a technology and see where it stands | T3, T5, T6 | 3 | worker |
| T9 | Say which sources failed, why, and where | T3, T5 | 3 | worker |
| T10 | Come back to the same place on the list | T5, T6, T7 | 4 | worker |

## Tasks

### T1: Give the dashboard what it needs from the API
- depends_on: []
- executor: worker
- spec: outcome
- files: `backend/src/api/scan-views.ts`, `backend/src/api/routes-scan.ts`, `backend/test/api-scan.test.ts`
- read_first: `docs/design-improvements/interfaces.md#api`
- context:
  - Outcome: `GET /api/list` and `GET /api/technologies/:id` return the shapes in `interfaces.md`, section API. That section also fixes the order in which `this_week.status` is decided.
  - `getWeeklyList` in `backend/src/api/scan-views.ts:198-220` becomes `getWeeklyList(db: Db, now: Date, week: string | null, timezone: string): WeeklyList`. `backend/src/api/routes-scan.ts:16` passes `settings.timezone`; `settings` is on `ctx`.
  - `backend/src/week.ts` exports `weekStartFor(now: Date, tz: string): string` and `weekStartUtc(weekStart: string, tz: string): Date`. Use both for `this_week`.
  - `sources` comes from `listSources(db, now)` in the same file: `total` is its length, `failed` the number with status `failed`. Don't count feeds.
  - In `getTechnology`, sort in the query, because it keeps only 100 rows: `.orderBy(desc(sql\`coalesce(${publications.check_passed}, 0)\`), desc(publications.published_at), desc(publications.id))`.
  - A publication's `stage` is `pub.stage === null ? null : nameOf(STAGES, pub.stage)`; an entry's `technology_stage` is `nameOf(STAGES, row.technology.stage)`.
  - Remove `feeds_read` and `feeds_failed` from `LastScan` and `lastScan`. The scan still records them in `runs.stats`.
- steps:
  1. Change the types, `lastScan`, `entryViews`, `getWeeklyList` and `getTechnology` in `backend/src/api/scan-views.ts`.
  2. Pass the time zone in `backend/src/api/routes-scan.ts`.
  3. In `backend/test/api-scan.test.ts`, update the expectations of these tests, and nothing else in them: "returns an empty list before the first scan" (adds `this_week: { week_start: "2027-01-04", status: "not_scanned" }` and `sources: { total: 0, failed: 0 }`), "returns the latest list and any earlier one" (`last_scan` without the two feed counts), "shows names, notes and the story an entry came through" (adds `technology_stage`), "returns one technology with its publications" (order is listed, bare, other, with `stage` and `main_limit`).
  4. Add the two new tests.
- test_cases:
  - "says why this week has no list": with `now` at 2027-01-06T04:00:00Z and only a list for 2026-12-28, the last run gives `this_week.status` as follows. None: `not_scanned`. Started 2027-01-03T15:00:00Z (Sunday 23:00 in Singapore) with status `failed`: `not_scanned`. Started 2027-01-05T01:00:00Z: `running`, `failed` or, for `success`, `nothing_passed`. After a list for 2027-01-04 is added: `listed`. `this_week.week_start` is always `2027-01-04`.
  - "counts failed sources as the sources page does": two publishers, one with two failing feeds and one with a working feed, give `sources` `{ total: 2, failed: 1 }`, and `/api/sources` lists one source with status `failed`.
- verify:
  1. `(cd backend && npx vitest run test/api-scan.test.ts)` → expect: exit 0, `9 passed`
  2. `(cd backend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: `backend/src/collect.ts`, `backend/src/pipeline.ts`, the database schema, anything in `frontend`

### T2: Apply the palette and mend the page shell
- depends_on: []
- executor: worker
- files: `frontend/src/styles.css`, `frontend/src/components/AppShell.tsx`, `frontend/src/components/ui.tsx`, `frontend/src/test/shell.test.tsx`, `frontend/src/test/ui.test.tsx`
- context:
  - `docs/design-improvements/references/styles.css` is the whole finished stylesheet: palette, links, header width, skip link, notices, filters, and tables that stack on a phone.
  - `SgdsMainnav` is a web component with a `hide(): Promise<void>` method. It does nothing when the menu is closed, and returns focus to the menu button when it was open. The component's own type hides the method, so type the ref as shown.
  - `Notice` is used by later tasks:
    ```tsx
    /** A message on a tile with a rule beside it. "error" is announced at once (role="alert"). */
    export function Notice(props: { variant?: "info" | "error"; children: ReactNode }): JSX.Element
    ```
- steps:
  1. Run `cp docs/design-improvements/references/styles.css frontend/src/styles.css`.
  2. In `frontend/src/components/ui.tsx`, add `Notice`. It renders a `div` with class `ts-notice`, or `ts-notice ts-notice--error` and `role="alert"` for `error`. It has no role otherwise.
  3. In `frontend/src/components/AppShell.tsx`, add `const nav = useRef<HTMLElement & { hide(): Promise<void> }>(null);` and pass `ref={nav}` to `SgdsMainnav`.
  4. In the same component, add a `useEffect` with no dependencies that listens for `keydown` on `document`, calls `void nav.current?.hide()` when `event.key === "Escape"`, and removes the listener on unmount.
  5. In the same component, show the role (`ts-user-role`) only when `user.username.toLowerCase() !== user.role`. Leave the `span` out otherwise.
- test_cases:
  - "shows the role only when it adds something" (`shell.test.tsx`): the user `{ id: 1, username: "reviewer", role: "reviewer" }` gives exactly one element with the text `reviewer`.
  - "Escape closes the phone menu" (`shell.test.tsx`): replace `hide` on `document.querySelector("sgds-mainnav")` with `vi.fn(async () => {})`. `fireEvent.keyDown(document.body, { key: "a" })` does not call it; key `Escape` calls it once.
  - "Notice is an alert only for errors" (`ui.test.tsx`): the default has class `ts-notice` and no `role` attribute; `error` has `role="alert"` and class `ts-notice--error`.
- verify:
  1. `cmp docs/design-improvements/references/styles.css frontend/src/styles.css` → expect: exit 0, no output
  2. `(cd frontend && npx vitest run src/test/shell.test.tsx src/test/ui.test.tsx)` → expect: exit 0, `15 passed`
  3. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: page stylesheets (later tasks replace them), scrolling (T5)

### T3: Say what is loading or wrong in plain words
- depends_on: [T2]
- executor: worker
- files: `frontend/src/components/common.tsx`, `frontend/src/api/client.ts`, `frontend/src/App.tsx`, `frontend/src/test/ui.test.tsx`, `frontend/src/test/client.test.tsx`, `frontend/src/test/weekly-list.test.tsx`
- context:
  - T2 adds `Notice` to `frontend/src/components/ui.tsx`; import it with `Button`, don't redefine it: `Notice(props: { variant?: "info" | "error"; children: ReactNode }): JSX.Element`.
  - `ApiError` in `frontend/src/api/client.ts:9-13` has `status` and `message`. A network failure is a `TypeError`.
  - Later tasks use these exact signatures, in `frontend/src/components/common.tsx`:
    ```tsx
    export function usePageTitle(title: string): void;
    export function errorText(error: unknown): string;
    export function ErrorState(props: { error: unknown; onRetry?: () => void }): JSX.Element;
    export function QueryState(props: {
      query: { error: unknown; isFetching: boolean; refetch: () => unknown };
      notFound?: { message: string; to: string; label: string };
    }): JSX.Element;
    ```
  - In `frontend/src/api/client.ts`:
    ```ts
    /** Tries a failed request once more, but never one the server refused (4xx). */
    export function shouldRetry(failures: number, error: unknown): boolean {
      return failures < 1 && !(error instanceof ApiError && error.status < 500);
    }
    ```
- steps:
  1. In `frontend/src/components/common.tsx`, add `usePageTitle`: an effect that sets `document.title` to `` `${title} · Tech Scan` `` when `title` changes.
  2. Change `LoadingState` to show a visible `<p className="ts-muted">Loading…</p>` and then `<SgdsSkeleton rows={4} height="160px" sheen />`, inside the existing `div` with class `ts-loading` and `aria-busy="true"`. Remove the hidden text. Without `height` the bars are invisible.
  3. Add `errorText`. An `ApiError` with status 500 or more gives `Something went wrong in Tech Scan. It was not caused by anything you did.` Any other `ApiError` gives its `message`. Everything else gives `Tech Scan cannot be reached. Check your connection.`
  4. Change `ErrorState` to a `Notice` with variant `error` that holds `<p>{errorText(error)}</p>` and, when `onRetry` is given, `<p className="ts-notice-actions">` with a `Button` reading `Try again`. Remove `SgdsAlert` from this file.
  5. Add `QueryState`. When `query.error` is `null` or `query.isFetching` is true, show `LoadingState`. When `notFound` is given and the error is an `ApiError` with status 404 or 422, show a `Notice` with `<p>{message}</p>` and `<p className="ts-notice-actions">` holding a react-router `Link` to `to` that reads `label`. Otherwise show `ErrorState` with `onRetry` calling `void query.refetch()`.
  6. Add `shouldRetry` to `frontend/src/api/client.ts`. In `frontend/src/App.tsx`, set the query defaults to `{ staleTime: 30_000, retry: shouldRetry, retryDelay: 500 }` and change `<BrowserRouter>` to `<BrowserRouter useTransitions={false}>`. Without that, fast typing in a search box that is kept in the address loses letters.
  7. In `frontend/src/test/weekly-list.test.tsx`, test "shows an error from the server", expect the 500 text of `errorText` in place of `Server broke`.
- test_cases:
  - "errorText says what happened in plain words" (`ui.test.tsx`): `new ApiError(500, "Internal Server Error")`, `new ApiError(404, "No list")` and `new TypeError("Failed to fetch")` give the three results of step 3.
  - "QueryState shows loading, then a way to try again" (`ui.test.tsx`): `{ error: null, isFetching: true }` shows `Loading…`; a `TypeError` with `isFetching: false` shows the text and a `Try again` button that calls `refetch` once; the same error with `isFetching: true` shows `Loading…`.
  - "QueryState offers another page when there is nothing to show" (`ui.test.tsx`): `ApiError(404, "x")` with `notFound` `{ message: "No such week.", to: "/", label: "Open the newest list" }` shows the message and the link to `/`, and no `Try again`.
  - "usePageTitle names the browser tab" (`ui.test.tsx`): a component that calls `usePageTitle("Sources")` gives `document.title` `Sources · Tech Scan`.
  - "tries a failed request once more, but not a refused one" (`client.test.tsx`): `shouldRetry(0, new TypeError("x"))` and `shouldRetry(0, new ApiError(503, "x"))` are true; `shouldRetry(1, new TypeError("x"))` and `shouldRetry(0, new ApiError(404, "x"))` are false.
- verify:
  1. `(cd frontend && npx vitest run src/test/ui.test.tsx src/test/client.test.tsx)` → expect: exit 0, `15 passed`
  2. `(cd frontend && npm test)` → expect: exit 0, no failed tests
  3. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: using `QueryState` in the pages (T7, T8, T9), signing in (T4)

### T4: Ask for a sign-in when the session ends
- depends_on: [T3]
- executor: worker
- review: opus
- files: `frontend/src/api/client.ts`, `frontend/src/auth.tsx`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/pages/LoginPage.css`, `frontend/src/test/login.test.tsx` (new)
- context:
  - T3 adds to `frontend/src/components/common.tsx`; import them: `usePageTitle(title: string): void`, `errorText(error: unknown): string`, `ErrorState(props: { error: unknown; onRetry?: () => void })`. T2 adds `Notice(props: { variant?: "info" | "error"; children: ReactNode })` to `frontend/src/components/ui.tsx`.
  - `RequireAuth` in `frontend/src/auth.tsx:58-74` already sends a signed-out user to `/login?next=<address>`, and `LoginPage` already returns to `next`. So ending a session only has to make `user` null.
  - Today, when `GET /api/auth/me` fails for any reason but 401, the user is sent to sign in, which then fails too. It must show the error instead.
  - In `frontend/src/api/client.ts`, above `request`:
    ```ts
    let onSessionEnded: () => void = () => {};

    /** Sets what happens when the server no longer accepts the session. */
    export function setSessionEndedHandler(handler: () => void): void {
      onSessionEnded = handler;
    }
    ```
  - In `AuthProvider`, where `query` is the existing `["me"]` query:
    ```tsx
    const [sessionEnded, setSessionEnded] = useState(false);
    const refused = query.error instanceof ApiError && query.error.status === 401;
    const loading = query.isPending || (query.data === undefined && query.isFetching);
    const error = query.data === undefined && !signedOut && !refused ? query.error : null;

    useEffect(() => {
      setSessionEndedHandler(() => {
        queryClient.setQueryData(["me"], null);
        setSessionEnded(true);
      });
      return () => setSessionEndedHandler(() => {});
    }, [queryClient]);
    ```
- steps:
  1. In `frontend/src/api/client.ts`, add the code above. In `request`, just before it throws, call `onSessionEnded()` when `response.status === 401` and `path` does not start with `/auth/`.
  2. In `frontend/src/auth.tsx`, add `error: unknown`, `retry(): void` and `sessionEnded: boolean` to `AuthValue`, and the code above to `AuthProvider`. `retry` is `() => void query.refetch()`. `signIn` and `signOut` both end with `setSessionEnded(false)`.
  3. In `RequireAuth`, after the `loading` line, return `<main className="ts-container"><ErrorState error={error} onRetry={retry} /></main>` when `error !== null`. Add `location.hash` to the address sent as `next`.
  4. Run `cp docs/design-improvements/references/LoginPage.css frontend/src/pages/LoginPage.css`.
  5. In `frontend/src/pages/LoginPage.tsx`, call `usePageTitle("Sign in")` before any return, and use `errorText(err)` for every error that is not a 401.
  6. On submit, before calling `signIn`: when the trimmed username or the password is empty, show `Enter your username` or `Enter your password` (or both) in `<p id="username-error" className="login-field-error">` and `<p id="password-error" className="login-field-error">` under the fields, clear any earlier sign-in error, set `aria-invalid` and `aria-describedby` on each empty field, move focus to the first empty one, and stop. Clear both messages when the form is next submitted with both filled.
  7. Replace `SgdsAlert` with `<Notice variant="error"><p>{error}</p></Notice>`. When there is no error and `sessionEnded` is true, show `<Notice><p>Your session has ended. Sign in to go back to the page you were on.</p></Notice>` in the same place.
- test_cases: all in `login.test.tsx`, rendering `<AppRoutes />` as `frontend/src/test/shell.test.tsx:30-47` does.
  - "asks for a sign-in when the session ends, then returns to the page": `GET /api/auth/me` gives `fixtures.me`, `GET /api/technologies/3` gives 401 until `POST /api/auth/login` has been called, and the route is `/technologies/3`. The session message appears; after signing in, the heading `Quantum networking` appears.
  - "names the fields left empty": pressing Sign in on an empty form shows both messages, focuses Username and sends no `POST`. With only the username filled, only `Enter your password` shows, and Password has focus.
  - "offers to try again when the server cannot be reached": `GET /api/auth/me` throws `new TypeError("Failed to fetch")` at first. The text `Tech Scan cannot be reached. Check your connection.` appears, not the sign-in page. Once the route gives `fixtures.me`, `Try again` opens the weekly list.
  - "says so in plain words when signing in fails on the server": a 500 from `POST /api/auth/login` shows `Something went wrong in Tech Scan. It was not caused by anything you did.`
  - "does not call signing out an ended session": after Sign out, the sign-in page has no session message.
- verify:
  1. `(cd frontend && npx vitest run src/test/login.test.tsx)` → expect: exit 0, `5 passed`
  2. `cmp docs/design-improvements/references/LoginPage.css frontend/src/pages/LoginPage.css` → expect: exit 0, no output
  3. `(cd frontend && npm test)` → expect: exit 0, no failed tests
  4. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: the backend's sessions and cookies, `frontend/src/test/shell.test.tsx`

### T5: Open pages at the right place and keep filters
- depends_on: [T2]
- executor: worker
- files: `frontend/src/scroll.ts` (new), `frontend/src/filters.ts` (new), `frontend/src/components/AppShell.tsx`, `frontend/src/test/setup.ts`, `frontend/src/test/navigation.test.tsx` (new)
- context:
  - The app uses `BrowserRouter`, which has no scroll handling. The browser already restores the position on Back and Forward, so those (`POP`) must be left alone. The first page opened is also a `POP`, with `location.key` equal to `"default"`.
  - `frontend/src/scroll.ts`, verbatim:
    ```ts
    import { useEffect, useRef } from "react";
    import { useLocation, useNavigationType } from "react-router-dom";

    /** Navigation state for a change of address that must not move the page, such as typing in a filter. */
    export const KEEP_SCROLL = { keepScroll: true };

    /** Opens a page at its top. The browser handles Back and Forward, and useScrollToHash handles an address with a hash. */
    export function useScrollToTop(): void {
      const { key, hash, state } = useLocation();
      const type = useNavigationType();
      useEffect(() => {
        const keep = (state as { keepScroll?: boolean } | null)?.keepScroll === true;
        if (type !== "POP" && hash === "" && !keep) window.scrollTo(0, 0);
      }, [key, hash, state, type]);
    }

    /** Opens a page at the element its address names, once `ready` is true. */
    export function useScrollToHash(ready: boolean): void {
      const { key, hash } = useLocation();
      const type = useNavigationType();
      const handled = useRef<string | null>(null);
      useEffect(() => {
        if (!ready || handled.current === key) return;
        handled.current = key;
        if (hash === "" || (type === "POP" && key !== "default")) return;
        const target = document.getElementById(hash.slice(1));
        if (target === null) {
          window.scrollTo(0, 0);
          return;
        }
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "start" });
      }, [ready, key, hash, type]);
    }
    ```
  - `frontend/src/filters.ts` exports `matchesWords(query: string, text: string): boolean` and `useFilters(): { get(name: string): string; set(name: string, value: string): void }`.
- steps:
  1. Create `frontend/src/scroll.ts` with the code above.
  2. Create `frontend/src/filters.ts`. `matchesWords` splits both texts into words with `text.normalize("NFKC").toLowerCase().split(/[^\p{L}\p{N}]+/u)`, drops empty ones, and returns true when every query word is the start of some word of the text.
  3. In the same file, `useFilters` wraps `useSearchParams`. `get` returns the value or `""`. `set` copies the current parameters, sets the name, or deletes it when the value is `""`, and calls `setSearchParams(next, { replace: true, state: KEEP_SCROLL })`.
  4. Call `useScrollToTop()` in `AppShell` in `frontend/src/components/AppShell.tsx`.
  5. In `frontend/src/test/setup.ts`, add a `beforeEach` that sets `window.scrollTo = vi.fn()` and `Element.prototype.scrollIntoView = vi.fn()`, because jsdom has neither.
- test_cases: all in `navigation.test.tsx`. For the hooks, render a small page in a `MemoryRouter` that calls `useScrollToTop()` and `useScrollToHash(true)` and holds links and a `<div id="target" tabIndex={-1}>`.
  - "matches the start of every word": `matchesWords("post-quantum encryption", "Post-quantum cryptography Encryption built on maths")`, `matchesWords("crypto", "Post-quantum cryptography")` and `matchesWords("", "x")` are true; `matchesWords("ai", "Trains")` and `matchesWords("quantum robots", "Quantum computing")` are false.
  - "opens a page at its top, but not on the first page or Back": no `scrollTo` at first; a link to `/b` calls `window.scrollTo(0, 0)`; going back with `useNavigate()(-1)` adds no call.
  - "opens a page at the element its address names": a link to `/a#target` focuses the element and calls `scrollIntoView` once, with no `scrollTo`. Starting at `/a#target` does the same.
  - "does not move the page while a filter changes": typing `ab` into an input bound to `useFilters()` gives the value `ab` and the address `?q=ab`, with no `scrollTo`; clearing it removes `q` and keeps another parameter.
- verify:
  1. `(cd frontend && npx vitest run src/test/navigation.test.tsx)` → expect: exit 0, `4 passed`
  2. `(cd frontend && npm test)` → expect: exit 0, no failed tests
  3. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: using `useFilters` or `useScrollToHash` in the pages (T7, T8, T9)

### T6: Explain the scores and copy an entry in one action
- depends_on: []
- executor: worker
- files: `frontend/src/components/ScoreHelp.tsx` (new), `frontend/src/components/CopyButton.tsx` (new), `frontend/src/entry-text.ts` (new), `frontend/src/test/entry-parts.test.tsx` (new)
- read_first: `docs/design-improvements/interfaces.md#entry-text`
- context:
  - Produces `ScoreHelp()`, `CopyButton(props: { text: string; label: string })`, `dateText(entry: ListEntryView): string` and `entryText(entry: ListEntryView): string`.
  - `formatDate` is in `frontend/src/components/common.tsx:15-23`, `Button` in `frontend/src/components/ui.tsx:13-22`, `ListEntryView` in `frontend/src/api/types.ts:5-27`.
  - The terms and meanings of `ScoreHelp`, verbatim and in this order:
    ```ts
    const TERMS: [string, string][] = [
      ["Score, out of 100", "Advance counts for up to 40 points, movement for 30, reach for 20 and the source for 10. Company research and state media get 5 of the 10. The link to MSF does not affect the score or the order."],
      ["Advance, 0 to 5", "How much it changes what is possible. 5: a first. 3: a clear improvement or an important finding. 1: routine."],
      ["Movement, 0 to 5", "How far it moved towards real use. 5: in real use, or a binding standard, for the first time. 3: a first trial outside the lab, or an official plan with dates. 1: in the lab only."],
      ["Reach, 0 to 5", "How widely it could spread. 5: most organisations. 3: several sectors. 1: one narrow use."],
      ["Stages, from earliest to latest", "Lab: a research result only. Prototype: a working device or system was built. Trial: tested outside the lab with real users or sites. Early use: in real use, not yet common. Standard or rule: an official standard, law or plan."],
      ["Stage in this publication", "The furthest stage this publication shows. The technology's overall stage is set apart from it, so the two can differ."],
    ];
    ```
- steps:
  1. Create `ScoreHelp`: `<details className="ts-help">` with the summary `What the score and stages mean` and a `dl` with one `div` per term, holding a `dt` and a `dd`.
  2. Create `frontend/src/entry-text.ts` as the Entry text section says.
  3. Create `CopyButton`: a `<span className="ts-copy">` holding a `Button` that reads `Copy for email`, with `aria-label={label}`, and a `<span role="status">` that is always present and starts empty.
  4. On click, `await navigator.clipboard.writeText(text)` inside `try`. Show `Copied` in the status, or `Could not copy. Select the text instead.` when it throws. Clear the status after 4000 ms, and clear the timer on unmount.
- test_cases: all in `entry-parts.test.tsx`.
  - "copies every part of an entry": `listEntry()` from the fixtures with `title_english: "English title"` and `notes: ["Company announcement"]` gives exactly `"Quantum link trial in the city\nIn English: English title\nExample Journal, 3 Jan 2027\nhttps://example.org/quantum-link\nWhat is new: It links two quantum computers across the city.\nMain limit: Needs a direct line of sight.\nNote: Company announcement"`.
  - "says what an entry lacks": `published_at: null` with `main_limit: null` gives the lines `Example Journal, no date found` and `Main limit: none found on its page`, and no line starting `In English:` or `Note:`. `date_kind: "found"`, with the date of the fixture, gives `found 3 Jan 2027`.
  - "copies and says so": after `userEvent.setup()`, which provides a clipboard, a click puts the text in `await navigator.clipboard.readText()` and `Copied` in the status. With `writeText` mocked to reject, the failure text shows.
  - "explains the score and the stages": the summary text is there, and so are `Movement, 0 to 5` and `Stages, from earliest to latest`.
- verify:
  1. `(cd frontend && npx vitest run src/test/entry-parts.test.tsx)` → expect: exit 0, `4 passed`
  2. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: using these in the pages (T7, T8)

### T7: Show the whole week at once
- depends_on: [T3, T5, T6]
- executor: worker
- spec: outcome
- files: `frontend/src/api/types.ts`, `frontend/src/test/scan-fixtures.ts`, `frontend/src/pages/WeeklyListPage.tsx`, `frontend/src/pages/WeeklyListPage.css`, `frontend/src/test/weekly-list.test.tsx`
- read_first: `docs/design-improvements/interfaces.md`
- context:
  - Outcome: the weekly list opens with every title, explains a missing list, and shows each entry with warnings first, its address, help on the scores and a copy button.
  - Import, don't redefine: `QueryState`, `usePageTitle`, `countryName`, `formatDate` (`components/common`); `Notice`, `PageHeader` (`components/ui`); `ScoreHelp`; `CopyButton`; `dateText`, `entryText` (`entry-text`); `useScrollToHash` (`scroll`). Signatures are in `interfaces.md`.
  - Types: apply `ThisWeek`, `LastScan`, `WeeklyList` and `technology_stage` from `interfaces.md` to `frontend/src/api/types.ts`. Leave `TechnologyPublication` to T8. The fixture `listEntry` gets `technology_stage: "Prototype"`; `weeklyList` gets `this_week: { week_start: "2027-01-04", status: "listed" }` and `sources: { total: 6, failed: 0 }`, and loses the feed counts.
  - Page title: `Weekly list, 4 Jan 2027`, or `Weekly list` until there is a week. The header's subtitle stays as it is. Call `useScrollToHash(data !== undefined)`; it also moves focus to the entry.
  - While `data === undefined`, show the `PageHeader` and `<QueryState query={list} notFound={{ message: "There is no list for that week.", to: "/", label: "Open the newest list" }} />`. Show the data whenever there is some, even when a later refresh failed. The Week choice works as it does now.
  - Status line, in `<p className="weekly-status">`:
    - No scan: `No scans yet`.
    - Running: `Scan running since 6 Jan 2027 · 6 sources, 1 failed`.
    - Otherwise: `Last scan 6 Jan 2027 · 6 sources, 1 failed · 7 new publications`.
    - `1 failed` is a `Link` to `/sources?status=failed`. Leave out `, 1 failed` when none failed.
  - Under the status line, one `Notice` at most, of the default variant. Write every date with `formatDate`. `<date>` is the last scan's `finished_at`, or `started_at` without one.
    - When `this_week.status` is not `listed`, and the week shown is the newest (`week_start === weeks[0]`, not null): `There is no list yet for this week, <this_week.week_start>. <reason> Showing the week of <week_start> instead.` The reasons are, for `running`, `The scan is running now.`; for `failed`, `The last scan, on <date>, did not finish. The next one starts on its own.`; for `not_scanned`, `No scan has run yet this week.`; for `nothing_passed`, `The last scan, on <date>, found nothing that passed its checks.`
    - Otherwise, when the last scan failed: `The last scan, on <date>, did not finish. The next one starts on its own.`
  - With no entries, keep `No list yet. The first scan makes one.`
  - Overview, before the entries:
    ```tsx
    <nav className="weekly-overview" aria-label="Publications in this list">
      <ol>
        <li key={entry.id}>
          <span className="weekly-position">{entry.position}</span>
          <Link to={{ search: searchParams.toString(), hash: `entry-${entry.id}` }}>{entry.title_english ?? entry.title}</Link>
          <span className="weekly-overview-stage">{entry.stage}</span>
          <span className="weekly-overview-score">{`Score ${entry.score}`}</span>
        </li>
      </ol>
    </nav>
    ```
  - Each entry is `<article id={`entry-${entry.id}`} tabIndex={-1} className="ts-card weekly-entry">` with these parts, in this order:
    1. The position and title, as now.
    2. `In English: …`, as now.
    3. The `weekly-meta` line, as now but ending with `dateText(entry)`, so a missing date reads `no date found`.
    4. `<p className="weekly-address">{entry.url}</p>`, plain text and not a link, so that copying the entry includes it.
    5. The notes (`ul.weekly-notes`).
    6. `Found through …`, as now.
    7. The facts, always all three. An empty one gives `<dd className="ts-muted">None found on its page</dd>`.
    8. The technology link, the `New` chip and the field chip (`weekly-tech`). The stage chip goes.
    9. `<p className="weekly-stages">` with `Stage in this publication: Trial · Technology's overall stage: Prototype`.
    10. The `weekly-scores` line, as now.
    11. `<ScoreHelp />`.
    12. `<div className="weekly-foot">` with `<CopyButton text={entryText(entry)} label={`Copy for email: ${entry.title_english ?? entry.title}`} />` and the `weekly-msf` line.
  - Remove the footnote under the list; `ScoreHelp` says it.
- steps:
  1. Update the types and the fixtures.
  2. Run `cp docs/design-improvements/references/WeeklyListPage.css frontend/src/pages/WeeklyListPage.css`.
  3. Rewrite `frontend/src/pages/WeeklyListPage.tsx`.
  4. Update the seven existing tests to the new texts, and look for titles inside the `article`, because each title is now in the overview too. Rename "leaves out what the publication does not say" to "says what the publication does not say". The checks of the stage chip, the footnote and the feed counts go, because those texts go. Keep every other check they make.
  5. Add the five new tests.
- test_cases:
  - "says what the publication does not say" (existing, renamed): without an application and a limit, `None found on its page` shows twice; with `published_at: null` the meta line ends `· no date found`.
  - "lists every title with a way to its entry": two entries, ids 42 and 43, one with an English title, at `/?week=2027-01-04`. Within the navigation `Publications in this list` are two links, to `/?week=2027-01-04#entry-42` and `#entry-43`, the English title, the stages and `Score 72`. Each `article` has the matching id.
  - "opens at the entry in the address": the route `/?week=2027-01-04#entry-43` focuses the article `entry-43`.
  - "shows warnings before what is new": with a note, the note comes before the text `What is new` in the article (`compareDocumentPosition`), and the address is there as text, not as a link.
  - "says why this week has no list": `week_start` and `weeks[0]` `2026-12-28`, `this_week` `2027-01-04`. Each of the four reasons gives its exact sentence. With `week_start: "2026-12-21"`, an older week, no such sentence shows. `server log` appears nowhere.
  - "offers the newest list for an unknown week": a 404 for `/api/list?week=2020-01-06` shows the message and a link `Open the newest list` to `/`.
- verify:
  1. `(cd frontend && npx vitest run src/test/weekly-list.test.tsx)` → expect: exit 0, `12 passed`
  2. `cmp docs/design-improvements/references/WeeklyListPage.css frontend/src/pages/WeeklyListPage.css` → expect: exit 0, no output
  3. `(cd frontend && npm test)` → expect: exit 0, no failed tests
  4. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: the technology pages (T8), Sources (T9), `frontend/src/components`

### T8: Find a technology and see where it stands
- depends_on: [T3, T5, T6]
- executor: worker
- spec: outcome
- files: `frontend/src/api/types.ts`, `frontend/src/test/scan-fixtures.ts`, `frontend/src/pages/TechnologiesPage.tsx`, `frontend/src/pages/TechnologyPage.tsx`, `frontend/src/pages/scan-pages.css`, `frontend/src/test/scan-pages.test.tsx`
- read_first: `docs/design-improvements/interfaces.md`
- context:
  - Outcome: a technology is found by typing part of its name or description, and its page opens with the checked publications and their limits.
  - Import, don't redefine: `QueryState`, `usePageTitle`, `countryName`, `formatDate` (`components/common`); `PageHeader` (`components/ui`); `ScoreHelp` (`components/ScoreHelp`); `matchesWords`, `useFilters` (`filters`).
  - Types: `TechnologyPublication` in `frontend/src/api/types.ts:54-66` gains `stage: string | null` and `main_limit: string | null`. Leave the weekly list's types to T7. The item in the fixture `technologyDetail` gets `stage: "Trial"` and `main_limit: "Needs a direct line of sight."`.
  - Technologies page:
    - Page title `Technologies`. While there is no data, show the `PageHeader` and `<QueryState query={query} />`.
    - The subtitle is `<span role="status">`, reading `52 followed`, or `10 of 52 followed` when fewer rows show.
    - Filters, under the header: `<div className="ts-filters">` with a `<div className="ts-field ts-field--search">` holding the label `Find a technology` and `<input id="technologies-q" type="search" className="ts-input">`, and a `<div className="ts-field">` with the existing Field choice. They use the names `q` and `field` with `useFilters()`.
    - A row shows when its field matches and ``matchesWords(q, `${name} ${description ?? ""}`)`` is true. The order stays latest first. With no rows, show `<p className="ts-muted">No technology matches.</p>` in place of the table.
    - The table has classes `ts-table ts-table--stack` and no wrapper. Columns: `Technology`, `Overall stage`, `Field`, `Link to MSF`, `Publications`, `Latest`. The stage cell has class `ts-cell-lead`; the later cells have `data-label` with the column name. The Latest cell has class `scan-date`.
    - Each name links with `state={{ from: location.search }}`, so that the technology's page can link back to the same filters.
  - Technology page:
    - Page title: the technology's name, or `Technology` until there is data.
    - `const back = "/technologies" + (state?.from ?? "")`, from `useLocation().state`. The link above the title reads `Back to technologies`.
    - While there is no data: `<QueryState query={query} notFound={{ message: "Tech Scan does not follow that technology.", to: back, label: "See all technologies" }} />`.
    - The title and its subtitle, the description or `Not described yet`, stay as they are.
    - Facts: `Technology's overall stage: Prototype · Field: Quantum · Link to MSF: Possible`, then `<ScoreHelp />`.
    - A section with `<h2 className="scan-heading">` reading `Checked publications (2)`, then the checked items in `<div className="scan-publications">`, or `<p className="ts-muted">None yet. Only publications chosen for a weekly list are checked.</p>`.
    - When there are unchecked items, a second section headed `Not checked (46)`, with `<p className="ts-muted">The scan has not compared these with their own pages, so read the original before you rely on one.</p>` and then the items.
    - When `publications > items.length`: `Showing 100 of 130: the checked ones, then the latest.`
  - Each publication is an `article`, with class `ts-card scan-publication` when checked and `scan-publication scan-publication--unchecked` when not. In order: the title as an `h3` link and the English title, as now; the meta line, which starts with `<span className="scan-checked">Checked</span>` when checked; the summary, unless it is empty; for checked ones, `<p><strong>Main limit:</strong> …</p>`, with `None found on its page` when it is null; then a line `Stage in this publication: Trial · Score 72 of 100`, without the stage when it is null, ending ` · ` and the link `On the list of 4 Jan 2027` when listed.
  - Keep the meta text (`Example Journal · United Kingdom · 3 Jan 2027`) in an element of its own, so that tests can find it.
  - The list link goes to `` `/?week=${item.listed_week}#entry-${item.id}` ``.
- steps:
  1. Update the types and the fixture.
  2. Run `cp docs/design-improvements/references/scan-pages.css frontend/src/pages/scan-pages.css`.
  3. Rewrite the two pages.
  4. In `frontend/src/test/scan-pages.test.tsx`, update the five tests about technologies to the new texts, columns and links. Keep every other check they make. Leave the two tests about sources alone.
  5. Add the three new tests.
- test_cases:
  - "finds a technology by words in its description": two technologies, one named `Post-quantum cryptography` with the description `Encryption built on maths that quantum computers are not expected to break.` Typing `post-quantum encryption` leaves that row and the subtitle `1 of 2 followed`. Typing `zzz` shows `No technology matches.`
  - "keeps the chosen field on the way back": with `<Routes>` for both pages at `/technologies?field=Quantum`, opening a technology and following `Back to technologies` gives the Field value `Quantum` again.
  - "puts checked publications first, with their limits": one checked item and one unchecked. The headings are `Checked publications (1)` and `Not checked (1)`; the limit shows once; the checked article has `Checked`, `Stage in this publication: Trial` and a list link to `/?week=2027-01-04#entry-42`. The unchecked article has no `Main limit:`.
- verify:
  1. `(cd frontend && npx vitest run src/test/scan-pages.test.tsx)` → expect: exit 0, `10 passed`
  2. `cmp docs/design-improvements/references/scan-pages.css frontend/src/pages/scan-pages.css` → expect: exit 0, no output
  3. `(cd frontend && npm test)` → expect: exit 0, no failed tests
  4. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: `frontend/src/pages/SourcesPage.tsx` (T9), the weekly list (T7)

### T9: Say which sources failed, why, and where
- depends_on: [T3, T5]
- executor: worker
- spec: outcome
- files: `frontend/src/source-errors.ts` (new), `frontend/src/pages/SourcesPage.tsx`, `frontend/src/test/sources.test.tsx` (new), `frontend/src/test/scan-pages.test.tsx`
- read_first: `docs/design-improvements/interfaces.md`
- context:
  - Outcome: Sources explains its statuses first, filters by name, status and country, and gives each failure in plain words.
  - Import, don't redefine: `QueryState`, `usePageTitle`, `countryName`, `formatDate` (`components/common`); `PageHeader` (`components/ui`); `matchesWords`, `useFilters` (`filters`). Keep the import of `./scan-pages.css`; T8 replaces that file, so don't edit it.
  - `frontend/src/source-errors.ts` exports `explainError(error: string): { what: string; wait: string }`. The first rule that matches wins. The scan's real messages look like `HTTP 403 for https://…`, `Blocked by robots.txt: https://…`, `TimeoutError: https://…`, `TypeError: https://…` (no connection) and `No article links found`.

    | Pattern | `what` | `wait` |
    |---|---|---|
    | `/robots\.txt/i` | The site forbids automated reading. | Waiting will not help. |
    | `/HTTP (401\|403\|451)\b/` | The site refused to let the scan in. | Waiting is unlikely to help. |
    | `/HTTP (404\|410)\b/` | The address no longer exists on the site. | Waiting will not help: the address needs changing. |
    | `/HTTP (429\|5\d\d)\b/` | The site was too busy or had a fault of its own. | It may work again at the next scan. |
    | `/time(d )?out/i` | The site did not answer in time. | It may work again at the next scan. |
    | `/^(TypeError\|Error\|AbortError): http\|fetch failed/i` | The site could not be reached. | It may work again at the next scan. |
    | anything else | The site answered, but the scan could not read what it sent. | Waiting is unlikely to help. |

    In the patterns, `\|` stands for a plain `|`.
  - Statuses, in this order, with the meaning shown in the legend and the `d` of a 16 × 16 icon:
    ```ts
    const STATUSES: { code: SourceStatus; name: string; meaning: string; icon: string }[] = [
      { code: "failed", name: "Failed", meaning: "could not be read in the last scan", icon: "M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1ZM5 6.1 6.1 5 8 6.9 9.9 5 11 6.1 9.1 8l1.9 1.9L9.9 11 8 9.1 6.1 11 5 9.9 6.9 8Z" },
      { code: "quiet", name: "Quiet", meaning: "nothing new for 60 days", icon: "M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11ZM7.2 4.5h1.6v3.2l2.2 1.3-.8 1.3-3-1.8Z" },
      { code: "not_read", name: "Not read yet", meaning: "waiting for its first scan", icon: "M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Z" },
      { code: "working", name: "Working", meaning: "read without a problem", icon: "M6.4 12.6 1.9 8.1l1.4-1.4 3.1 3.1 6.3-6.3 1.4 1.4Z" },
    ];
    ```
  - A status is shown as:
    ```tsx
    <span className={`scan-status scan-status--${code}`}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d={icon} fill="currentColor" fillRule="evenodd" />
      </svg>
      {name}
    </span>
    ```
  - Page, in order:
    1. Page title `Sources`. While there is no data, show the `PageHeader` and `<QueryState query={query} />`.
    2. The subtitle, in `<span role="status">`: `134 sources`, or `12 of 134 sources` when fewer rows show, then ` · <n> <name in lower case>` for each status that has shown rows, in the order above. Example: `12 of 134 sources · 1 failed · 11 working`.
    3. `<dl className="scan-legend">` with one `div` per status: the status in the `dt`, the meaning in the `dd`.
    4. `<div className="ts-filters">` with three fields, built as `<div className="ts-field">` (the first also has `ts-field--search`): `Find a source` (`<input id="sources-q" type="search" className="ts-input">`), `Status` (`<select id="sources-status" className="ts-select">`) and `Country` (`<select id="sources-country" className="ts-select">`). Both choices start with `All`, value `""`. Status then lists the four names in the order above, with the codes as values. Countries are those in the data, sorted by name, with the codes as values. The filter names are `q`, `status` and `country`; `q` is matched against the source's name.
    5. The table, or `<p className="ts-muted">No source matches.</p>`.
  - The table has classes `ts-table ts-table--stack` and no wrapper. Columns: `Source`, `Status`, `Type`, `Country`, `Last new item`, `Note`. The status cell has class `ts-cell-lead`; later cells have `data-label` with the column name. The `Last new item` cell has class `scan-date`. A `Note` cell without a note shows `—` and has class `ts-cell-empty`; no other cell has that class. Rows keep the order of the API.
  - Under a failed source's name, in the same `th`: `<div className="scan-reason">` with one `<p>` for each different explanation, reading `<what> <wait>`, then `<details className="ts-help"><summary>Technical detail</summary>` and a `ul` of the raw errors.
- steps:
  1. Create `frontend/src/source-errors.ts`.
  2. Rewrite `frontend/src/pages/SourcesPage.tsx`, and remove the note under the table.
  3. In `frontend/src/test/scan-pages.test.tsx`, update only "lists sources and why one failed" and "counts only what there is to count" to the new texts and column order. Keep every other check they make, including that the raw errors are on the page.
  4. Create `frontend/src/test/sources.test.tsx` with the tests below.
- test_cases: all in `sources.test.tsx`.
  - "explains each kind of failure": one message for each row of the table gives its `what` and `wait`. `Timeout after 30 s for https://a.example` counts as not answering, and `robots.txt forbids https://a.example` as forbidding.
  - "gives each reason once, with the technical detail": a source with three `TimeoutError: https://…` errors shows `The site did not answer in time. It may work again at the next scan.` once, and all three raw errors.
  - "shows the sources of one country": choosing `South Korea` among three sources, two of them `KR` (one failed, one working), gives two rows and `2 of 3 sources · 1 failed · 1 working`.
  - "opens with the status in the address": the route `/sources?status=failed` shows only failed sources, and Status has the value `failed`.
  - "finds a source by name": typing `harb` shows `Harbour Labs` only; `zzz` shows `No source matches.`
  - "says what each status means before the first row": the four meanings are in the page, and `nothing new for 60 days` comes before the table.
- verify:
  1. `(cd frontend && npx vitest run src/test/sources.test.tsx)` → expect: exit 0, `6 passed`
  2. `(cd frontend && npm test)` → expect: exit 0, no failed tests
  3. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: `frontend/src/pages/scan-pages.css`, the tests about technologies, anything in `backend`

### T10: Come back to the same place on the list
- depends_on: [T5, T6, T7]
- executor: worker
- files: `frontend/src/scroll.ts`, `frontend/src/pages/WeeklyListPage.tsx`, `frontend/src/styles.css`, `frontend/src/test/navigation.test.tsx`, `frontend/src/test/weekly-list.test.tsx`
- context:
  - After a reader follows a title, the address ends in `#entry-42`. On Back, Chrome jumps to the element with that `id` instead of restoring the position the reader left. It restores the position when no element has that `id`. So the element's `id` must differ from the address. `useScrollToHash` does the jump itself on a first visit.
  - Selecting an entry with the mouse just after "Copy for email" also copies the word `Copied`.
- steps:
  1. In `frontend/src/scroll.ts`, in `useScrollToHash`, look the element up with ``document.getElementById(`at-${hash.slice(1)}`)``. Extend the comment above the function to:
     ```ts
     /**
      * Opens a page at the element its address names, once `ready` is true: `#entry-42` names the element with id `at-entry-42`.
      * With equal names, the browser would jump to the element on Back instead of restoring the position.
      */
     ```
  2. In `frontend/src/pages/WeeklyListPage.tsx`, change the article's id to ``id={`at-entry-${entry.id}`}``. Leave every address as it is.
  3. In `frontend/src/styles.css`, after the `.ts-copy` rule, add `.ts-copy [role="status"] { user-select: none; }`, written over three lines like the other rules.
  4. In `frontend/src/test/navigation.test.tsx`, give the target of `HookPage` the id `at-target` and look it up by that id. Its link stays `/a#target`.
  5. In `frontend/src/test/weekly-list.test.tsx`, expect the ids `at-entry-42` and `at-entry-43` on the articles, and look up `at-entry-43` in "opens at the entry in the address". The addresses stay as they are.
- test_cases:
  - "opens a page at the element its address names" (existing, `navigation.test.tsx`): unchanged apart from the id. It also checks `document.getElementById("target")` is `null`.
  - "opens at the entry in the address" (existing, `weekly-list.test.tsx`): the route `/?week=2027-01-04#entry-43` focuses the article `at-entry-43`, and `document.getElementById("entry-43")` is `null`.
- verify:
  1. `(cd frontend && npx vitest run src/test/navigation.test.tsx src/test/weekly-list.test.tsx)` → expect: exit 0, `16 passed`
  2. `(cd frontend && npm test)` → expect: exit 0, no failed tests
  3. `(cd frontend && npm run typecheck && npm run lint)` → expect: exit 0
- out_of_scope: storing scroll positions, any change to addresses or links

## End-to-end verification

Run in the integration worktree on `feature/design-improvements` once every task is merged. Every check must pass and every journey be proven before the feature is reported done.

Branch-wide checks, besides Install, Build, Typecheck, Lint and the whole suite from Shared context, which always run:
1. `git grep -nE "feeds_(read|failed)" -- frontend/src backend/src/api` → expect: exit 1, no output
2. `git grep -nE "Check the server log|SgdsAlert" -- frontend/src` → expect: exit 1, no output

User journeys:

### J1: Choose three picks and put them in an email
- proves: G1, the reviewer sees the whole week at once and passes on picks with their links
- start: set up as `docs/design-improvements/e2e.md` says; sign in on port 8791 at 1440 × 900
- do: without scrolling, read the list. Follow title 7. Open "What the score and stages mean" there. Press "Copy for email" on entries 1, 5 and 7, pasting each into a text file. Then select entry 1 from its title to "Link to MSF" with the mouse, copy it and paste it. Scroll on past entry 7, open the technology of an entry that is then in view, and press Back. At 375 × 700, repeat the first copy, follow title 7, scroll on, choose Technologies in the bottom menu, and press Back
- see: all 10 titles with stage and score are in view before any scrolling. "Tech Scan" in the header and the page heading start at the same left edge, and the account reads "reviewer" once. Every link is teal (`#00607A`) and underlined, except those in the menus. Title 7 leads to "City opens robot guide service at metro stations", at the top of the screen, with "State media. Performance claims need a second source" above "What is new" and "None found on its page" beside "Main limit". The help explains movement, and entry 7 is still there. "Copied" shows each time, and each paste holds the title, publisher, date, `https://` address, what is new and main limit, plus the warning for entry 7. The mouse copy includes `https://northfield-university.example/news/1` and not the word `Copied`. Both pages open at their top, and Back returns to the same place on the list each time
- evidence: screenshots of the opening screen, entry 7 with its help open, and the phone; the pasted text

### J2: Say where post-quantum encryption stands
- proves: G2, the two latest checked developments and their limits are known by step 3
- start: set up as `docs/design-improvements/e2e.md` says; sign in on port 8791 at 1440 × 900 and choose Technologies
- do: type "post-quantum encryption" quickly and open the result. Follow the "On the list of" link of the second checked publication, then press Back. Choose "Back to technologies". Clear the search, choose the field "Security and privacy", open a technology, and choose "Back to technologies". Then find "Ceiling sensor spots falls without a camera in 40 rental flats" on the weekly list and open its technology
- see: the search keeps every letter and leaves one row, Post-quantum cryptography, with "1 of 52 followed". Its page shows "Checked publications (2)", both marked "Checked", with both main limits, without scrolling, and "Not checked (46)" with a sentence on what that means. The list link opens the weekly list at "Browser makers set a date to drop old encryption", at the top of the screen. The first way back still has the search; the second has the field, ten rows and "10 of 52 followed". The fall sensor says "Stage in this publication: Trial" and "Technology's overall stage: Prototype" on the list, and the same two names are used on the technology's page. The browser tabs read "Weekly list, <date> · Tech Scan", "Technologies · Tech Scan" and the technology's name
- evidence: screenshots of the search, the technology's page and the entry the link opened

### J3: Check the sources, and carry on when something goes wrong
- proves: G3 and G4, one failure count with plain reasons, and no blank page, dead end or hidden focus
- start: set up as `docs/design-improvements/e2e.md` says; sign in on port 8791. Its Browser table says how to imitate each fault
- do: (a) At 1440 × 900, follow the failed count on the weekly list. Then set Status to All and Country to South Korea. (b) Open Sources and Technologies at 375 and 320 px wide. (c) At 375 px, open the menu with the keyboard and press Escape. At 1440 and 375 px, press Tab from the top of the weekly list, then Tab to the end of Post-quantum cryptography's page and Shift+Tab back. (d) Open the list slowed by 3 seconds, then with the server failing, then unreachable, and press "Try again" once the fault is removed. Open `/?week=2020-01-06`. (e) End the session and open Humanoid robots. Press "Sign in" with both fields empty, then sign in. (f) Open port 8792 and sign in
- see: (a) "5 failed" leads to exactly 5 rows, each saying whether the site refused, did not answer, could not be reached or forbids automated reading, and whether waiting may help, with the raw error under "Technical detail". South Korea reads "12 of 134 sources · 1 failed · 11 working". The meanings of Failed and Quiet are in view when Sources opens, and failed, quiet and working differ in a grey-scale screenshot by their icons. (b) Each status and stage is beside its name, with no sideways scrolling. (c) Escape closes the menu and focus is on its button. "Skip to content" is fully visible when focused, and the focused item is never covered. (d) "Loading…" with bars within 1 second. Then plain words with "Try again", which opens the page; never "Internal Server Error" or "Failed to fetch". The unknown week offers "Open the newest list". (e) "Your session has ended. Sign in to go back to the page you were on.", then "Enter your username" and "Enter your password", then the Humanoid robots page. (f) A notice names this week and the week shown instead, says that the last scan did not finish, and doesn't mention a server log
- evidence: a screenshot for each of (a) to (f), and the grey-scale one

## After merge

1. Push `main`, then run `deploy/deploy.sh` from the repo root. It tests, backs up the database and restores the old version if something fails. Check: the weekly list opens with its overview, and its failed count matches Sources. There is no database migration.

## Execution notes

- T7, T8 and T9 run together and share `frontend/src/api/types.ts`, `frontend/src/test/scan-fixtures.ts` and `frontend/src/test/scan-pages.test.tsx` in pairs, in different places. A rebase conflict only costs a rerun.
- Until T1 and T7 have both landed, the built app doesn't work against its own API. Only the journeys need both.
- The four stylesheets that tasks copy from `docs/design-improvements/references/` were deleted after the merge. They are in git at `d99c663`.
