# Dashboard UI polish plan

- Plan: `ui-polish`
- Base branch: `main`
- Feature branch: `feature/ui-polish`
- Worker model: `opencode-go/deepseek-v4.1-flash`
- Max parallel: `3`

## Goal

The dashboard looks and behaves like one professional product, fixing the findings in
`docs/ui-review/README.md`:

- Every control uses the same font, size and 44 px height; there is one button style; badges, scores and labels look the same on every page.
- Review: a sticky action bar with the AI suggestion and Accept (Enter), the other labels, a reason step that never moves the page, Esc that goes back, notes that survive j/k, a "Saved as X · Undo" toast, visible key hints and a `?` shortcut list.
- Review works on a phone, and phones get bottom navigation.
- Overview, Library, Initiative and Login get the layouts in `docs/ui-polish/design.md`; reviewers can label from the Initiative page.

## Value

- Users: the reviewer (1–2 h a week) labels without scrolling to the buttons, without losing notes, and with an undo they can see; the same work now fits on a phone. Viewers get pages that read at a glance: scores as bars, risk in colour, a table of top picks.
- Business: a dashboard that looks like an SGDS product is easier to show to MSF colleagues and to get adopted.
- Maintainers: one `Button` and a small set of shared display components replace three button styles and per-page markup, so later pages copy one pattern.

Added complexity:

| Item | Who benefits | What changes for them | Without it |
|---|---|---|---|
| `components/ui.tsx` (Button, Kbd, PageHeader, KpiCard, LabelBadge, RiskBadge, AnswerBadge, ScoreBar, ScoreBars) | Reviewer, viewers; maintainers | The same control and badge on every page; pages are built from 9 shared parts | Each page keeps styling its own buttons and badges, and the mixed sizes the review found come back |
| Native `Button` replacing `SgdsButton` in pages | Maintainers; tests | Buttons have a real `button` role and submit forms in tests and browsers alike | In jsdom an `SgdsButton` has no button role and `type="submit"` does not submit (checked during planning), so tests cannot find or press buttons by role |
| Bottom navigation on phones | Reviewer on a phone | Overview, Review and Library are one tap away | The phone shows only the SGDS hamburger menu; `docs/design.md` §6.5 asks for bottom navigation |
| Review toast with Undo | Reviewer | Sees what was saved and undoes it with one click or `u` | A save gives no feedback, and undo stays hidden in the label row |
| Shortcut overlay (`?`) | Reviewer | Learns the keys without leaving the page | The shortcuts exist, but nothing on the page shows them |
| Per-item notes state in Review | Reviewer | A note typed for one item survives j/k | j/k erase the note (finding 2) |
| Labelling on the Initiative page | Reviewer | Can label or relabel an item found in the Library | Labels can only be set from this week's queue |

## Scope

In scope:
- Frontend only: `frontend/src/**` (pages, components, CSS, tests).
- All 7 recommendations in `docs/ui-review/README.md`.

Out of scope:
- Dark theme (`docs/design.md` §6.5); all colours go through SGDS tokens, so it can be added later.
- Backend and API changes: everything uses the existing endpoints in `frontend/src/api/client.ts`.
- New npm dependencies, a charting library, SGDS form components (`SgdsInput`, `SgdsSelect`).
- Updating the walk-through scripts in `docs/ui-review/tools/`.

## Constraints and assumptions

- Pages keep their routes, URL parameters (`?pillar=`, `?q=`, `?sort=`, `?page=` …) and API calls exactly as now.
- Visible strings that tests and users rely on stay the same unless a task says otherwise: "Sign in to Tech Scan", "Week of …", "No scans yet", "Queue n / m", "~n min left", "View only: reviewers label items.", "Nothing to review this week. New items arrive after the next scan.", "All done for this week.", "Machine-written summary, not yet confirmed by a reviewer.", "No initiatives match these filters.", "Clear filters", "Initiative not found.", "Back to Library".
- Labelling from the Initiative page sends no reason code: reasons explain disagreeing with the suggestion during the weekly review.
- In Review, choosing a label when the item has no suggestion saves at once, without a reason step.
- Esc in the reason step now goes back instead of saving; Enter saves without a reason.
- Scores are on a 1–5 scale, and `ScoreBar` uses `max = 5`.
- The SGDS main nav (`SgdsMainnav`, `SgdsMainnavItem`) and the badge, alert, progress bar, status dot and skeleton components stay. Only `SgdsButton` and `SgdsCard` leave page code.

## Shared context

- Stack: React 19.3, react-router-dom 7.18, @tanstack/react-query 5, TypeScript (strict, `noUnusedLocals`), Vite, vitest with jsdom and @testing-library/react + user-event, oxlint, `@govtechsg/sgds-web-component` 3.34.0 (React wrappers from `@govtechsg/sgds-web-component/react`).
- Commands run from the repo root; each one `cd`s into `frontend/` itself, and paths are repo-relative.
- Install: `cd frontend && npm ci`
- Build: `cd frontend && npm run build` (runs `tsc --noEmit` then `vite build`)
- Typecheck: `cd frontend && npm run typecheck`
- Lint: `cd frontend && npm run lint`
- Test, whole suite: `cd frontend && npm test` (39 tests in 6 files pass on `main`)
- Test, one file: `cd frontend && npx vitest run src/test/<file>.test.tsx`
- Conventions:
  - Components are named function exports that return `JSX.Element` with explicit prop types, as in `frontend/src/components/common.tsx:19-27`. Pages are default exports (`frontend/src/pages/LibraryPage.tsx:45`).
  - Each page imports its own CSS file (`import "./LibraryPage.css";`, `frontend/src/pages/LibraryPage.tsx:16`). Page CSS classes are prefixed with the page name (`library-…`, `review-…`); shared classes use `ts-…` and live in `frontend/src/styles.css`.
  - CSS uses only `--sgds-*` and `--ts-*` custom properties, never hex colours. Token list: `docs/ui-polish/design.md#visual-rules`.
  - Tests live in `frontend/src/test/`. They mock `fetch` with `mockApi({ "GET /api/...": json(body) })` and render with `renderWithProviders(ui, { route, path })` from `frontend/src/test/utils.tsx:181-238`. Fixtures: `fixtures.summary()`, `fixtures.detail()` and `fixtures.queue()` in `frontend/src/test/utils.tsx:240-357`; `fixtures.me` is a reviewer and `fixtures.viewer` is a viewer. Model new tests on `frontend/src/test/review.test.tsx:66-93`.
  - Find buttons with `getByRole("button", { name })`; this works only for native `<button>` elements, which is why the plan replaces `SgdsButton`.
- Gotchas:
  - vitest runs with `css: false`: CSS is not applied in tests, so media queries never hide anything. Elements that only phones see (the bottom navigation, for example) are in the DOM during tests too.
  - SGDS React wrappers render custom elements (`sgds-badge`, `sgds-button`, …) whose own text is in the light DOM, so `getByText` finds it and `closest("sgds-badge")` finds the element. Set properties as React props (`variant`, `outlined`), and read them in tests as element properties: `(el as HTMLElement & { variant: string }).variant`.
  - `getByText` matches an element's own text nodes, so a string split across child elements (for example `<kbd>4</kbd> Shortlist`) is not found by `getByText("4 Shortlist")`. Use `getByRole("button", { name: "4 Shortlist" })`, which uses the full accessible name.
  - `frontend/dist/` is a git-ignored build output; never commit it.
  - Don't edit `frontend/src/api/*`, `frontend/src/auth.tsx`, `frontend/src/App.tsx` or `frontend/src/test/utils.tsx`.
- Supporting docs:
  - [design.md](design.md): visual rules, token list and the layout of each page. Read the section for your page.
  - [interfaces.md](interfaces.md): shared components (`ui.tsx`), helpers in `common.tsx`, CSS variables and the Review key table.

## Task overview

| Task | Title | Depends on | Wave | Executor |
|---|---|---|---|---|
| T1 | Add shared UI components and base control styles | - | 1 | worker |
| T2 | Rework the header, add phone navigation and login card | T1 | 2 | worker |
| T3 | Rebuild the Review action bar and shortcuts | T1 | 2 | worker |
| T4 | Polish the Review item, queue panel and phone layout | T1, T3 | 3 | worker |
| T5 | Rebuild the Overview page layout | T1 | 2 | worker |
| T6 | Rebuild the Library filters, table and pagination | T1 | 2 | worker |
| T7 | Rebuild the Initiative page with labelling | T1 | 2 | worker |
| T8 | Fix the Review phone action bar and queue filter width | T3, T4 | 4 | opus |

## Tasks

### T1: Add shared UI components and base control styles
- depends_on: []
- executor: worker
- spec: outcome
- files: `frontend/src/components/ui.tsx` (new), `frontend/src/test/ui.test.tsx` (new), `frontend/src/components/common.tsx`, `frontend/src/styles.css`
- read_first: `docs/ui-polish/interfaces.md`, `docs/ui-polish/design.md#visual-rules`
- context:
  - Outcome: `ui.tsx` exports every component in `interfaces.md#ui-components` with exactly those signatures, markup and class names. `common.tsx` gains the helpers in `interfaces.md#common-helpers`. `styles.css` styles all of it, so a native control and a `Button` are 44 px tall in 16 px body text. No page changes yet, and every existing test still passes.
  - Current `common.tsx`: `PillarBadge`/`PillarBadges` at `frontend/src/components/common.tsx:19-37`, `ScoreSummary` at `:78-89` (leave it; T4 removes it), `LoadingState` at `:91-93`. `capitalise` and `QUOTE_FIELD_NAMES` are copied from `frontend/src/pages/InitiativePage.tsx:19-45`; leave `InitiativePage.tsx` alone (T7 switches it to the shared copies).
  - `ui.tsx` imports `capitalise` from `./common`, `Link` from `react-router-dom`, `SgdsBadge` from `@govtechsg/sgds-web-component/react`, and `Scores` from `../api/types`. `LoadingState` imports `SgdsSkeleton` from `@govtechsg/sgds-web-component/react` (props: `rows: number`, `sheen: boolean`).
  - Keep these `styles.css` rules: `:root` pillar colours, `body`, `:focus-visible`, `.visually-hidden`, the skip link, `.ts-container`, `.ts-muted`, `.ts-section`, `.ts-field`, `.ts-table` and `.ts-chip`. Replace the old `.ts-page-title` rule (`frontend/src/styles.css:50-54`), the old `.ts-cards` rule (`:64-68`) and the old `.ts-input, .ts-select, .ts-textarea` rule (`:76-83`) with the new rules below, so there is one rule per selector. Write colours as the tokens named in `design.md#visual-rules`: surface background = `--sgds-surface-default`, default border = `--sgds-border-color-default`, fixed-light text = `--sgds-color-fixed-light`, primary text = `--sgds-primary-color-default`. Keep `.ts-button-primary` (`:100-108`) as it is; T2 removes it.
  - CSS to add to `styles.css`, with these exact selectors (values follow `design.md#visual-rules`):
    - `--ts-control-height` and `--ts-bottom-nav-height` in `:root`, with the phone override (`interfaces.md#css-tokens`).
    - `button, input, select, textarea { font: inherit; }`
    - `.ts-input, .ts-select`: height `var(--ts-control-height)`, `box-sizing: border-box`, padding `0 12px`, background `var(--sgds-surface-default)`, `color: inherit`, the existing border and radius; `.ts-input { width: 100%; }`. Hover: border `var(--sgds-primary-border-color-default)`. `.ts-textarea`: `min-height: 88px`, padding `8px 12px`, `box-sizing: border-box`, `width: 100%`, same border.
    - `.ts-btn`: `display: inline-flex`, `align-items: center`, `justify-content: center`, `gap: var(--sgds-gap-xs)`, `min-height: var(--ts-control-height)`, padding `0 16px`, `border: 1px solid transparent`, radius `var(--sgds-border-radius-md)`, `font-weight: 600`, `line-height: 1.2`, `cursor: pointer`, `text-decoration: none`, `white-space: nowrap`, `box-sizing: border-box`. `.ts-btn--primary` (primary surface, fixed-light text; hover `--sgds-primary-surface-emphasis`), `.ts-btn--outline` (surface background, default border colour, default text; hover `--sgds-primary-surface-translucent` and primary border), `.ts-btn--ghost` (transparent, primary text; hover translucent). `.ts-btn[aria-pressed="true"]`: translucent background, primary border, primary text. `.ts-btn:disabled`: `opacity: 0.5`, `cursor: not-allowed`.
    - `.ts-kbd` (mono font, `font-size: 0.75rem`, padding `1px 6px`, 1 px default border with a 2 px bottom border, small radius, surface background, subtle text) and `.ts-btn--primary .ts-kbd` (transparent background, `color: inherit`, `border-color: currentColor`).
    - `.ts-page-header` (flex, wrap, `justify-content: space-between`, `align-items: flex-end`, gap md, margin-bottom lg), `.ts-page-title` (`margin: 0`, `font-size: 1.75rem`, `line-height: 1.2`, heading font), `.ts-page-subtitle` (`margin: var(--sgds-gap-xs) 0 0`, subtle), `.ts-page-actions` (flex, wrap, gap sm, `align-items: flex-end`).
    - `.ts-card` (1 px muted border, md radius, surface background, padding md), `.ts-kpi` (flex column, gap xs), `.ts-kpi--link` (`color: inherit`, `text-decoration: none`, hover primary border), `.ts-kpi-title` (0.875rem subtle), `.ts-kpi-value` (heading font, 1.75rem, tabular numbers), `.ts-kpi-meta` (0.875rem muted). Replace `.ts-cards` with `display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--sgds-gap-md);`.
    - `.ts-badges` (`display: inline-flex`, `flex-wrap: wrap`, gap xs, `align-items: center`), `.ts-pillar-badge` (`white-space: nowrap`), and `.ts-chip` gains `font-size: 0.875rem; line-height: 1.5; white-space: nowrap;`.
    - `.ts-scores` (grid, gap sm), `.ts-scores-priority` (`margin: 0`), `.ts-score` (grid `8rem minmax(0, 1fr) 2.5rem`, `align-items: center`, gap sm), `.ts-score-track` (height 8px, `border-radius: 999px`, background `var(--sgds-neutral-surface-muted)`, `overflow: hidden`), `.ts-score-fill` (`display: block`, `height: 100%`, primary surface), `.ts-score-value` (tabular numbers, right-aligned), `.ts-score-reason` (`grid-column: 1 / -1`, `margin: 0`, 0.875rem subtle).
    - `.ts-table th, .ts-table td { padding: 8px 12px; text-align: left; vertical-align: top; }`, `.ts-table thead th` (0.875rem, subtle, `white-space: nowrap`), `.ts-table tbody th[scope="row"] { font-weight: 600; }`, `.ts-num` (`text-align: right`, tabular numbers, `white-space: nowrap`), `.ts-nowrap { white-space: nowrap; }`.
    - `.ts-loading` (`padding-block: var(--sgds-gap-md)`).
    - `@media (max-width: 767px) { .ts-container { padding: var(--sgds-gap-md); } }`
- steps:
  1. Write `frontend/src/components/ui.tsx` exactly to `interfaces.md#ui-components`.
  2. In `frontend/src/components/common.tsx`, add `PILLAR_FULL_NAMES`, `pillarOptionLabel`, `QUOTE_FIELD_NAMES`, `quoteFieldName` and `capitalise`; give `PillarBadge` its `title` and `className` (for a code missing from `PILLAR_FULL_NAMES`, the title is `Pillar ${code}`); wrap `PillarBadges` output in `<span className="ts-badges">`; change `LoadingState` to the skeleton markup (`interfaces.md#common-helpers`).
  3. Add the CSS listed in context to `frontend/src/styles.css`.
  4. Write `frontend/src/test/ui.test.tsx` with the test cases below. Render with `render` from `@testing-library/react`, inside a `MemoryRouter` where a component uses `Link`.
- test_cases:
  - "Button defaults to an outline button of type button": `<Button>Go</Button>` gives `getByRole("button", { name: "Go" })` with `type="button"` and class `ts-btn ts-btn--outline`; `variant="primary"`, `type="submit"` and `className="x"` give `ts-btn ts-btn--primary x` and `type="submit"`.
  - "buttonClass returns the variant classes": `buttonClass()` is `"ts-btn ts-btn--outline"`; `buttonClass("ghost")` is `"ts-btn ts-btn--ghost"`.
  - "Kbd renders a kbd element": `<Kbd>Enter</Kbd>` gives a `kbd` element with class `ts-kbd` and text `Enter`.
  - "PageHeader renders title, subtitle and actions": an h1 named by `title`, a `.ts-page-subtitle` with the subtitle, and the actions inside `.ts-page-actions`; without a subtitle or actions, neither element exists.
  - "KpiCard renders a link, an anchor or a plain card": `to="/review"` gives a link with `href="/review"`; `to="#updates"` gives an `a` with `href="#updates"`; no `to` gives no link; the title, value and meta texts are shown.
  - "LabelBadge shows suggested labels outlined": `code="shortlist" name="Shortlist"` gives an `sgds-badge` with text `Shortlist`, `variant` `success` and `outlined` false; `suggested` gives text `Suggested: Shortlist` and `outlined` true; an unknown code gives variant `neutral`.
  - "RiskBadge colours by level": `low`, `medium`, `high` and `other` give variants `success`, `warning`, `danger` and `neutral`, and the texts `Risk: Low`, `Risk: Medium`, `Risk: High` and `Risk: Other`.
  - "AnswerBadge maps answers": `yes`, `partly`, `no` and `unknown` give `Yes`/success, `Partly`/warning, `No`/danger and `Unknown`/neutral.
  - "ScoreBar sizes the fill and formats the value": value 4 gives `.ts-score-fill` with style width `80%` and `.ts-score-value` text `4`; value 2.5 gives `50%` and `2.5`; `null` gives `0%` and `—`; a `reason` gives a `.ts-score-reason` with that text, and no reason gives no `.ts-score-reason`.
  - "ScoreBars shows priority and five bars in order": `scores={{ relevance: 5, novelty: 4, evidence: 3, maturity: 3, transferability: 4 }}` and `priority={4.25}` give the text `Priority 4.3` in `.ts-scores-priority` and 5 `.ts-score-label` texts in the order Relevance, Novelty, Evidence, Maturity, Transferability; `priority={null}` shows `—`.
  - "PillarBadge keeps its text and adds the full name as a tooltip": `code="B"` gives text `B · Professionals`, `title` `Pillar B: Social service professionals` and class `ts-pillar-badge`; `PillarBadges codes={["A","C"]}` gives 2 badges inside one `.ts-badges`.
  - "helpers format pillar options, quote fields and capitals": `pillarOptionLabel("A", "Families and society")` is `"A · Families and society"`; `quoteFieldName("outcomes_claimed")` is `"Outcomes claimed"` and `quoteFieldName("zzz")` is `"zzz"`; `capitalise("medium")` is `"Medium"` and `capitalise("")` is `""`.
  - "LoadingState shows a skeleton with hidden text": it renders `.ts-loading` with `aria-busy="true"`, the text `Loading`, an `sgds-skeleton`, and no element with role `status`.
- verify:
  1. `cd frontend && npx vitest run src/test/ui.test.tsx` → expect: exit 0, `13 passed`, with the 13 test names above
  2. `cd frontend && npm test` → expect: exit 0, `52 passed` (39 existing + 13 new)
  3. `cd frontend && npm run typecheck && npm run lint` → expect: exit 0, `Found 0 warnings and 0 errors.`
- out_of_scope: page files under `frontend/src/pages/`, `AppShell.tsx`, the `.ts-button-primary` rule, `ScoreSummary`, existing tests.

### T2: Rework the header, add phone navigation and login card
- depends_on: [T1]
- executor: worker
- files: `frontend/src/components/AppShell.tsx`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/pages/LoginPage.css` (new), `frontend/src/styles.css`, `frontend/src/test/shell.test.tsx`
- read_first: `docs/ui-polish/design.md#shell`
- context:
  - T1 provides, in `frontend/src/components/ui.tsx` (import, don't redefine):
    ```tsx
    export type ButtonVariant = "primary" | "outline" | "ghost";
    export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant };
    export function Button(props: ButtonProps): JSX.Element; // native <button>, default type "button", class "ts-btn ts-btn--<variant>"
    ```
    and, in `frontend/src/styles.css`, `--ts-bottom-nav-height` (0px, or 64px below 768px), `.ts-card`, `.ts-input` (44 px, full width) and `.ts-btn`.
  - Current header end slot: `frontend/src/components/AppShell.tsx:36-42`; nav items `:25-35`; `<main>` at `:44-46`.
  - Current login markup: `frontend/src/pages/LoginPage.tsx:45-81`; the submit handler `:26-43` stays as is, apart from the `submitting` flag below.
  - Tests to update: `frontend/src/test/shell.test.tsx:57-70` ("shows navigation and the user") and `:72-93` ("signs out"). Both fail once the bottom navigation adds a second link with each name.
- steps:
  1. In `AppShell.tsx`, replace the end slot with:
     ```tsx
     <div slot="end" className="ts-user-menu">
       <span className="ts-user">
         <span className="ts-user-name">{user?.username}</span>
         <span className="ts-user-role">{user?.role}</span>
       </span>
       <Button variant="ghost" onClick={() => void signOut()}>Sign out</Button>
     </div>
     ```
     and remove the `SgdsButton` import.
  2. In `AppShell.tsx`, compute the active flags once: `const isOverview = pathname === "/"`, `const isReview = pathname === "/review"`, `const isLibrary = pathname === "/library" || pathname.startsWith("/initiatives/")`. Use them for the `SgdsMainnavItem active` props.
  3. In `AppShell.tsx`, give `<main>` the class `ts-container ts-main`, and after `</main>` add:
     ```tsx
     <nav className="ts-bottom-nav" aria-label="Quick navigation">
       <Link to="/" aria-current={isOverview ? "page" : undefined}>Overview</Link>
       <Link to="/review" aria-current={isReview ? "page" : undefined}>{reviewLabel}</Link>
       <Link to="/library" aria-current={isLibrary ? "page" : undefined}>Library</Link>
     </nav>
     ```
  4. In `styles.css`, delete the `.ts-button-primary` rule (`frontend/src/styles.css:100-108`) and add: `.ts-user-menu` (flex, `align-items: center`, gap md); `.ts-user` (flex column, `line-height: 1.2`); `.ts-user-name` (`font-size: 0.875rem`, `font-weight: 600`); `.ts-user-role` (`font-size: 0.75rem`, subtle); `.ts-main` (`padding-bottom: calc(var(--sgds-gap-lg) + var(--ts-bottom-nav-height))`); `.ts-bottom-nav` (`display: none`); and inside `@media (max-width: 767px)`, `.ts-bottom-nav` (`display: flex`, `position: fixed`, `inset: auto 0 0 0`, `height: var(--ts-bottom-nav-height)`, `background: var(--sgds-surface-raised)`, 1 px muted top border, `z-index: 10`). `.ts-bottom-nav a` (`flex: 1`, flex centred, `min-height: 44px`, `font-size: 0.875rem`, `color: var(--sgds-color-subtle)`, `text-decoration: none`, 3 px transparent top border); `.ts-bottom-nav a[aria-current="page"]` (primary text, primary top border, `font-weight: 600`).
  5. In `LoginPage.tsx`, add `const [submitting, setSubmitting] = useState(false);`. Set it to `true` before `signIn` and to `false` in a `finally` block. Render:
     ```tsx
     <main className="login-page">
       <div className="ts-card login-card">
         <h1 className="login-title">Sign in to Tech Scan</h1>
         <p className="login-subtitle">Weekly scan of social-sector technology initiatives</p>
         {error alert as now}
         <form className="login-form" onSubmit={handleSubmit}>
           {the two .ts-field blocks as now}
           <Button type="submit" variant="primary" className="login-submit" disabled={submitting}>Sign in</Button>
         </form>
       </div>
     </main>
     ```
     and import `./LoginPage.css` and `Button` from `../components/ui`.
  6. Write `LoginPage.css`: `.login-page` (`min-height: 100vh`, `display: grid`, `place-items: center`, padding md, `box-sizing: border-box`, `background: var(--sgds-bg-default)`); `.login-card` (`width: 100%`, `max-width: 400px`, `box-sizing: border-box`, `padding: var(--sgds-gap-xl)`); `.login-title` (`margin: 0`, `font-size: 1.5rem`, heading font); `.login-subtitle` (`margin: var(--sgds-gap-xs) 0 var(--sgds-gap-lg)`, subtle); `.login-form` (grid, gap md); `.login-submit` (`width: 100%`).
  7. Update `shell.test.tsx` and add the new test, as listed below.
- test_cases:
  - "shows navigation and the user" (update): `getAllByRole("link", { name: "Review (2)" })` has length 2, and likewise `"Overview"` and `"Library"`; `getByText("kyle")` and `getByText("reviewer")` still pass.
  - "signs out" (update): wait with `findAllByRole("link", { name: "Review (3)" })` instead of `findByRole`; the rest is unchanged, and the `Sign out` click finds the native button through `getByRole("button", { name: "Sign out" })`.
  - "bottom navigation marks the current page" (new): signed in as `fixtures.me`, with `GET /api/review/queue` mocked as `fixtures.queue({ total: 3, done: 1 })`, `GET /api/meta` as `fixtures.meta`, and `GET /api/initiatives` as `{ items: [], total: 0, page: 1, page_size: 25 }`; render `<AppRoutes />` at `/library`. Wait for `await screen.findAllByRole("link", { name: "Review (2)" })`, then, in `within(screen.getByRole("navigation", { name: "Quick navigation" }))`, link `Library` has `aria-current="page"`, link `Review (2)` has `href="/review"` and no `aria-current`.
  - "signs in and returns to the requested page" and "shows an error for a wrong password" stay unchanged and pass; they use `getByRole("button", { name: "Sign in" })`, which now finds the native button.
- verify:
  1. `cd frontend && npx vitest run src/test/shell.test.tsx` → expect: exit 0, `7 passed`
  2. `cd frontend && npm test` → expect: exit 0, 0 failed
  3. `cd frontend && npm run typecheck && npm run lint` → expect: exit 0
  4. `grep -rn "ts-button-primary\|SgdsButton" frontend/src/components/AppShell.tsx frontend/src/pages/LoginPage.tsx frontend/src/styles.css` → expect: no output, exit 1
- out_of_scope: the SGDS mainnav brand and collapse behaviour, `auth.tsx`, `App.tsx`.

### T3: Rebuild the Review action bar and shortcuts
- depends_on: [T1]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/ReviewPage.tsx`, `frontend/src/pages/review/ActionBar.tsx` (new), `frontend/src/pages/review/ActionBar.css` (new), `frontend/src/pages/review/ShortcutHelp.tsx` (new), `frontend/src/pages/review/useReviewKeys.ts`, `frontend/src/pages/review/LabelBar.tsx`, `frontend/src/test/review.test.tsx`
- read_first: `docs/ui-polish/design.md#review-page`, `docs/ui-polish/interfaces.md#review-keys`
- context:
  - Outcome: the old `LabelBar` is deleted (`git rm frontend/src/pages/review/LabelBar.tsx`). For reviewers, `ReviewPage` renders `ActionBar` under `ItemDetail`, inside a `.review-actionbar` element that sticks to the bottom of the viewport. Keys follow `interfaces.md#review-keys` exactly. Notes are kept per item, saves show a toast, and `?` opens `ShortcutHelp`. `ItemDetail.tsx`, `QueueList.tsx` and `ReviewPage.css` are not touched; T4 handles those.
  - T1 provides, in `frontend/src/components/ui.tsx` (import, don't redefine):
    ```tsx
    export function Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "ghost" }): JSX.Element;
    export function Kbd(props: { children: ReactNode }): JSX.Element; // <kbd className="ts-kbd">
    ```
    and, in `frontend/src/styles.css`, `--ts-bottom-nav-height`. From `frontend/src/components/common.tsx`, use `nameFor`, `formatPercent` and `ErrorState`.
  - `ActionBar` contract (in `frontend/src/pages/review/ActionBar.tsx`):
    ```tsx
    export type ActionBarProps = {
      labels: (CodeLabel & { key: string })[];   // meta.labels, keys "1".."5"
      reasonCodes: CodeLabel[];                    // meta.reason_codes, 7 entries
      suggestedLabel: string | null;
      suggestedConfidence: number | null;
      suggestedReason: string | null;
      pendingLabel: string | null;                 // non-null: reason step
      note: string;
      noteOpen: boolean;
      busy: boolean;
      error: unknown;
      noteRef: RefObject<HTMLTextAreaElement | null>;
      onAccept(): void;
      onChooseLabel(code: string): void;
      onChooseReason(code: string | null): void;
      onCancelReason(): void;
      onNoteChange(value: string): void;
      onToggleNote(): void;
      onShowHelp(): void;
    };
    export function ActionBar(props: ActionBarProps): JSX.Element;
    ```
    The root is `<div className="review-actionbar" aria-label="Label this item" role="group">`. When `error` is set, the first child is `<ErrorState error={error} />`. All buttons get `disabled={busy}`.
    - Choose step (`pendingLabel === null`):
      - Suggestion card `<div className="review-suggestion">`. With a suggestion: `<span className="review-suggestion-title">AI suggestion</span>`, `<strong>{name}</strong>`, `<span>{formatPercent(suggestedConfidence)}</span>`, and, when `suggestedReason` is set, `<p className="review-suggestion-reason">{suggestedReason}</p>`; then `<Button variant="primary" onClick={onAccept}>Accept {name} <Kbd>Enter</Kbd></Button>`. With no suggestion: `<span className="review-suggestion-title">No AI suggestion</span>` and no Accept button.
      - `<div className="review-label-group" role="group" aria-label="Other labels">`: one `<Button variant="outline">` per label except the suggested one, with content `<Kbd>{label.key}</Kbd> {label.name}` (accessible name, e.g. `1 Not relevant`).
      - Note: `<Button variant="ghost" onClick={onToggleNote}>{note === "" ? "Add note" : "Edit note"} <Kbd>n</Kbd></Button>`. When `noteOpen || note !== ""`, also `<label htmlFor="review-note">Note (optional)</label><textarea id="review-note" ref={noteRef} className="ts-textarea review-note" value={note} onChange=…/>`.
      - Legend `<p className="review-legend">`: `<Kbd>Enter</Kbd> accept · <Kbd>1</Kbd>–<Kbd>5</Kbd> label · <Kbd>n</Kbd> note · <Kbd>j</Kbd>/<Kbd>k</Kbd> move · <Kbd>o</Kbd> open source · <Kbd>u</Kbd> undo ·`, then `<button type="button" className="review-legend-help" onClick={onShowHelp}><Kbd>?</Kbd> all shortcuts</button>`.
    - Reason step (`pendingLabel !== null`):
      - `<p className="review-reason-title">Why not {suggestedName}?</p>` and `<p className="review-reason-picked">You picked {pendingName}</p>`, where names come from `nameFor(labels, code)`.
      - `<div className="review-reason-group" role="group" aria-label="Reasons">`: one `<Button variant="outline">` per reason code, content `<Kbd>{index + 1}</Kbd> {reason.name}`, calling `onChooseReason(reason.code)`.
      - `<Button variant="primary" onClick={() => onChooseReason(null)}>Save without reason <Kbd>Enter</Kbd></Button>` and `<Button variant="ghost" onClick={onCancelReason}>Back <Kbd>Esc</Kbd></Button>`.
  - `ShortcutHelp` (in `frontend/src/pages/review/ShortcutHelp.tsx`): `export function ShortcutHelp(props: { onClose(): void }): JSX.Element` renders `<div className="review-help-backdrop"><div className="review-help" role="dialog" aria-modal="true" aria-labelledby="review-help-title"><h2 id="review-help-title">Keyboard shortcuts</h2>`, then a `<table className="ts-table">` with one row per key (`Enter` "Accept the AI suggestion", `1–5` "Choose a label", `1–7` "Choose a reason (after picking another label)", `Esc` "Back, or leave the note box", `n` "Add or edit a note", `j / k` "Next / previous item", `o` "Open the first source", `u` or `Ctrl+Z` "Undo the last label", `?` "Show or hide this list"), then `<Button onClick={onClose}>Close</Button>`.
  - `ReviewPage` state changes, applied to `frontend/src/pages/ReviewPage.tsx`:
    - Replace `note: string` (`:21`) with `notes: Record<number, string>`; `note = selectedId === null ? "" : (notes[selectedId] ?? "")`. `selectItem` (`:65-70`) no longer clears notes; it sets `noteOpen` to false. A successful save deletes `notes[id]` for the saved id.
    - Add `noteOpen: boolean`, `helpOpen: boolean`, `busy: boolean` (set alongside `busyRef` in `saveLabel` `:72-108` and `undo` `:110-131`), `toast: { label: string } | null`, and `noteRef = useRef<HTMLTextAreaElement>(null)`.
    - `onToggleNote`: set `noteOpen` to true, then focus the textarea on the next frame (`requestAnimationFrame(() => noteRef.current?.focus())`). If the box is already open and has focus, it does nothing.
    - `chooseLabel` (`:133-140`): if `labelCode === suggestedLabel` or `suggestedLabel === null`, save at once; otherwise set `reasonLabel`. `onCancelReason` sets `reasonLabel` to null.
    - After a successful save: `setToast({ label: nameFor(meta?.labels, label) })`. After an undo: `setToast(null)`. A `useEffect` on `toast` clears it after 6000 ms (clear the timer on change or unmount).
    - `onNoteChange(value)` sets `notes[selectedId] = value`. `ActionBar` gets `suggestedConfidence` and `suggestedReason` from `detailQuery.data` (or `selectedSummary` while the detail loads), the same way `suggestedLabel` is computed at `:60-63`.
    - Toast markup, rendered at the end of the `.review-panel` section while `toast !== null` (after the action bar, or after the "All done" block when the last item was saved): `<div className="review-toast" role="status">Saved as {toast.label} · <Button variant="ghost" onClick={() => void undo()}>Undo</Button> <Kbd>u</Kbd></div>`.
    - The "All done" view (`:230-246`) uses `Button` instead of `SgdsButton`. Remove the `SgdsButton` import.
    - Render `<ShortcutHelp onClose={() => setHelpOpen(false)} />` at the end of `.review-page` while `helpOpen` is true; viewers can open it too.
    - Pass the new handlers to `useReviewKeys` (`:164-180`).
  - `useReviewKeys`: rewrite the body of `handleKeyDown` (`frontend/src/pages/review/useReviewKeys.ts:21-92`) to the key table in `interfaces.md#review-keys`, and extend `ReviewKeyHandlers` to that type. Keep the `latest` ref pattern (`:17-18`) and the single `document` listener.
  - `ActionBar.css`, imported by `ActionBar.tsx`: `.review-actionbar` (`position: sticky`, `bottom: var(--ts-bottom-nav-height)`, `z-index: 5`, `margin-top: var(--sgds-gap-lg)`, `padding: var(--sgds-gap-md)`, `background: var(--sgds-surface-raised)`, 1 px muted top border, `box-shadow: 0 -4px 12px rgb(0 0 0 / 0.06)`, grid gap sm); `.review-suggestion` (flex, wrap, `align-items: center`, gap sm, padding sm, md radius, `background: var(--sgds-primary-surface-translucent)`); `.review-suggestion-title` (0.75rem, `text-transform: uppercase`, `letter-spacing: 0.04em`, subtle); `.review-suggestion-reason` (`flex-basis: 100%`, `margin: 0`, 0.875rem); `.review-label-group, .review-reason-group` (flex, wrap, gap sm); `.review-reason-title` (`margin: 0`, `font-weight: 600`); `.review-reason-picked` (`margin: 0`, subtle); `.review-note` (`min-height: 72px`); `.review-legend` (`margin: 0`, 0.75rem, subtle, flex wrap, gap xs, `align-items: center`); `.review-legend-help` (no border, transparent background, `color: var(--sgds-primary-color-default)`, `cursor: pointer`, `font-size: inherit`, `padding: 0`); `.review-toast` (flex, `align-items: center`, gap sm, `margin-top: var(--sgds-gap-sm)`, `padding: var(--sgds-gap-xs) var(--sgds-gap-md)`, md radius, `background: var(--sgds-surface-raised)`, 1 px `var(--sgds-success-color-default)` border); `.review-help-backdrop` (`position: fixed`, `inset: 0`, `background: rgb(0 0 0 / 0.4)`, grid `place-items: center`, `z-index: 20`); `.review-help` (`background: var(--sgds-surface-default)`, md radius, `padding: var(--sgds-gap-lg)`, `max-width: 520px`, `width: calc(100% - 32px)`, `box-sizing: border-box`).
  - The existing tests that change are in `frontend/src/test/review.test.tsx:66-318`. The `queueOf` and `detailRoutes` helpers (`:13-43`) stay. In the fixtures, item 7 suggests `shortlist` (72%, reason "Strong fit for case management priorities.").
- steps:
  1. Run `git rm frontend/src/pages/review/LabelBar.tsx`.
  2. Write `ActionBar.tsx` and `ActionBar.css` to the contract.
  3. Write `ShortcutHelp.tsx` to the contract.
  4. Rewrite `useReviewKeys.ts` to the key table.
  5. Update `ReviewPage.tsx` to the state changes.
  6. Update and extend `review.test.tsx` as listed below.
- test_cases:
  - "shows progress and the first pending item": unchanged.
  - "Enter accepts the suggestion" (update): wait with `findByRole("button", { name: /Accept Shortlist/ })` instead of `findByText("4 Shortlist")`; after the save, `findByRole("status")` has the text `Saved as Shortlist`.
  - "a matching number key saves at once" (update): wait with `findByRole("button", { name: /Accept File/ })` instead of `findByText("2 File")`.
  - "a different label asks for a reason" (update): wait with `findByRole("button", { name: "1 Not relevant" })`; after `1`, `findByText("Why not Shortlist?")` and `getByText("You picked Not relevant")`; `5` posts `reason_code: "poor_fit_sg"`.
  - "Escape goes back from the reason step" (replaces "Escape saves without a reason"): `1`, then `{Escape}`; "Why not Shortlist?" is gone, button `1 Not relevant` is back, and no POST was made.
  - "Enter saves without a reason" (new): `1`, then `{Enter}`; POST body `{ label: "not_relevant", reason_code: null, note: null }`.
  - "the note is sent" (update): click `getByRole("button", { name: /Add note/ })` first, then type into `getByLabelText("Note (optional)")` as now; click `getByRole("button", { name: /Accept Shortlist/ })`; POST note `"check PDPA"`.
  - "the note is kept when moving between items" (new): click `Add note`, type `abc`, press `{Escape}` (the textarea loses focus), then `j` (heading `Proactive subsidy`) and `k` (heading `AI case-note assistant`); `getByLabelText("Note (optional)")` has value `abc`.
  - "n opens the note box" (new): press `n`; `getByLabelText("Note (optional)")` exists, has focus (use `waitFor`) and value `""`.
  - "j and k move the selection": unchanged, apart from waiting with `findByRole("button", { name: /Accept Shortlist/ })`.
  - "u undoes the last label": same flow, waiting with `findByRole("button", { name: /Accept Shortlist/ })`.
  - "the toast undoes the save" (new): needs `DELETE /api/initiatives/7/label` mocked. `{Enter}`, then click `within(await screen.findByRole("status")).getByRole("button", { name: "Undo" })`; a DELETE to `/api/initiatives/7/label` is made, and heading `AI case-note assistant` is selected again.
  - "? shows the shortcut list" (new): press `?`; `findByRole("dialog", { name: "Keyboard shortcuts" })` exists; `{Escape}` removes it; and `?` then a click on `Close` also removes it.
  - "shows the AI suggestion with its reason" (new): `getByText("Strong fit for case management priorities.")` is inside `.review-suggestion`, which also has the text `72%`.
  - "viewers see a read-only view" (update): `queryByRole("button", { name: /Accept/ })` is null; `queryByLabelText("Note (optional)")` is null; `{Enter}` makes no POST.
  - "empty queue": unchanged.
- verify:
  1. `cd frontend && npx vitest run src/test/review.test.tsx` → expect: exit 0, `16 passed`
  2. `cd frontend && npm test` → expect: exit 0, 0 failed
  3. `cd frontend && npm run typecheck && npm run lint` → expect: exit 0
  4. `test ! -e frontend/src/pages/review/LabelBar.tsx && ! grep -rn "LabelBar\|SgdsButton" frontend/src/pages/ReviewPage.tsx frontend/src/pages/review/` → expect: exit 0, no output
- out_of_scope: `ItemDetail.tsx`, `QueueList.tsx` and `ReviewPage.css` (T4), the API client, the queue ordering logic in `saveLabel`.

### T4: Polish the Review item, queue panel and phone layout
- depends_on: [T1, T3]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/review/ItemDetail.tsx`, `frontend/src/pages/review/QueueList.tsx`, `frontend/src/pages/ReviewPage.css`, `frontend/src/components/common.tsx`, `frontend/src/test/review.test.tsx`
- read_first: `docs/ui-polish/design.md#review-page`
- context:
  - Outcome: the item panel shows a link to the Initiative page, scores as bars, risk as a coloured badge, and evidence grouped by document: one source link per document, then its quotes under readable field names. The queue panel is sticky with its own scroll, and has All/Pending/Done filter buttons and the suggested label and priority on each row. Below 768 px the Review page is one column. `ScoreSummary` is deleted.
  - T1 provides, in `frontend/src/components/ui.tsx` (import, don't redefine): `ScoreBars(props: { scores: Partial<Scores>; priority: number | null; reasons?: … })`, `RiskBadge(props: { level: string })` (text `Risk: Medium`), and `LabelBadge(props: { code: string; name: string; suggested?: boolean })` (text `Suggested: <name>` when suggested). In `frontend/src/components/common.tsx`, it provides `quoteFieldName(key: string): string`, `PillarBadges`, `useMeta()` and `nameFor`.
  - T3 owns `ReviewPage.tsx`, `ActionBar.tsx` and `ActionBar.css`: don't edit them. `ReviewPage.tsx` already renders `<ItemDetail detail={…} meta={meta} />` and `<QueueList items done total minutesLeft selectedId onSelect />`; keep both prop lists unchanged.
  - `ItemDetail.tsx` (`frontend/src/pages/review/ItemDetail.tsx:50-86`):
    - Header row `<div className="review-detail-head">`: the h2 name as now, and `<Link className="review-detail-open" to={`/initiatives/${detail.id}`}>Open initiative page</Link>`.
    - Replace the `review-scores` paragraph with `<ScoreBars scores={detail.scores} priority={detail.priority} />`.
    - Replace the `review-risk` paragraph with `<RiskBadge level={detail.risk_level} />`, inside the `.review-badges` row, when `risk_level !== null`.
    - Evidence: `<h3>Evidence ({detail.evidence.length})</h3>`, then, for the first 3 documents, `<div className="review-source">` with `<a href={url} target="_blank" rel="noopener noreferrer" className="review-source-link">{title ?? url}</a>`, `source_name` (when set) in `<span className="review-source-name">`, then up to 3 of that document's non-empty quotes as `<figure className="review-quote"><blockquote>{quote}</blockquote><figcaption>{quoteFieldName(field)}</figcaption></figure>`. When there are more than 3 documents, add `<p className="review-more">{detail.evidence.length - 3} more on the initiative page</p>`.
    - Delete the `review-suggested` paragraph (`:82-84`); the action bar shows the suggestion now. Keep the timeline line.
  - `QueueList.tsx` (`frontend/src/pages/review/QueueList.tsx:16-50`):
    - Local state `filter: "all" | "pending" | "done"`, default `"all"`. Below the progress text, `<div className="review-filter" role="group" aria-label="Show">` holds three `Button`s (from `../../components/ui`), `All ({items.length})`, `Pending ({pending})` and `Done ({doneCount})`, with `aria-pressed` set on the active one. The counts come from `items[].status`.
    - `<ul className="review-list" aria-label="Queue items">` lists only the items that match the filter.
    - Each row button keeps `className="review-list-item"` and `aria-current`, and contains: `<span className="review-list-position">{position}</span>`, `<span className="review-list-main"><span className="review-list-name">{name}</span><span className="review-list-sub"><PillarBadges codes={pillars} />{suggested label name via nameFor(meta?.labels, suggested_label) when set}<span className="ts-num">{priority?.toFixed(1) ?? "—"}</span></span></span>`, and, when done, `<span className="review-list-done">✓ Done</span>`. `meta` comes from `useMeta()`.
  - `ReviewPage.css` (`frontend/src/pages/ReviewPage.css:1-188`): delete the rules for `.review-note`, `.review-reason*`, `.review-label-buttons`, `.review-risk` and `.review-list-pillars`; keep `.review-actions` (the "All done" block uses it); change the selector `.review-meta-line, .review-suggested, .review-timeline` to `.review-meta-line, .review-timeline`. Add:
    - `.review-queue`: `position: sticky`, `top: var(--sgds-gap-md)`, `max-height: calc(100vh - 2 * var(--sgds-gap-md))`, `overflow-y: auto`.
    - `.review-filter`: flex, gap xs.
    - `.review-list-item`: hover background `var(--sgds-primary-surface-translucent)`; `align-items: flex-start`; `font-size: 0.875rem`.
    - `.review-list-main`: flex column, `flex: 1`, `min-width: 0`.
    - `.review-list-sub`: flex, wrap, gap xs, `align-items: center`, subtle.
    - `.review-list-done`: `color: var(--sgds-success-color-default)`, `white-space: nowrap`.
    - `.review-detail-head`: flex, `justify-content: space-between`, `align-items: baseline`, gap md, wrap.
    - `.review-source`: padding sm, 1 px muted border, sm radius, `margin-block: var(--sgds-gap-sm)`.
    - `.review-source-name`: block, 0.875rem, subtle.
    - `.review-quote`: `margin: var(--sgds-gap-sm) 0 0`.
    - `.review-quote figcaption`: 0.75rem, subtle.
    - `.review-more`: subtle.
    - `.review-all-done .ts-btn`: `margin-top: var(--sgds-gap-sm)`.
    - `@media (max-width: 767px) { .review-split { grid-template-columns: 1fr; } .review-queue { position: static; max-height: 40vh; } }`.
  - In `common.tsx`, delete `ScoreSummary` and the `formatNumber` helper it uses (`frontend/src/components/common.tsx:74-89` before T1; the same names after T1). Remove the `InitiativeSummary` type import if it becomes unused.
- steps:
  1. Update `ItemDetail.tsx` to the contract.
  2. Update `QueueList.tsx` to the contract.
  3. Update `ReviewPage.css` to the contract.
  4. Delete `ScoreSummary` and `formatNumber` from `common.tsx`.
  5. Add the tests below to `review.test.tsx`; existing tests stay as T3 left them.
- test_cases:
  - "groups quotes under one source link per document": detail 7 with `evidence: [{ ...the fixture's evidence item, quotes: { stage: "The pilot started in March", outcomes_claimed: "Cut admin time by a third" } }]` gives exactly one link named `AI case-note assistant pilot`, and the texts `Stage` and `Outcomes claimed` inside `figcaption` elements.
  - "links to the initiative page": link `Open initiative page` has `href="/initiatives/7"`.
  - "shows scores as bars and risk as a badge": detail 7 with `risk_level: "medium"` gives `getByText("Risk: Medium").closest("sgds-badge")` not null, and five `.ts-score` elements.
  - "queue rows show the suggested label and priority": the row button `getByRole("button", { name: /AI case-note assistant/ })` has text content containing `Shortlist` and `4.3`.
  - "queue filter shows pending or done items": with `queueOf(["done", "pending", "pending"])`, clicking `Done (1)` leaves 1 `listitem` in `getByRole("list", { name: "Queue items" })` and gives that button `aria-pressed="true"`; clicking `Pending (2)` leaves 2; clicking `All (3)` leaves 3.
- verify:
  1. `cd frontend && npx vitest run src/test/review.test.tsx` → expect: exit 0, `21 passed`
  2. `cd frontend && npm test` → expect: exit 0, 0 failed
  3. `cd frontend && npm run typecheck && npm run lint` → expect: exit 0
  4. `! grep -rn "ScoreSummary\|review-suggested" frontend/src` → expect: exit 0, no output
- out_of_scope: `ReviewPage.tsx`, `ActionBar.*`, `ShortcutHelp.tsx`, `useReviewKeys.ts`, `InitiativePage.tsx`.

### T5: Rebuild the Overview page layout
- depends_on: [T1]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/OverviewPage.tsx`, `frontend/src/pages/OverviewPage.css`, `frontend/src/components/PillarTrend.tsx`, `frontend/src/test/overview.test.tsx`
- read_first: `docs/ui-polish/design.md#overview`
- context:
  - Outcome: Overview has a `PageHeader` with the week, the pillar filter and a Start review button; a status line for the last scan; four KPI cards with distinct targets; top picks as a table; the updates list; and a full-width stacked bar chart with an axis and a legend. The API call and the `?pillar=` URL handling (`frontend/src/pages/OverviewPage.tsx:18-35`) are unchanged.
  - T1 provides, in `frontend/src/components/ui.tsx` (import, don't redefine): `PageHeader(props: { title; subtitle?; actions?; before? })`, `KpiCard(props: { title: string; value: ReactNode; meta?: ReactNode; to?: string })` (an `a href` when `to` starts with `#`, otherwise a `Link`), and `buttonClass(variant?: "primary" | "outline" | "ghost"): string`. In `frontend/src/components/common.tsx`, it provides `pillarOptionLabel(code, name)`, `PillarBadges`, `countryName`, `formatDate`, `nameFor` and `useMeta`. The `.ts-table`, `.ts-num`, `.ts-card` and `.ts-cards` styles come from `styles.css`.
  - Header: `<PageHeader title="Overview" subtitle={data ? `Week of ${formatDate(data.week_start)}` : undefined} actions={…} />`. The actions are the pillar `.ts-field` (label `Pillar`, `id="overview-pillar"`; options `All pillars`, then one per `meta.data.pillars` entry with the text `pillarOptionLabel(code, name)`) and, when `data.kpis.to_review > 0`, `<Link to="/review" className={buttonClass("primary")}>Start review · {to_review} items · ~{review_minutes_left} min</Link>`.
  - Status line `<p className="overview-status">`, under the header:
    - `last_run === null`: `No scans yet`.
    - `status === "running"`: `Scan running since {formatDate(started_at)}`.
    - Otherwise: `Last scan {formatDate(finished_at ?? started_at)} · {new_documents} new documents · {initiatives_new} new initiatives`.
    - Keep the failed-scan `SgdsAlert` (`frontend/src/pages/OverviewPage.tsx:72-76`) as it is.
  - KPIs `<div className="ts-cards overview-kpis">`: `KpiCard`s titled `New this week` (to `/library?sort=recent`), `Updates` (to `#updates`), `To review` (to `/review`, meta `~{review_minutes_left} min`) and `Shortlisted` (to `/library?label=shortlist`). There is no Last scan card.
  - `<div className="overview-grid">` has two sections:
    - `Top picks this week`: an `<h2>`; the empty text as now; otherwise `<table className="ts-table overview-picks">` with a visually-hidden caption `Top picks this week`, headers `#`, `Initiative`, `Country`, `Pillars`, `Stage` and `Priority` (`className="ts-num"`), and one row per pick: index + 1, `<Link to={`/initiatives/${id}`}>{name}</Link>`, `countryName`, `<PillarBadges>`, the stage name, and the priority `toFixed(1)` or `—` (`ts-num`).
    - `<section id="updates">`: the `Updates on tracked items` list with the same markup as now (`:148-170`).
  - Then `<section className="ts-section overview-trend-section">` with an `<h2>New by pillar (12 weeks)</h2>` and `<PillarTrend weeks={data.new_by_pillar} pillarNames={…} />`, where `pillarNames` is built from `meta.data.pillars`.
  - `PillarTrend` contract (it replaces `frontend/src/components/PillarTrend.tsx:1-61`):
    ```tsx
    export function PillarTrend(props: {
      weeks: Overview["new_by_pillar"];
      pillarNames: Record<string, string>; // { A: "Families and society", ... }
    }): JSX.Element;
    ```
    - One `<svg role="img" aria-label={`New initiatives per week by pillar, ${first} to ${last}`} viewBox="0 0 720 200" className="overview-trend-chart">`. `first` and `last` are `formatDate` of the first and last `week_start`. The plot area is x 40–712 and y 8–176.
    - For week i, the group width is `672 / weeks.length`, the bar width is 60% of it and the bar is centred in the group. The bars stack A (bottom), then B, then C. `yMax = Math.max(1, ...weeks.map(w => w.A + w.B + w.C))`. A segment of count `n` has height `n / yMax * 168`. Render a `<rect data-pillar="A" fill="var(--ts-pillar-a)">` (`-b`, `-c` likewise) only when `n > 0`.
    - The y axis has 3 gridlines with labels at 0, `Math.round(yMax / 2)` and `yMax` (`<line>` with `stroke="var(--sgds-border-color-muted)"`, `<text>` with `font-size="11"`, `fill="var(--sgds-color-subtle)"`, `text-anchor="end"`, x 34).
    - With an empty `weeks` array, render `<p className="ts-muted">No data yet.</p>` instead of the chart, legend and table.
    - The x axis labels every second week (i = 0, 2, 4, …) with `<text>` at y 194, x at the centre of the week's group, `text-anchor="middle"`, `font-size="11"`, `fill="var(--sgds-color-subtle)"`, showing the day and short month (`toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Singapore" })`, e.g. `5 Oct`).
    - After the svg comes `<ul className="overview-legend">`, with one `<li>` per pillar A, B and C: a `<span className="overview-legend-swatch" style={{ background: "var(--ts-pillar-a)" }} />` and the text `{code} · {pillarNames[code] ?? code}`.
    - Then `<table className="visually-hidden">` with the caption `New initiatives per week by pillar`, headers `Week`, `A`, `B` and `C`, and one row per week (`formatDate(week_start)` and the three counts).
  - `OverviewPage.css` replaces the current rules (`frontend/src/pages/OverviewPage.css`):
    - `.overview-status`: `margin: 0 0 var(--sgds-gap-md)`, subtle.
    - `.overview-kpis`: `grid-template-columns: repeat(4, minmax(0, 1fr))`; `repeat(2, …)` at `max-width: 1023px`; `1fr` at `max-width: 479px`.
    - `.overview-grid`: grid `minmax(0, 2fr) minmax(0, 1fr)`, gap lg; `1fr` at `max-width: 1023px`.
    - `.overview-picks a`: `color: inherit`, `font-weight: 600`, `text-decoration: none`; underlined on hover.
    - `.overview-updates`, `.overview-update` and `.overview-update-date`: keep the current rules (`frontend/src/pages/OverviewPage.css:53-71`, minus the `.overview-picks` selectors).
    - `.overview-trend-chart`: `display: block`, `width: 100%`, `height: auto`.
    - `.overview-legend`: flex, gap md, `list-style: none`, `padding: 0`, 0.875rem.
    - `.overview-legend-swatch`: `display: inline-block`, 12 px square, sm radius, `margin-right: var(--sgds-gap-xs)`.
  - Tests that change: `frontend/src/test/overview.test.tsx:75-95` ("shows KPIs and top picks") and `:159-173` ("renders an accessible trend"). The `newByPillar` fixture is at `:8-13`: A = index, B = 12 - index and C = index % 3, for 12 weeks.
- steps:
  1. Rewrite `PillarTrend.tsx` to the contract.
  2. Rewrite the `OverviewPage.tsx` markup to the contract (data loading unchanged; no `SgdsCard`).
  3. Replace `OverviewPage.css`.
  4. Update and extend `overview.test.tsx` as listed below.
- test_cases:
  - "shows KPIs and top picks" (update): `Week of 21 Dec 2026`, `New this week`, `46` and `~5 min` are shown; `FamilyLink: Pilot → Scaled` is still found; the pick link `AI case-note assistant` has `href="/initiatives/7"`, and `within(link.closest("tr"))` shows `United Kingdom`, `B · Professionals`, `Pilot` and `4.3`.
  - "filters by pillar", "reads the pillar from the URL" and "warns when the last scan failed": unchanged and passing.
  - "shows empty states": unchanged (`No scans yet` now comes from the status line).
  - "links the start review button" (new): link `Start review · 34 items · ~5 min` has `href="/review"`; with `kpis.to_review: 0`, no link name starts with `Start review`.
  - "shows the last scan line" (new): the default fixture gives `Last scan 21 Dec 2026 · 10 new documents · 2 new initiatives`.
  - "updates card links to the updates section" (new): `getByRole("link", { name: /^Updates/ })` has `href="#updates"` and text containing `9`, and an element with `id="updates"` exists.
  - "renders a stacked trend chart" (replaces "renders an accessible trend"): `findByRole("img", { name: /New initiatives per week by pillar/ })` is an `svg`; `svg.querySelectorAll('rect[data-pillar="A"]')` has length 11 (week 0 has A = 0); the first has `fill` `var(--ts-pillar-a)`; `rect[data-pillar="B"]` has length 12; the text `A · Families and society` is shown; the visually-hidden table has 12 body rows.
- verify:
  1. `cd frontend && npx vitest run src/test/overview.test.tsx` → expect: exit 0, `9 passed`
  2. `cd frontend && npm test` → expect: exit 0, 0 failed
  3. `cd frontend && npm run typecheck && npm run lint` → expect: exit 0
  4. `! grep -n "SgdsCard\|overview-kpi-value\|Last scan</span>" frontend/src/pages/OverviewPage.tsx` → expect: exit 0, no output
- out_of_scope: the `/api/overview` call and its query key, `AppShell.tsx`.

### T6: Rebuild the Library filters, table and pagination
- depends_on: [T1]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/LibraryPage.tsx`, `frontend/src/pages/LibraryPage.css`, `frontend/src/test/library.test.tsx`
- read_first: `docs/ui-polish/design.md#library`
- context:
  - Outcome: Library has a full-width search, a compact filter row, active filters as removable chips with Clear all, a result count with the sort on the right, clickable rows with hover, sortable headers, right-aligned priority, dates on one line, and numbered pagination. URL handling (`frontend/src/pages/LibraryPage.tsx:46-106`) and the API call stay as they are.
  - T1 provides, in `frontend/src/components/ui.tsx` (import, don't redefine): `PageHeader`, `Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "ghost" })` and `LabelBadge(props: { code: string; name: string; suggested?: boolean })`. In `frontend/src/components/common.tsx`, it provides `pillarOptionLabel(code, name)`, `PillarBadges`, `countryName`, `formatDate`, `nameFor`, `useMeta`, `LoadingState` and `ErrorState`. `styles.css` provides `.ts-table`, `.ts-num`, `.ts-nowrap`, `.ts-input`, `.ts-select` and `.ts-chip`.
  - Layout, top to bottom:
    1. `<PageHeader title="Library" />`.
    2. `<div className="library-search ts-field">`, holding the `Search` label and `<input id="library-search" type="search" className="ts-input" placeholder="Name, organisation or summary">` (behaviour as now, `:71-87`).
    3. `<details className="library-filters-panel" open={filtersOpen} onToggle={(e) => setFiltersOpen(e.currentTarget.open)}>`, with `<summary>Filters{activeCount > 0 ? ` (${activeCount})` : ""}</summary>` and then `<div className="library-filters">` holding the five selects `Pillar`, `Country`, `Stage`, `Technology` and `Label`, with the same ids, labels and values as now (`:131-211`). Pillar options read `pillarOptionLabel(code, name)`. `activeCount` is the number of set values among `q`, `pillar`, `country`, `stage`, `tech` and `label`. `filtersOpen` starts as `!(typeof window.matchMedia === "function" && window.matchMedia("(max-width: 767px)").matches)`.
    4. When any of `q`, `pillar`, `country`, `stage`, `tech` or `label` is set: `<div className="library-active" aria-label="Active filters">` with one `<button type="button" className="ts-chip library-chip" aria-label={`Remove filter ${text}`}>{text} ×</button>` per active filter, then `<Button variant="ghost" onClick={clearFilters}>Clear all</Button>`. The `text` values are `Search: {q}`, `Pillar: {pillarOptionLabel}`, `Country: {countryName}`, `Stage: {stage name}`, `Technology: {tech name}` and `Label: {label name, or "Unlabelled"}`. A chip click calls `updateFilter(key, "")`.
    5. `<div className="library-resultbar">`: `<p className="library-count">{total} initiatives</p>` (`1 initiative` when total is 1) on the left; the `Sort by` field (`id="library-sort"`, same options) on the right.
    6. The table, as now (`:241-275`), with these changes:
       - Each `<tr className="library-row" onClick={() => navigate(`/initiatives/${item.id}`)}>` (`navigate` from `useNavigate()`); the name `Link` stays.
       - Priority `<td className="ts-num">`, header `<th scope="col" className="ts-num">`.
       - First seen `<td className="ts-nowrap">`.
       - The label cell uses `LabelBadge`: the label when set; otherwise `suggested` for `suggested_label`; otherwise `—`.
       - Sortable headers: Name (`sort=name`, `aria-sort="ascending"` when active), Priority (`sort=priority`, `"descending"`) and First seen (`sort=recent`, `"descending"`). Each header holds `<button type="button" className="library-sort-button" onClick={() => updateFilter("sort", value)}>{title}</button>`; the other headers have no `aria-sort`.
    7. `<nav className="library-pagination" aria-label="Pages">`: `Showing a–b of n` as now; then `Button` Previous (`disabled` on page 1); one `Button` per `pageItems(page, totalPages)` entry (a number gives a button with that number, with `aria-current="page"` and `variant="primary"` on the current page; `"gap"` gives `<span className="library-gap">…</span>`); then `Button` Next (`disabled` on the last page). `totalPages = Math.max(1, Math.ceil(total / page_size))`.
  - Export from `LibraryPage.tsx`:
    ```ts
    /** Page buttons to show: all pages when totalPages <= 7, else 1, last, and current ±1, with "gap" between runs. */
    export function pageItems(current: number, totalPages: number): (number | "gap")[];
    // pageItems(1, 3)   → [1, 2, 3]
    // pageItems(5, 10)  → [1, "gap", 4, 5, 6, "gap", 10]
    // pageItems(1, 10)  → [1, 2, "gap", 10]
    // pageItems(10, 10) → [1, "gap", 9, 10]
    // pageItems(3, 10)  → [1, 2, 3, 4, "gap", 10]
    ```
  - The empty state keeps `No initiatives match these filters.` and a `Button` `Clear filters` (`:232-238`). Remove the `SgdsButton` import.
  - `LibraryPage.css` replaces the current rules (`frontend/src/pages/LibraryPage.css:1-46`):
    - Keep `.library-table-wrap` and `.library-empty` (`frontend/src/pages/LibraryPage.css:12-14`, `:41-46`); drop the `.library-table-wrap .ts-table th, td` padding rule (T1's `.ts-table` covers it).
    - `.library-search`: `margin-bottom: var(--sgds-gap-md)`.
    - `.library-filters`: flex, wrap, gap md, `align-items: flex-end`; `.library-filters .ts-field`: `flex: 1 1 160px`, `max-width: 240px`.
    - `.library-filters-panel summary`: `display: none`.
    - `.library-active`: flex, wrap, gap sm, `align-items: center`, `margin-block: var(--sgds-gap-md)`.
    - `.library-chip`: `cursor: pointer`, surface background, `min-height: 32px`; hover primary border.
    - `.library-resultbar`: flex, `justify-content: space-between`, `align-items: flex-end`, gap md, `margin-block: var(--sgds-gap-md)`.
    - `.library-count`: `margin: 0`, `font-weight: 600`.
    - `.library-row`: `cursor: pointer`; hover background `var(--sgds-primary-surface-translucent)`.
    - `.library-sort-button`: no border, transparent background, `font: inherit`, `color: inherit`, `cursor: pointer`, `padding: 0`.
    - `th[aria-sort] .library-sort-button`: primary text.
    - `.library-pagination`: flex, wrap, `justify-content: space-between`, `align-items: center`, gap sm, `margin-top: var(--sgds-gap-md)`; its buttons have `min-width: 44px`.
    - `@media (max-width: 767px)`: `.library-filters-panel summary { display: list-item; cursor: pointer; min-height: 44px; font-weight: 600; }` and `.library-filters .ts-field { max-width: none; flex-basis: 100%; }`.
  - Tests that change: "paginates" (`frontend/src/test/library.test.tsx:140-163`), whose `Previous` is now a native button.
- steps:
  1. Add `pageItems` to `LibraryPage.tsx`.
  2. Rewrite the `LibraryPage.tsx` markup to the contract.
  3. Replace `LibraryPage.css`.
  4. Update and extend `library.test.tsx` as listed below.
- test_cases:
  - "renders rows" (update): as now, plus the priority cell `4.3` has class `ts-num`; `Suggested: Shortlist` is still found by text.
  - "reads filters from the URL", "search updates the URL after typing stops", "changing a filter resets the page" and "empty state clears filters": unchanged and passing.
  - "paginates" (update): `Showing 1–25 of 60`; `getByRole("button", { name: "Previous" })` is disabled; button `1` has `aria-current="page"`; buttons `2` and `3` exist; clicking `Next` requests `page=2` and shows `Showing 26–50 of 60`; then clicking button `3` requests `page=3`.
  - "shows active filters as removable chips" (new): route `/library?pillar=B&stage=pilot` gives buttons `Remove filter Pillar: B · Social service professionals` and `Remove filter Stage: Pilot` and a `Clear all` button; clicking the pillar chip makes a request containing `stage=pilot` and not `pillar=`.
  - "sorts from the column headers" (new): at `/library`, the `Priority` header `th` has `aria-sort="descending"`; clicking the header button `Name` makes a request with `sort=name`, after which the `Name` `th` has `aria-sort="ascending"`.
  - "clicking a row opens the initiative" (new): render `<Routes><Route path="/library" element={<LibraryPage />} /><Route path="/initiatives/:id" element={<p>Initiative page</p>} /></Routes>` with `renderWithProviders(ui, { route: "/library" })` (no `path` option); clicking the `United Kingdom` cell shows `Initiative page`.
  - "pageItems windows long page lists" (new): the five examples in the contract.
- verify:
  1. `cd frontend && npx vitest run src/test/library.test.tsx` → expect: exit 0, `10 passed`
  2. `cd frontend && npm test` → expect: exit 0, 0 failed
  3. `cd frontend && npm run typecheck && npm run lint` → expect: exit 0
  4. `! grep -n "SgdsButton" frontend/src/pages/LibraryPage.tsx` → expect: exit 0, no output
- out_of_scope: the `/api/initiatives` query parameters, `api/client.ts`, server-side sorting.

### T7: Rebuild the Initiative page with labelling
- depends_on: [T1]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/InitiativePage.tsx`, `frontend/src/pages/InitiativePage.css`, `frontend/src/test/initiative.test.tsx`
- read_first: `docs/ui-polish/design.md#initiative-page`
- context:
  - Outcome: the Initiative page has a breadcrumb; a main column (summary, risk, checklist, evidence) and a 320 px side column (label card with label buttons for reviewers, scores, details, timeline); checklist answers as coloured badges; and padded tables. Reviewers can set and undo a label here. The loading, error and not-found branches (`frontend/src/pages/InitiativePage.tsx:62-102`) stay.
  - T1 provides, in `frontend/src/components/ui.tsx` (import, don't redefine): `PageHeader(props: { title; subtitle?; actions?; before? })`; `Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "ghost" })`; `LabelBadge(props: { code: string; name: string; suggested?: boolean })`; `RiskBadge(props: { level: string })`, with text `Risk: Medium`; `AnswerBadge(props: { answer: "yes" | "partly" | "no" | "unknown" })`; and `ScoreBars(props: { scores: Partial<Scores>; priority: number | null; reasons?: Partial<Record<keyof Scores, string>> })`, which renders `.ts-score` rows with `.ts-score-label`, `.ts-score-value` and `.ts-score-reason`. In `frontend/src/components/common.tsx`, it provides `quoteFieldName(key)`, `capitalise(value)`, `PillarBadges`, `countryName`, `formatDate`, `formatPercent`, `nameFor` and `useMeta`. Delete the local `QUOTE_FIELD_NAMES`, `CHECKLIST_ANSWERS` and `capitalise` (`:19-45`); use `quoteFieldName` and `AnswerBadge` instead. Import `capitalise` only if the page still calls it (with `RiskBadge` it does not; an unused import fails `noUnusedLocals`).
  - API (in `frontend/src/api/client.ts`, unchanged): `api.label(id, { label, reason_code: null, note: null }): Promise<InitiativeSummary>` and `api.undoLabel(id): Promise<InitiativeSummary>`. The current user comes from `useAuth()` (`frontend/src/auth.tsx:57-61`): `isReviewer`. After either call succeeds, `queryClient.invalidateQueries` with the keys `["initiative", id]`, `["queue"]`, `["overview"]` and `["initiatives"]`. Keep a `busy` state that disables the label buttons while a call is in flight, and show `<ErrorState error={…} />` in the label card if a call fails.
  - Layout:
    - `<PageHeader before={breadcrumb} title={data.name} subtitle={headerParts.join(" · ")} />`, where the breadcrumb is `<nav aria-label="Breadcrumb" className="initiative-breadcrumb"><ol><li><Link to="/library">Library</Link></li><li aria-current="page">{data.name}</li></ol></nav>`. Below the header come the pillar badges and chips, as now (`:161-174`).
    - `<div className="initiative-layout">` holds `<div className="initiative-main">` and `<aside className="initiative-side" aria-label="Initiative facts">`.
    - Main: the Summary section (as now, `:195-212`); Risk (`<RiskBadge level={…} />` when `risk_level` is set, then the reasons list and risk chips as now); Transferability checklist (table as now, but the answer cell is `<AnswerBadge answer={entry.answer} />`); Evidence (as now, `:304-356`, with `quoteFieldName(key)` for the quote footer).
    - Side, in order: the label card `<section className="ts-card initiative-label-card" aria-labelledby="initiative-label-title">` (below), then Scores `<section className="ts-card"><h2>Scores</h2><ScoreBars scores={data.scores} priority={data.priority} reasons={data.score_reasons} /></section>`, then Details (the `<dl>` as now, inside a `ts-card`), then Timeline (as now, inside a `ts-card`).
    - The label card contains `<h2 id="initiative-label-title">Label</h2>` and then:
      - Labelled: `<p className="initiative-label-current">Current label: <LabelBadge code={data.label} name={nameFor(metaData.labels, data.label)} /></p>`.
      - Unlabelled: `<p className="initiative-label-current">Not labelled yet</p>`, then `<p className="initiative-machine-note">Machine-written summary, not yet confirmed by a reviewer.</p>`, then, when there is a suggestion, the same `Suggested: … (72%) — reason` paragraph as now (`:182-187`).
      - Reviewers only: `<div className="initiative-label-buttons" role="group" aria-label="Set label">` with one `<Button variant="outline" aria-pressed={data.label === code}>{name}</Button>` per `metaData.labels` entry, plus, when `data.labels.length > 0`, `<Button variant="ghost">Undo last label</Button>`.
      - Label history: when `data.labels.length > 0`, `<h3>History</h3>` and the list as now (`:374-394`).
    - The Scores table, the separate "Label history" section and the old `initiative-label-block` are gone.
  - `InitiativePage.css` replaces the current rules (`frontend/src/pages/InitiativePage.css:1-112`):
    - `.initiative-breadcrumb ol`: flex, gap xs, `list-style: none`, `padding: 0`, `margin: 0 0 var(--sgds-gap-xs)`, 0.875rem.
    - `.initiative-breadcrumb li + li::before`: `content: "›"`, `margin-right: var(--sgds-gap-xs)`, subtle.
    - `.initiative-layout`: grid `minmax(0, 1fr) 320px`, gap lg, `align-items: start`; `1fr` at `max-width: 1023px`.
    - `.initiative-side`: grid, gap md.
    - `.initiative-side h2`: `font-size: 1.125rem`, `margin: 0 0 var(--sgds-gap-sm)`.
    - `.initiative-label-buttons`: flex, wrap, gap xs.
    - `.initiative-label-current`: flex, gap xs, `align-items: center`.
    - Keep the current rules for badges, chips, details, the evidence list, quotes, the timeline and the label history (`:5-22`, `:39-112`), minus `.initiative-label-block`; also keep `.initiative-machine-note` (`:35-37`).
  - The `.ts-table` cell padding and left alignment come from T1's `styles.css`; add no table padding here.
  - Tests that change: "renders the header and scores" (`frontend/src/test/initiative.test.tsx:28-48`) and "marks machine-written text when unlabelled" (`:66-92`). The mocks use `fixtures.me`, a reviewer.
- steps:
  1. Rewrite the `InitiativePage.tsx` markup and add the labelling to the contract.
  2. Replace `InitiativePage.css`.
  3. Update and extend `initiative.test.tsx` as listed below.
- test_cases:
  - "renders the header and scores" (update): the h1 and the meta line `United Kingdom · Leeds City Council · Pilot` as now; `getByText("Relevance").closest(".ts-score")` has text content containing `5` and `Fits a priority workforce area.`.
  - "shows evidence quotes and the snapshot link", "renders the timeline and label history", "hides empty sections" and "shows not found": unchanged and passing.
  - "marks machine-written text when unlabelled" (update): the machine note and the `Suggested: Shortlist (72%) — Strong fit for case management priorities.` text as now. For the labelled render (`label: "file"`), `within(await screen.findByText("Current label:")).getByText("File")` is found, and neither the machine note nor any `/Suggested:/` text is shown.
  - "reviewer sets a label" (new): with `POST /api/initiatives/7/label` mocked to `fixtures.summary({ id: 7, label: "shortlist" })`, clicking `within(getByRole("group", { name: "Set label" })).getByRole("button", { name: "Shortlist" })` posts `{ label: "shortlist", reason_code: null, note: null }` to `/api/initiatives/7/label`.
  - "viewer sees no label buttons" (new): `GET /api/auth/me` mocked to `fixtures.viewer`; once the h1 is shown, `queryByRole("group", { name: "Set label" })` is null.
  - "undoes the last label" (new): detail with `label: "file"` and one `labels` entry, and `DELETE /api/initiatives/7/label` mocked to `fixtures.summary({ id: 7, label: null })`; clicking `Undo last label` sends a DELETE to `/api/initiatives/7/label`. The button `File` in the `Set label` group has `aria-pressed="true"`.
  - "breadcrumb links back to Library" (new): `within(getByRole("navigation", { name: "Breadcrumb" })).getByRole("link", { name: "Library" })` has `href="/library"`.
  - "checklist answers are badges" (new): `checklist: [{ item: "population_scale", answer: "partly", note: "Smaller cities only" }]` gives `getByText("Partly").closest("sgds-badge")` not null and the row heading `Population and scale fit`.
- verify:
  1. `cd frontend && npx vitest run src/test/initiative.test.tsx` → expect: exit 0, `11 passed`
  2. `cd frontend && npm test` → expect: exit 0, 0 failed
  3. `cd frontend && npm run typecheck && npm run lint` → expect: exit 0
  4. `! grep -n "const QUOTE_FIELD_NAMES\|const CHECKLIST_ANSWERS\|function capitalise\|initiative-label-block" frontend/src/pages/InitiativePage.tsx` → expect: exit 0, no output
- out_of_scope: `api/client.ts`, the label API, reason codes on this page.

### T8: Fix the Review phone action bar and queue filter width
- depends_on: [T3, T4]
- executor: opus
- files: `frontend/src/pages/review/ActionBar.css`, `frontend/src/pages/ReviewPage.css`
- read_first: `docs/ui-polish/design.md#review-page`
- context:
  - Added after the E2E walk-through. At 390 × 844 the action bar is about 500 px tall and sticky above the bottom navigation, so it covers the item's meta line, scores and summary. At 1440 × 900 the queue's three filter buttons are wider than the 320 px queue panel and "Done" is cut off.
  - Outcome: on phones the action bar sits in the page flow after the summary, so the item text stays readable; the key legend is hidden there, because phones have no keyboard. On every width, the three queue filter buttons fit inside the queue panel.
  - CSS only. jsdom runs with `css: false`, so no unit test can see this; the check is the walk-through screenshots.
- steps:
  1. `ActionBar.css`: add `@media (max-width: 767px) { .review-actionbar { position: static; box-shadow: none; } .review-legend { display: none; } }`.
  2. `ReviewPage.css`: `.review-filter` gets `flex-wrap: wrap`; add `.review-filter .ts-btn { flex: 1 1 auto; padding: 0 8px; font-size: 0.875rem; }`.
- test_cases:
  - none: CSS only; the existing suite must still pass.
- verify:
  1. `cd frontend && npm test` → expect: exit 0, `76 passed`
  2. `cd frontend && npm run build` → expect: exit 0, `✓ built in`
  3. `cd frontend && npm run lint` → expect: exit 0
- out_of_scope: every `.tsx` file.

## End-to-end verification

Run in the integration worktree on `feature/ui-polish` once every task is merged. Every step must pass before
the feature is reported done.

Branch-wide checks:
1. `cd frontend && npm ci` → expect: exit 0
2. `cd frontend && npm run build` → expect: exit 0, `✓ built in`
3. `cd frontend && npm run typecheck` → expect: exit 0
4. `cd frontend && npm run lint` → expect: exit 0, `Found 0 warnings and 0 errors.`
5. `cd frontend && npm test` → expect: exit 0, `76 passed` (ui 13, shell 7, client 5, review 21, overview 9, library 10, initiative 11)
6. `cd backend && npm test` → expect: exit 0, `160 passed` (untouched)
7. `git log --format=%s main..feature/ui-polish` → expect: one `T<n>: <title>` line per task (T1–T7), nothing else except plan updates

Feature scenarios:
1. No SGDS buttons or old styles left in page code: `grep -rn "SgdsButton\|SgdsCard\|ts-button-primary\|LabelBar" frontend/src` → expect: no output, exit 1.
2. The Review flow across T3 and T4: `cd frontend && npx vitest run src/test/review.test.tsx` → expect: `21 passed`.

Manual or service-dependent checks (the walk-through in `docs/ui-review/README.md#how-it-was-tested`):
1. Seed and serve: `W=$(mktemp -d); cd backend && node ../docs/ui-review/tools/seed-fake.ts $W/fake.db && (cd ../frontend && npm run build) && TECHSCAN_DATA_DIR=$W/data TECHSCAN_DATABASE_PATH=$W/fake.db node src/cli.ts serve --port 8765 --no-scheduler &`, then `mkdir -p $W/shots && node ../docs/ui-review/tools/cdp.mjs $W $PWD/../docs/ui-review/tools/steps1.mjs` → expect: screenshots in `$W/shots`.
2. Look at the screenshots against `docs/ui-polish/design.md`: on Login, a centred card; in the header, the name over the role; on Overview, 4 KPI cards, a Start review button, a table of top picks and a full-width chart; on Library, a full-width search, chips and page numbers; on Initiative, two columns.
3. At 1440 × 900 on `/review`, the action bar is visible without scrolling; pressing `1` swaps the bar to "Why not …?" without moving the item text; Esc goes back; `?` opens the shortcut list.
4. At 390 × 844, `/review` is one column with readable item text, and the bottom navigation shows three links.
5. Stop the server (`kill %1`).

## Execution notes

- The frontend suite takes about 3 s; the backend suite is unaffected but runs in the E2E check.
- T3 and T4 both edit `review.test.tsx`; T4 depends on T3, so they never run in parallel.
- Wave 2 has five tasks (T2, T3, T5, T6, T7) with no files in common; with max parallel 3, they run in two batches.
- `docs/ui-review/tools/steps2.mjs` uses the old Review selectors and may fail after T3; it is not part of the E2E check.
