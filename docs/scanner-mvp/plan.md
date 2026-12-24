# Tech Scan MVP plan

- Plan: `scanner-mvp`
- Base branch: `main`
- Feature branch: `feature/scanner-mvp`
- Worker model: `opencode-go/deepseek-v4.1-flash`
- Max parallel: `3`

## Goal

A first working version of the scanner described in `docs/design.md`, running on the user's own machine:

- `techscan run` (or the built-in daily schedule) collects pages from 28 seed feeds and 30 search queries.
  DeepSeek extracts quote-backed facts from each page, the facts are grouped into initiatives, and each
  initiative gets scores and a suggested label. A weekly review queue of about 35 items is built.
- `techscan serve` serves an SGDS-styled dashboard. The user signs in and sees the Overview. They label the
  week's queue from the keyboard in Review, search and filter every initiative in Library, and open an
  Initiative page with its evidence quotes, snapshot links, scores and timeline.
- Team members sign in as viewers and can read everything but not label.
- Every label is stored with the suggestion it agreed or disagreed with, ready for the learning loops in
  later plans.

## Value

- Users: the user reviews a ranked list of about 35 items a week instead of searching sites by hand. Most
  items take one key press. Every claim links to its source quote, so trusting an item takes seconds.
- Business: MSF gets a repeatable, documented way to spot technology worth trialling, across all three
  pillars and beyond English sources. It runs on free data and costs only DeepSeek tokens.
- Operations: one Node.js process and one data folder (`~/.local/share/techscan`); nothing to install beyond
  Node. A missed day catches up by itself.
- Maintainers: one language (TypeScript) and one toolchain (Node, npm, Vitest, oxlint) for backend and
  dashboard; typed contracts (`interfaces.md`) and an offline test suite with fake LLM, fetch and embedder.
  Later plans (review loop, self-improvement) build on stored labels, prompt versions and LLM call records.

Added complexity:

| Item | Who benefits | What changes for them | Without it |
|---|---|---|---|
| Node.js package `techscan` in `backend/` (Fastify, drizzle-orm, openai, Readability, rss-parser, unpdf, zod) | the user | the whole scan runs from one command and one server | no scanner |
| TypeScript for the backend as well as the dashboard | the user (who asked for it); maintainers | one language, one test runner and one linter across the repo; API types written once in the same language | two languages and toolchains to keep working |
| SQLite file in WAL mode through drizzle-orm, with generated SQL migrations | the user; maintainers | no database server to install; backup is copying one folder; later plans change the schema with a reviewed migration | needs Docker or system PostgreSQL, which this machine lacks; schema changes by hand |
| DeepSeek adapter (`llm.ts`) with `FakeLLM` | the user; maintainers | extraction, merge and scoring use one client with tokens recorded; tests run offline | LLM calls scattered across modules; no cost records; tests would need the network |
| Transformers.js with a 283 MB quantised multilingual model | the user | articles about the same programme merge into one initiative, across languages; items already in Singapore are marked | the queue fills with duplicates and with things Singapore already runs |
| fuzzball quote check | the user | invented details are removed before they reach the dashboard | the user cannot trust any extracted field without opening the source |
| Scheduler timer in `techscan serve` | the user | scans happen daily without cron, and catch up after the machine was off | the user must remember to run the scan |
| Local accounts with argon2id passwords (Node's built-in `crypto.argon2`) and session cookies | the user and their team | the team can read on the network while only the user labels | anyone who can reach the port could read and change labels |
| React dashboard with SGDS web components, React Router and TanStack Query | the user and their team | a professional, government-styled UI with shareable URLs and cached data | no dashboard, which the user asked for |
| commander CLI `techscan` | the user | setup, users, runs and serving are single commands | hand-written scripts for every task |

## Scope

In scope:
- Backend package, database, seed sources and queries, discovery (RSS, GDELT, OpenAlex), fetching with
  robots.txt and snapshots, prescreen, DeepSeek extraction with quote check, entity resolution, scoring,
  suggested labels, weekly queue, pipeline, scheduler, CLI.
- API: auth, overview, initiatives list and detail, snapshots, review queue, label and undo.
- Dashboard: login, app shell, Overview, Review (desktop, keyboard), Library, Initiative detail.

Out of scope:
- Roadmap phase 2 and later: few-shot memory, active learning beyond the fixed queue mix, mobile review cards,
  Shortlist board, Digest, System section, source and query yield, bandits, proposals, classifiers,
  taxonomy evolution, gold-set tooling, Insights.
- Editing initiative fields, merging duplicates by hand, labelling from the Initiative page, comments.
- Pages that need a headless browser (Playwright), Google News RSS (its links need decoding), paid sources,
  email, SSO, dark theme, a shared types package between backend and frontend, a build step for the backend.

## Constraints and assumptions

- Personal tool on the user's machine. SQLite only; the code goes through drizzle-orm so PostgreSQL stays a
  later configuration change plus a migration.
- Node 26 runs the backend's TypeScript directly (type stripping), so there is no compile step; `tsc` only
  type-checks.
- DeepSeek model id is `deepseek-flash` (listed as DeepSeek-V4.1-Flash), called through the `openai` npm SDK at
  `https://api.deepseek.com` with `reasoning_effort: "low"`. Only public web text is sent.
- Embeddings: `Xenova/paraphrase-multilingual-mpnet-base-v2` through Transformers.js, quantised (`q8`, 283
  MB, CPU, 768 dimensions), standing in for BGE-M3. `TECHSCAN_EMBED_DTYPE=fp32` switches to the full model.
- Pre-screen is rules only; the embedding pre-screen and classifier wait for labels (phase 3).
- 28 seed sources (all checked live) instead of the design's 60–100: most other candidates block crawlers or
  have no feed. The user adds sources by editing `backend/src/seed/sources.yaml` and running `techscan seed`.
- The crawler identifies itself honestly (`TechScan/0.1 (personal research crawler)`) and obeys robots.txt.
- Merge thresholds (0.92 auto, 0.80 ask), the SG-twin threshold (0.80), score weights and the queue mix
  (60/25/15) are starting values, checked in the live gate and tuned in later plans.
- Dashboard form controls are native HTML styled with SGDS tokens; SGDS components are used for navigation,
  buttons, badges, alerts, cards, progress and spinners. The official government masthead is left out.
- Desktop first. Pages are responsive, but the mobile-specific review cards are phase 2.

## Shared context

- Stack:
  - Backend (`backend/`, npm package `techscan`, ES modules): Node 26, TypeScript 7.1 (type-check only),
    drizzle-orm 0.45 with better-sqlite3 13 and drizzle-kit 0.31, fastify 5.12 with @fastify/cookie 11.1 and
    @fastify/static 11.0, zod 4.6, openai 7.82, @huggingface/transformers 4.3, fuzzball 2.2, rss-parser 3.13,
    @mozilla/readability 0.6 with linkedom 0.18, unpdf 3.1, robots-parser 3.1, yaml 2.9, commander 15.1;
    Vitest 5.1, oxlint 1.99. Password hashing is Node's built-in `crypto.argon2Sync`.
  - Frontend (`frontend/`): Node 26, npm, React 19.3, react-router-dom 7.18, @tanstack/react-query 5.108,
    @govtechsg/sgds-web-component 3.34.0, Vite 8.4, TypeScript 7.1, Vitest 5.1, jsdom 31,
    @testing-library/react 16.3, @testing-library/user-event 14.6, @testing-library/jest-dom 8.0, oxlint 1.99.
- Install: `cd backend && npm ci` and `cd frontend && npm ci`
- Build: `cd frontend && npm run build` (backend: none; Node runs the `.ts` files)
- Typecheck: `cd backend && npm run typecheck` and `cd frontend && npm run typecheck`
- Lint: `cd backend && npm run lint` and `cd frontend && npm run lint`
- Test, whole suite: `cd backend && npm test` and `cd frontend && npm test`
- Test, one file: `cd backend && npx vitest run test/<file>.test.ts` and `cd frontend && npx vitest run src/test/<file>`
- Run the CLI: `cd backend && node src/cli.ts <command>`
- Expected outputs: vitest prints `Tests  <n> passed (<n>)`; `tsc` prints nothing and exits 0; `oxlint`
  prints nothing (or `Found 0 warnings and 0 errors.`) and exits 0.
- Conventions:
  - Backend modules live under `backend/src/`, tests under `backend/test/` named `<module>.test.ts`
    (Vitest `describe`/`it`/`expect`). Plain functions and object types; classes only where `interfaces.md`
    defines one.
  - Node runs the backend by stripping types, so: relative imports end in `.ts`
    (`import { openDb } from "./db/index.ts"`); type-only imports use `import type`; no `enum`, `namespace`
    or constructor parameter properties (`tsc` reports them through `erasableSyntaxOnly`).
  - Names: stored or transmitted data (database columns, LLM JSON, API JSON, stats keys) is `snake_case`;
    functions, variables, options and `Settings` keys are `camelCase`.
  - Contracts are in `docs/scanner-mvp/interfaces.md`. Import types from the module that defines them; never
    redefine a type another module owns.
  - Times are `Date` objects. Functions that need the time take `now: Date` (or `nowFn`) as a parameter, so
    tests pass fixed times.
  - Database access is synchronous drizzle-orm (`.get()`, `.all()`, `.run()`); group the writes for one item
    in `db.transaction((tx) => { ... })` when they must land together. Network and LLM calls are `async`.
  - Tests never touch the network or the real DeepSeek key. HTTP goes through `fakeFetch(handler)` from
    `backend/test/helpers.ts`, LLM calls through `FakeLLM`, embeddings through `HashEmbedder`. Database tests
    use `testDb()` (in-memory SQLite with every table) and `testSettings()` from the same helpers file.
  - Frontend: function components, named exports except pages (default export). Tests live in
    `frontend/src/test/`, mock the API with `mockApi` and render with `renderWithProviders` from
    `frontend/src/test/utils.tsx`. Use visible text and roles in queries, not CSS classes.
  - Each page has its own stylesheet `src/pages/<Page>.css` with class names prefixed by the page
    (`.review-…`); shared classes (`.ts-…`) live in `src/styles.css`. Colours, fonts and spacing come from
    SGDS tokens (`var(--sgds-…)`), never hard-coded hex values.
  - User-visible text is plain English, sentence case, and verbatim from the task where given.
- Gotchas:
  - `DEEPSEEK_API_KEY` is set in this machine's environment. Tests build settings with `testSettings()` or
    `loadSettings({...})`, always passing an explicit env object, never `process.env`. No test may call
    DeepSeek.
  - npm 11 skips package install scripts. better-sqlite3 and onnxruntime-node ship prebuilt binaries and work
    anyway; don't run `npm install-scripts approve` and don't add other native packages.
  - `new Response(body, { status: 304 })` throws unless `body` is `null`. A `Response` built in a test has
    `url === ""`.
  - unpdf detaches the buffer it is given: pass `new Uint8Array(data)` (a copy).
  - Do not import `@govtechsg/sgds-web-component/css/sgds.css` or `css/utility.css`; they need Tailwind and
    break `vite build`.
  - SGDS components render into shadow DOM; Testing Library sees only the light-DOM children you pass in.
  - GDELT rejects keywords under 3 characters and rate-limits to one request per 5 s per IP.
  - The repository has no commits before this plan; `main` holds only `docs/`.
- Supporting docs:
  - [design.md](design.md): components, pipeline order, status flow, scoring, queue and review-screen rules.
    Read the section your task names.
  - [interfaces.md](interfaces.md): every shared signature, table, API shape and CLI command, with complete
    code for `config.ts`, `util.ts`, `taxonomy.ts`, `db/index.ts`, `db/schema.ts` and `extract/schema.ts`.
  - [prompts.md](prompts.md): the three prompt files and the user-message formats.
  - [seed-data.md](seed-data.md): `sources.yaml` and `queries.yaml`, verbatim.
  - [references/backend-libs.md](references/backend-libs.md): exact library calls, GDELT and OpenAlex
    request and response shapes, the PDF test helper.
  - [references/sgds.md](references/sgds.md): SGDS imports, components, props, tokens, testing notes.

## Task overview

| Task | Title | Depends on | Wave | Executor |
|---|---|---|---|---|
| T1 | Scaffold the backend package with settings and database | - | 1 | worker |
| T2 | Add the taxonomy, the tables and the first migration | T1 | 2 | worker |
| T3 | Add the embedder, the DeepSeek client and the prompts | T1 | 2 | worker |
| T4 | Add the polite HTTP fetcher and text extraction | T1 | 2 | worker |
| T5 | Fetch pending documents and store snapshots | T2, T4 | 3 | worker |
| T6 | Discover documents from feeds, GDELT and OpenAlex | T2, T4 | 3 | worker |
| T7 | Add seed sources, queries and the seed loader | T2 | 3 | worker |
| T8 | Add the evidence schema, quote check and prescreen | T2 | 3 | worker |
| T9 | Extract evidence from fetched documents with DeepSeek | T3, T8 | 4 | worker |
| T10 | Resolve evidence into initiatives | T3, T8 | 4 | worker |
| T11 | Score initiatives and suggest labels | T3, T2 | 3 | worker |
| T12 | Build the weekly review queue | T2 | 3 | worker |
| T13 | Add local accounts, passwords and sessions | T2 | 3 | worker |
| T14 | Add the API app, auth routes and static serving | T13, T24 | 4 | worker |
| T24 | Add the API request schemas and response types | T2 | 3 | worker |
| T15 | Add the read API: overview, initiatives, meta and snapshots | T14, T12, T24 | 5 | worker |
| T16 | Add the review API: queue, label and undo | T14, T12, T24 | 5 | worker |
| T17 | Wire the pipeline run | T5, T6, T9, T10, T11, T12, T14, T16 | 6 | worker |
| T25 | Add the scheduler and the techscan CLI | T17, T7, T13, T14 | 7 | worker |
| T18 | Scaffold the dashboard with Vite, React and SGDS | - | 1 | worker |
| T19 | Add the API client, auth provider and test utilities | T18 | 2 | worker |
| T26 | Add sign-in, routing and the app shell | T19 | 3 | worker |
| T20 | Build the Overview page | T26 | 4 | worker |
| T21 | Build the keyboard-driven Review page | T26 | 4 | worker |
| T22 | Build the Library page | T26 | 4 | worker |
| T23 | Build the Initiative detail page | T26 | 4 | worker |

## Tasks

### T1: Scaffold the backend package with settings and database
- depends_on: []
- executor: worker
- files: `backend/package.json` (new), `backend/package-lock.json` (new), `backend/tsconfig.json` (new), `backend/drizzle.config.ts` (new), `backend/src/config.ts` (new), `backend/src/util.ts` (new), `backend/src/db/index.ts` (new), `backend/src/db/schema.ts` (new), `backend/test/helpers.ts` (new), `backend/test/config-db.test.ts` (new), `.gitignore` (new)
- read_first: `docs/scanner-mvp/interfaces.md#settings`, `docs/scanner-mvp/interfaces.md#utilities`, `docs/scanner-mvp/interfaces.md#database`, `docs/scanner-mvp/interfaces.md#test-fixtures`
- context:
  - `backend/package.json`, verbatim:
    ```json
    {
      "name": "techscan",
      "private": true,
      "version": "0.1.0",
      "description": "Horizon scanner for social and family technology",
      "type": "module",
      "engines": { "node": ">=26" },
      "scripts": {
        "typecheck": "tsc -p tsconfig.json",
        "lint": "oxlint src test",
        "test": "vitest run",
        "techscan": "node src/cli.ts"
      },
      "dependencies": {
        "@fastify/cookie": "^11.1.6",
        "@fastify/static": "^11.0.0",
        "@huggingface/transformers": "^4.3.2",
        "@mozilla/readability": "^0.6.0",
        "better-sqlite3": "^13.2.0",
        "commander": "^15.1.0",
        "drizzle-orm": "^0.45.4",
        "fastify": "^5.12.10",
        "fuzzball": "^2.2.6",
        "linkedom": "^0.18.15",
        "openai": "^7.82.1",
        "robots-parser": "^3.1.2",
        "rss-parser": "^3.13.0",
        "unpdf": "^3.1.0",
        "yaml": "^2.9.1",
        "zod": "^4.6.7"
      },
      "devDependencies": {
        "@types/better-sqlite3": "^9.6.0",
        "@types/node": "^26.6.12",
        "drizzle-kit": "^0.31.11",
        "oxlint": "^1.99.0",
        "typescript": "~7.1.2",
        "vitest": "^5.1.2"
      }
    }
    ```
  - `backend/tsconfig.json`, verbatim:
    ```json
    {
      "compilerOptions": {
        "target": "ES2024",
        "lib": ["ESNext"],
        "module": "NodeNext",
        "moduleResolution": "NodeNext",
        "types": ["node"],
        "strict": true,
        "noUnusedLocals": true,
        "noUnusedParameters": true,
        "allowImportingTsExtensions": true,
        "erasableSyntaxOnly": true,
        "verbatimModuleSyntax": true,
        "noEmit": true,
        "skipLibCheck": true
      },
      "include": ["src", "test", "drizzle.config.ts"]
    }
    ```
  - `.gitignore` at the repo root, verbatim:
    ```
    node_modules/
    frontend/dist/
    .env
    data/
    *.db
    *.db-wal
    *.db-shm
    ```
  - `config.ts`, `util.ts`, `db/index.ts` and `drizzle.config.ts` are given complete in `interfaces.md`; copy them. `db/index.ts` imports `./schema.ts`, which T2 writes: create `backend/src/db/schema.ts` containing only `export {};` so the project type-checks (T2 replaces it with the real tables). T1 tests do not call `initDb` (the migrations arrive in T2).
  - `test/helpers.ts`: the `tempDir`, `testSettings`, `Handler` and `fakeFetch` exports from `interfaces.md#test-fixtures`, verbatim. `testDb` is T2's.
  - `techscan` CLI does not exist yet; the `techscan` script is for T25.
- steps:
  1. Create `backend/package.json`, `backend/tsconfig.json`, `backend/drizzle.config.ts` and `.gitignore` as above.
  2. Run `cd backend && npm install` to create `package-lock.json` and `node_modules/`.
  3. Create `src/config.ts`, `src/util.ts`, `src/db/index.ts` and the placeholder `src/db/schema.ts` from `interfaces.md`.
  4. Create `test/helpers.ts` and write `test/config-db.test.ts` with the test cases below.
- test_cases:
  - "uses the defaults": `loadSettings({})` has `deepseekModel === "deepseek-flash"`, `deepseekApiKey === ""`, `queueSize === 35`, `timezone === "Asia/Singapore"`, `cookieSecure === false`, `embedDtype === "q8"`, and `dbPath(settings)` ends with `/.local/share/techscan/techscan.db`.
  - "reads the environment": `loadSettings({ TECHSCAN_DATA_DIR: dir, DEEPSEEK_API_KEY: "abc", TECHSCAN_QUEUE_SIZE: "10", TECHSCAN_COOKIE_SECURE: "true" })` has `dataDir === dir`, `deepseekApiKey === "abc"`, `queueSize === 10`, `cookieSecure === true`, `dbPath(...) === join(dir, "techscan.db")`, `snapshotDir(...) === join(dir, "snapshots")`; `TECHSCAN_QUEUE_SIZE: "x"` throws.
  - "opens a file database with pragmas": `openDb(join(tempDir(), "sub", "t.db"))` creates `sub/`; `db.$client.pragma("journal_mode", { simple: true })` is `"wal"`, `foreign_keys` is `1`, `busy_timeout` is `5000`.
  - "opens an in-memory database": `openDb(":memory:")` runs `db.$client.exec("create table t (x)")`, then `db.$client.prepare("select count(*) as n from t").get()` is `{ n: 0 }`; `closeDb(db)` closes it (`db.$client.open === false`).
  - "maps with a concurrency limit": `mapLimit([1, 2, 3, 4, 5], 2, fn)` where `fn` waits 5 ms and doubles returns `[2, 4, 6, 8, 10]` and never has more than 2 calls in flight; `mapLimit([], 3, fn)` returns `[]`.
  - "samples deterministically": `sample([1..6], 3, seededRandom(1))` twice gives the same 3 distinct items; `sample([1], 5, seededRandom(2))` is `[1]`.
  - "fakes fetch": `fakeFetch(handler)` passes a `Request` with the URL and headers to the handler, records it in `requests`, and returns the handler's `Response`; a `new Response(null, { status: 304 })` comes back with status 304.
- verify:
  1. `cd backend && npm ci && npx vitest run test/config-db.test.ts` → expect: exit 0, `Tests  7 passed (7)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0, no errors
- out_of_scope: tables and migrations (T2), CLI (T25), frontend.

### T2: Add the taxonomy, the tables and the first migration
- depends_on: [T1]
- executor: worker
- files: `backend/src/taxonomy.ts` (new), `backend/src/db/schema.ts`, `backend/src/db/migrations/*` (new), `backend/test/helpers.ts`, `backend/test/models.test.ts` (new)
- read_first: `docs/scanner-mvp/interfaces.md#taxonomy`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/interfaces.md#database`, `docs/scanner-mvp/interfaces.md#test-fixtures`, `docs/scanner-mvp/references/backend-libs.md#drizzle-orm-with-better-sqlite3`
- context:
  - T1 provides (import, don't redefine): `Db`, `openDb`, `initDb`, `closeDb`, `utcnow`, `MIGRATIONS_DIR` from `src/db/index.ts`; `loadSettings`, `Settings` from `src/config.ts`; `tempDir`, `testSettings`, `fakeFetch` in `test/helpers.ts`. `backend/drizzle.config.ts` points drizzle-kit at `src/db/schema.ts` and `src/db/migrations`.
  - `taxonomy.ts` and `db/schema.ts` are given complete in `interfaces.md#taxonomy` and `interfaces.md#models`; copy them exactly (they replace T1's placeholder `schema.ts`).
  - Generate the migration with `cd backend && npx drizzle-kit generate --name init`. It writes `src/db/migrations/0000_init.sql` and `src/db/migrations/meta/_journal.json` and `meta/0000_snapshot.json`; commit all three unchanged.
  - Add `testDb()` to `test/helpers.ts` exactly as in `interfaces.md#test-fixtures`, keeping T1's exports.
- steps:
  1. Write `src/taxonomy.ts` and `src/db/schema.ts`.
  2. Run `npx drizzle-kit generate --name init` in `backend/`.
  3. Add `testDb` to `test/helpers.ts`.
  4. Write `test/models.test.ts`.
- test_cases:
  - "creates every table": after `testDb()`, the names from `sqlite_master` (type `table`, excluding `sqlite_%` and `__drizzle_migrations`) are exactly `documents, extractions, initiative_events, initiatives, labels, llm_calls, queries, queue_items, runs, sessions, sources, users`.
  - "is safe to migrate twice": calling `initDb(db)` again on a `testDb()` does not throw.
  - "fills initiative defaults": `db.insert(initiatives).values({ name: "X" }).returning().get()` has `pillars` `[]`, `scores` `{}`, `checklist` `[]`, `needs_scoring === true`, `first_seen_at` a `Date`, `label === null`.
  - "rejects a duplicate document URL": inserting two documents with `url` `https://a.org/x` throws an error whose `code` is `SQLITE_CONSTRAINT_UNIQUE`.
  - "rejects a second queue item for the same week and initiative": same `week_start` and `initiative_id` twice throws with that code.
  - "filters JSON lists with like": initiatives with `pillars` `["A","B"]` and `["C"]`; `like(initiatives.pillars, '%"B"%')` returns only the first.
  - "lists codes in order": `codes(PILLARS)` is `["A","B","C"]`; `Object.keys(LABEL_KEYS)` equals `Object.keys(LABELS)`; `codes(STAGES)` has 6 entries.
- verify:
  1. `cd backend && npx vitest run test/models.test.ts` → expect: exit 0, `Tests  7 passed (7)`
  2. `cd backend && npm test` → expect: exit 0, no failures
  3. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
  4. `cd backend && ls src/db/migrations/0000_init.sql src/db/migrations/meta/_journal.json` → expect: both listed
- out_of_scope: query helpers or repositories; any change to `db/index.ts` or `config.ts`.

### T3: Add the embedder, the DeepSeek client and the prompts
- depends_on: [T1]
- executor: worker
- files: `backend/src/embed.ts` (new), `backend/src/llm.ts` (new), `backend/src/prompts/*.md` (new), `backend/test/embed.test.ts` (new), `backend/test/llm.test.ts` (new)
- read_first: `docs/scanner-mvp/interfaces.md#embeddings`, `docs/scanner-mvp/interfaces.md#llm`, `docs/scanner-mvp/prompts.md`, `docs/scanner-mvp/references/backend-libs.md#deepseek-through-the-openai-sdk`, `docs/scanner-mvp/references/backend-libs.md#transformersjs-embeddings`
- context:
  - Contracts, verbatim from `interfaces.md`:
    ```ts
    export interface Embedder { readonly dim: number; embed(texts: string[]): Promise<Float32Array[]>; }
    export class TransformersEmbedder implements Embedder { readonly dim = 768; constructor(modelName: string, cacheDir: string, dtype: "q8" | "fp32" = "q8"); }
    export class HashEmbedder implements Embedder { readonly dim: number; constructor(dim = 256); }
    export function normalise(v: Float32Array): Float32Array;
    export function dot(a: Float32Array, b: Float32Array): number;
    export function toBlob(v: Float32Array): Buffer;
    export function fromBlob(blob: Uint8Array): Float32Array;
    export function cosineTopK(query: Float32Array, matrix: Float32Array[], k: number): [number, number][];

    export type LLMResult = { data: Record<string, unknown>; model: string; input_tokens: number; output_tokens: number };
    export class LLMError extends Error {}
    export interface LLMClient { readonly model: string; completeJson(req: { system: string; user: string; maxTokens?: number }): Promise<LLMResult>; }
    export class DeepSeekClient implements LLMClient { constructor(opts: { apiKey: string; baseUrl: string; model: string; timeoutS?: number; fetch?: FetchFn }); }
    export type FakeResponse = Record<string, unknown> | Error | ((system: string, user: string) => Record<string, unknown>);
    export class FakeLLM implements LLMClient { readonly model = "fake-llm"; readonly calls: [system: string, user: string][]; constructor(responses: FakeResponse[]); }
    export function loadPrompt(name: string): string;
    ```
    `FetchFn` comes from `src/util.ts` (T1). Class fields are assigned in the constructor body (no parameter properties).
  - `HashEmbedder.embed`: for each text, tokens = `text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []`; for each token add 1 at index `Number(BigInt("0x" + createHash("sha1").update(token).digest("hex")) % BigInt(dim))`; then `normalise` the row.
  - `normalise`: divide by the L2 norm; a zero vector stays zero. `cosineTopK`: `dot` of the query with each row; sort by similarity descending, ties by lower index; first `k`. `toBlob`: `Buffer.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength))` (a copy). `fromBlob`: `new Float32Array(Uint8Array.from(blob).buffer)` (a copy, so alignment is right).
  - `TransformersEmbedder` (compiled and run against the pinned versions):
    ```ts
    import { env, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";
    // fields: private extractor: Promise<FeatureExtractionPipeline> | null = null; modelName, cacheDir, dtype set in the constructor
    async embed(texts: string[]): Promise<Float32Array[]> {
      if (texts.length === 0) return [];
      if (!this.extractor) {
        env.cacheDir = this.cacheDir;
        this.extractor = pipeline("feature-extraction", this.modelName, { dtype: this.dtype });
      }
      const out = await (await this.extractor)(texts, { pooling: "mean", normalize: true });
      return (out.tolist() as number[][]).map((row) => normalise(Float32Array.from(row)));
    }
    ```
  - `DeepSeekClient.completeJson` calls `client.chat.completions.create({ model, messages: [system, user], temperature: 0, response_format: { type: "json_object" }, reasoning_effort: "low", max_tokens: maxTokens ?? 8000 })` on `new OpenAI({ apiKey, baseURL: baseUrl, timeout: (timeoutS ?? 120) * 1000, maxRetries: 2, fetch })`. Checks, in order: an `OpenAI.APIError` → `LLMError(err.message)`; `finish_reason === "length"` → `LLMError("Reply cut off at max_tokens")`; content null or blank → `LLMError("Empty reply from model")`; `JSON.parse` fails or the result is not a plain object (null, array, number…) → `LLMError("Invalid JSON from model: " + content.slice(0, 200))`. Returns `{ data, model: resp.model, input_tokens: resp.usage?.prompt_tokens ?? 0, output_tokens: resp.usage?.completion_tokens ?? 0 }`.
  - `FakeLLM.completeJson` pushes `[system, user]` to `calls`, takes the next queued item: an `Error` is thrown, a function is called with `(system, user)`, an object is used as is. Returns `{ data, model: "fake-llm", input_tokens: 10, output_tokens: 5 }`. With nothing queued it throws `LLMError("FakeLLM has no responses left")`. `LLMError`'s constructor sets `this.name = "LLMError"`.
  - `loadPrompt(name)` returns `readFileSync(new URL(\`./prompts/${name}.md\`, import.meta.url), "utf8")`.
  - The three prompt files are in `prompts.md`: copy each code block's content verbatim into `src/prompts/extract_v1.md`, `merge_v1.md`, `assess_v1.md`, each ending with one newline.
  - A chat-completion body for the fake fetch is in `references/backend-libs.md#deepseek-through-the-openai-sdk`. Tests build the client as `new DeepSeekClient({ apiKey: "k", baseUrl: "https://api.deepseek.com", model: "deepseek-flash", fetch: fakeFetch(handler) })` with `fakeFetch` from `test/helpers.ts`.
- steps:
  1. Write `src/embed.ts` and `src/llm.ts`.
  2. Create the three prompt files.
  3. Write `test/embed.test.ts` and `test/llm.test.ts`. Never construct a `TransformersEmbedder` that downloads in tests.
- test_cases:
  - "hash embedder returns unit rows": `new HashEmbedder(64).embed(["a b", "c"])` gives 2 `Float32Array`s of length 64, each with norm 1 (±1e-6).
  - "hash embedder ranks similar text higher": the dot product of "family support app" with "family support app pilot" is greater than with "harbour shipping tariffs".
  - "hash embedder keeps empty text zero": `embed([""])` gives a row of zeros.
  - "blob round trip": `fromBlob(toBlob(v))` equals `v` element by element, and `toBlob(v).length === 4 * v.length`.
  - "cosine top k": with 3 normalised rows, returns the 2 best `[index, similarity]` pairs in descending order; an empty matrix returns `[]`.
  - "transformers embedder skips empty input": `new TransformersEmbedder("x", tempDir()).embed([])` resolves to `[]`.
  - "fake LLM plays its queue": an object, then a function, then an `Error`, then an empty queue behave as specified; `calls` has 4 entries.
  - "DeepSeek client success": the fake fetch returns the body above; the result has `data` `{ ok: true }`, `input_tokens === 12`, `output_tokens === 5`; the captured request JSON has `temperature: 0`, `response_format: { type: "json_object" }`, `reasoning_effort: "low"`, `model: "deepseek-flash"`, `max_tokens: 8000`.
  - "DeepSeek client rejects invalid JSON": content `"not json"` rejects with an `LLMError` whose message starts `Invalid JSON from model`.
  - "DeepSeek client rejects a cut-off reply": `finish_reason` `"length"` rejects with `LLMError("Reply cut off at max_tokens")`.
  - "DeepSeek client wraps API errors": status 400 with `{"error": {"message": "bad"}}` rejects with an `LLMError`.
  - "loads prompts": `loadPrompt("merge_v1")` starts with `You decide whether two descriptions` and contains `JSON`; each of the 3 prompts contains `JSON`.
- verify:
  1. `cd backend && npx vitest run test/embed.test.ts test/llm.test.ts` → expect: exit 0, `Tests  12 passed (12)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- gate:
  1. `cd backend && node --input-type=module -e 'const { DeepSeekClient } = await import("./src/llm.ts"); const c = new DeepSeekClient({ apiKey: process.env.DEEPSEEK_API_KEY, baseUrl: "https://api.deepseek.com", model: "deepseek-flash" }); const r = await c.completeJson({ system: "Reply in JSON: {\"ok\": true}", user: "go" }); console.log(JSON.stringify(r.data), r.model, r.input_tokens > 0)'` → expect: `{"ok":true} deepseek-flash true`
  2. `cd backend && node --input-type=module -e 'const { TransformersEmbedder, dot } = await import("./src/embed.ts"); const os = await import("node:os"); const e = new TransformersEmbedder("Xenova/paraphrase-multilingual-mpnet-base-v2", os.homedir() + "/.local/share/techscan/models"); const v = await e.embed(["family benefit paid automatically", "automatic payment of child benefit", "port container shipping"]); console.log(v.length, v[0].length, dot(v[0], v[1]) > dot(v[0], v[2]))'` → expect: `3 768 true` (the first run downloads about 283 MB)
- out_of_scope: prompt wording changes; retry logic beyond the SDK's `maxRetries: 2`.

### T4: Add the polite HTTP fetcher and text extraction
- depends_on: [T1]
- executor: worker
- files: `backend/src/fetch/http.ts` (new), `backend/src/fetch/text.ts` (new), `backend/test/fetch-http.test.ts` (new), `backend/test/fetch-text.test.ts` (new)
- read_first: `docs/scanner-mvp/interfaces.md#fetcher`, `docs/scanner-mvp/references/backend-libs.md`, `docs/scanner-mvp/design.md#fetching`
- context:
  - Contracts in `interfaces.md#fetcher` (`FetchResult`, `FetchError`, `RobotsDisallowed`, `FetcherOptions`, `Fetcher`, `GDELT_HOST`, `MAX_BYTES`, and the four `text.ts` functions). `FetchFn` comes from `src/util.ts`. Error classes set `this.name` in their constructor (`"FetchError"`, `"RobotsDisallowed"`).
  - `Fetcher.get` order of work:
    1. `const target = new URL(url)`; add each `params` entry with `target.searchParams.set(key, value)`. Host = `target.hostname`.
    2. If `checkRobots` (default true), load robots for `target.origin` once per Fetcher (cache by origin): request `${origin}/robots.txt` through the same delay logic; status 200 → `robotsParser(robotsUrl, text)`; any other status or a rejected fetch → allow everything. If `robots.isAllowed(target.href, userAgent) === false`, throw `RobotsDisallowed("Blocked by robots.txt: " + url)`.
    3. Delay: `delay = domainDelays[host] ?? perDomainDelayS`; if the host was requested before, `elapsed = clock() - last`; if `elapsed < delay`, `await sleep(delay - elapsed)`. After each response, record `last = clock()` for the host.
    4. Request with `fetch(target.href, { headers, redirect: "follow", signal: AbortSignal.timeout(timeoutS * 1000) })`; headers: `User-Agent: userAgent`, plus `If-None-Match: etag` and `If-Modified-Since: lastModified` when given.
    5. A rejected fetch → `FetchError(\`${err.name}: ${url}\`)` (for example `TypeError: https://ex.org/a`, `TimeoutError: …`). Status 304 → `not_modified: true` with empty `content`. Status ≥ 400 → `FetchError(\`HTTP ${status} for ${url}\`)`. More than `MAX_BYTES` bytes → `FetchError("Response too large: " + url)`.
    6. `url` in the result is `res.url || target.href`; `content_type` is the header or `""`; `etag`, `last_modified` from headers or null.
  - Defaults: `fetch` = `globalThis.fetch`; `sleep` = `(s) => new Promise((r) => setTimeout(r, s * 1000))`; `clock` = `() => performance.now() / 1000`.
  - `htmlToText` (compiled and run against the pinned versions):
    ```ts
    const BLOCKS = "p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, tr, br, div";
    export function htmlToText(html: Uint8Array | string): PageText {
      const source = typeof html === "string" ? html : new TextDecoder("utf-8").decode(html);
      const { document } = parseHTML(source);
      const pageTitle = document.title || null;
      // linkedom's document is close enough for Readability; the DOM types are not in this project's lib.
      const reader = new Readability(document as never, { serializer: (el) => el });
      const article = reader.parse();
      if (!article) return { title: pageTitle, text: null, published_at: null };
      const root = article.content as unknown as { querySelectorAll(s: string): Iterable<{ append(t: string): void }>; textContent: string | null };
      for (const el of root.querySelectorAll(BLOCKS)) el.append("\n");
      const text = (root.textContent ?? "").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(article.publishedTime ?? "");
      return {
        title: article.title || pageTitle,
        text: text || null,
        published_at: m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null,
      };
    }
    ```
  - `pdfToText`: `getDocumentProxy(new Uint8Array(data))`, then `extractText(pdf, { mergePages: false })`; join the first 200 pages with `"\n\n"` and trim; any error → `""`.
  - `normaliseUrl`: lower-case scheme and host (`new URL` does this); drop the fragment; drop query parameters whose name starts with `utm_` or equals `fbclid`, `gclid`, `mc_cid`, `mc_eid` (keep the others in order; no `?` when none remain); remove one trailing `/` from the path unless the path is `/`.
  - `contentHash`: SHA-256 hex of `text.split(/\s+/).filter(Boolean).join(" ")` encoded as UTF-8.
  - The sample HTML used in tests, verified to give title `Proactive benefits pilot`, a text containing `proactive family benefit` and date 2026-11-02:
    ```ts
    const SAMPLE_HTML = "<html><head><title>Proactive benefits pilot</title>" +
      "<meta property='article:published_time' content='2026-11-02'></head><body><nav>Menu</nav>" +
      "<article><h1>Proactive benefits pilot</h1>" +
      "<p>The ministry launched a proactive family benefit pilot that pays parents automatically after birth registration, without an application form.</p>".repeat(4) +
      "</article><footer>Copyright</footer></body></html>";
    ```
- steps:
  1. Write `src/fetch/http.ts` and `src/fetch/text.ts`.
  2. Write the two test files. Build every `Fetcher` in tests with `fetch: fakeFetch(handler)` (from `test/helpers.ts`), `sleep:` a function that records its argument and resolves, and `clock:` a fake that returns the next value from a list and keeps returning the last value once the list runs out.
- test_cases:
  - "returns content and headers": 200 with `ETag: "v1"` and `Last-Modified` gives those values, `content_type`, `status === 200`, `not_modified === false`, and the bytes.
  - "refuses paths robots.txt disallows": robots `User-agent: *\nDisallow: /private`; `/private/a` rejects with `RobotsDisallowed`, `/public` succeeds, and `/robots.txt` was requested once.
  - "allows everything when robots.txt is missing": robots 404; the page is fetched.
  - "skips robots when asked": with `checkRobots: false` no request goes to `/robots.txt`.
  - "sends conditional headers": the request carries `If-None-Match: "v1"`; a 304 gives `not_modified === true` and empty `content`.
  - "turns HTTP errors into FetchError": 500 rejects with `FetchError` message `HTTP 500 for https://ex.org/a`.
  - "turns network errors into FetchError": the handler throws `new TypeError("fetch failed")`; the `FetchError` message starts `TypeError:`.
  - "waits between requests to one host": `checkRobots: false`, clock values `[100, 100.5]`; two GETs to `ex.org` → `sleep` called once with `1.5`; a GET to `other.org` adds no sleep.
  - "uses per-domain delays": `domainDelays: { "api.gdeltproject.org": 6 }`, `checkRobots: false`, clock values `[100, 101]`; the second GET sleeps `5`.
  - "refuses huge responses": a body of `MAX_BYTES + 1` bytes rejects with a `FetchError` starting `Response too large`.
  - "extracts the main text of a page": `SAMPLE_HTML` gives title `Proactive benefits pilot`, text containing `proactive family benefit` and not `Menu`, `published_at` equal to `new Date(Date.UTC(2026, 10, 2))`.
  - "returns no text for an empty page": `"<html><body></body></html>"` gives `text === null`.
  - "extracts PDF text": `pdfToText(minimalPdf("Hello family support pilot"))` resolves to `"Hello family support pilot"` (helper from `references/backend-libs.md#unpdf`, defined in the test file); `pdfToText(new TextEncoder().encode("not a pdf"))` resolves to `""`.
  - "normalises URLs": `"HTTPS://Example.ORG/a/b/?utm_source=x&id=3#frag"` → `"https://example.org/a/b?id=3"`; `"https://example.org/"` unchanged; `"https://x.org/p?gclid=1&q=2&fbclid=3"` → `"https://x.org/p?q=2"`.
  - "hashes text ignoring whitespace": `contentHash("a  b\n c") === contentHash("a b c")` and is 64 hex characters.
- verify:
  1. `cd backend && npx vitest run test/fetch-http.test.ts test/fetch-text.test.ts` → expect: exit 0, `Tests  15 passed (15)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: headless browsers, retries, caching to disk (snapshots are T5).

### T5: Fetch pending documents and store snapshots
- depends_on: [T2, T4]
- executor: worker
- files: `backend/src/fetch/documents.ts` (new), `backend/test/fetch-documents.test.ts` (new)
- read_first: `docs/scanner-mvp/design.md#fetching`, `docs/scanner-mvp/interfaces.md#pipeline-stages`, `docs/scanner-mvp/interfaces.md#fetcher`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/references/backend-libs.md#unpdf`
- context:
  - Signature: `export async function fetchPending(db: Db, fetcher: Fetcher, snapshotDir: string, limit: number, now: Date): Promise<FetchStats>` with `export type FetchStats = { fetched: number; failed: number; blocked: number; duplicates: number }` (defined in this file).
  - Imports (don't redefine): `Db` from `../db/index.ts`; `documents` table from `../db/schema.ts`; `Fetcher`, `FetchError`, `RobotsDisallowed` from `./http.ts`; `htmlToText`, `pdfToText`, `contentHash` from `./text.ts`.
  - For each document with `status = "new"`, ordered by `discovered_at`, then `id`, up to `limit`:
    1. If `text` is already set (OpenAlex abstracts): set `content_hash = contentHash(text)` and `fetched_at = now`, make no HTTP request, and go straight to step 7.
    2. Else `await fetcher.get(doc.url)`. `RobotsDisallowed` → `status = "blocked_robots"`, `status_detail = err.message`, `blocked += 1`. Another `FetchError` → `status = "failed"`, `status_detail = err.message`, `failed += 1`. Then the next document.
    3. PDF when `result.content_type.includes("application/pdf")` or `new URL(result.url).pathname.endsWith(".pdf")`.
    4. Snapshot first: `digest` = SHA-256 hex of `result.content`; write the bytes to `join(snapshotDir, digest.slice(0, 2), \`${digest}.${pdf ? "pdf" : "html"}\`)` (create directories); `snapshot_path` = `\`${digest.slice(0, 2)}/${digest}.${ext}\``; `content_type = result.content_type`.
    5. Text: PDF → `await pdfToText(result.content)` (title and date stay as they are); HTML → `htmlToText(result.content)`. Empty or null text → `status = "failed"`, `status_detail = "No text extracted"`, `failed += 1` (the snapshot is kept).
    6. Fill `title` and `published_at` only when they are null. Set `text`, `content_hash = contentHash(text)`, `fetched_at = now`.
    7. If another document (different id, status not `new`) has the same `content_hash` (the lowest such id): `status = "duplicate"`, `status_detail = \`Same text as document ${other.id}\``, `duplicates += 1`. Otherwise `status = "fetched"`, `fetched += 1`.
    8. Write each document's update with one `db.update(documents).set({...}).where(eq(documents.id, doc.id)).run()`.
  - The PDF helper for tests is in `references/backend-libs.md#unpdf`. `testDb`, `tempDir` and `fakeFetch` come from `test/helpers.ts` (`interfaces.md#test-fixtures`).
  - HTML fixture for tests: `htmlToText` takes the title from `<title>` and the date from `<meta property='article:published_time' content='YYYY-MM-DD'>`, and needs a main article: use `<html><head><title>Pilot</title><meta property='article:published_time' content='2026-11-02'></head><body><article>` + four `<p>` paragraphs of about 140 characters each + `</article></body></html>`.
- steps:
  1. Write `src/fetch/documents.ts`.
  2. Write `test/fetch-documents.test.ts` using `testDb()`, `tempDir()` for the snapshot folder, and a `Fetcher` with `fetch: fakeFetch(handler)`, robots checked (serve `/robots.txt` as 404 unless the test needs a rule) and a `sleep` that resolves at once.
- test_cases:
  - "fetches an HTML page": status `fetched`, title filled, `published_at` set, `content_hash` set, and the snapshot file exists with suffix `.html`.
  - "fetches a PDF": `Content-Type: application/pdf` gives text `Hello family support pilot` and a `.pdf` snapshot.
  - "keeps existing text": a document with `text` already set makes no HTTP request (the handler throws if called) and ends `fetched` with `snapshot_path === null`.
  - "marks failures": 404 gives `status === "failed"`, `status_detail === "HTTP 404 for <url>"`, `stats.failed === 1`.
  - "marks robots blocks": robots disallows the path; `status === "blocked_robots"`, `stats.blocked === 1`.
  - "marks pages without text": `<html><body></body></html>` gives `status_detail === "No text extracted"`.
  - "marks duplicates": two URLs serving the same article give the second `status === "duplicate"` and `status_detail === "Same text as document <first id>"`.
  - "respects the limit": 3 new documents with `limit` 2 leave exactly one `new`.
- verify:
  1. `cd backend && npx vitest run test/fetch-documents.test.ts` → expect: exit 0, `Tests  8 passed (8)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: re-fetching documents that already have a status other than `new`.

### T6: Discover documents from feeds, GDELT and OpenAlex
- depends_on: [T2, T4]
- executor: worker
- spec: outcome
- files: `backend/src/discover/feeds.ts` (new), `backend/src/discover/search.ts` (new), `backend/test/discover-feeds.test.ts` (new), `backend/test/search.test.ts` (new)
- read_first: `docs/scanner-mvp/interfaces.md#pipeline-stages`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/interfaces.md#fetcher`, `docs/scanner-mvp/interfaces.md#test-fixtures`, `docs/scanner-mvp/references/backend-libs.md#gdelt-doc-20-api`, `docs/scanner-mvp/references/backend-libs.md#openalex-works-api`, `docs/scanner-mvp/references/backend-libs.md#rss-parser`
- context:
  - Outcome: feeds and search queries turn into new `documents` rows (`status: "new"`) with normalised, unique URLs, without ever throwing for one bad source or query.
  - Signatures (from `interfaces.md#pipeline-stages`): `DiscoverStats`, `emptyDiscoverStats` and `discoverFeeds(db, fetcher, now, maxItemsPerSource)` in `discover/feeds.ts`; `SearchHit`, `gdeltSearch`, `openalexSearch`, `reconstructAbstract`, `discoverQueries(db, fetcher, now, maxItemsPerQuery = 25)` in `discover/search.ts`, which imports `DiscoverStats` and `emptyDiscoverStats` from `./feeds.ts`.
  - Imports (don't redefine): `sources`, `queries`, `documents` tables from `../db/schema.ts`; `Db` from `../db/index.ts`; `Fetcher`, `FetchError` from `../fetch/http.ts`; `normaliseUrl` from `../fetch/text.ts`; `ymd` from `../util.ts`.
  - `discoverFeeds` rules: enabled sources with `kind = "rss"` and `last_polled_at` null or ≤ `now − 20 h`, by id. `fetcher.get(url, { etag: source.etag, lastModified: source.last_modified })`; parse with `new Parser().parseString(new TextDecoder().decode(result.content))` unless `not_modified`. Take the first `maxItemsPerSource` items that have a `link`; skip URLs (after `normaliseUrl`) already in the database or already added in this call; insert `{ url, source_id, title: item.title ?? null, published_at: item.isoDate ? new Date(item.isoDate) : null, language: source.language, status: "new", discovered_at: now }`. Store the new `etag` and `last_modified` (when not `not_modified`). Set `last_polled_at = now` after success, 304 and errors alike. Any error (fetch or parse) adds `` `Source ${source.name}: ${err.message}` `` to `errors`. `sources_polled` counts sources requested.
  - `gdeltSearch`: `fetcher.get("https://api.gdeltproject.org/api/v2/doc/doc", { checkRobots: false, params })` with params `query: \`${query} sourcelang:${LANG[language]}\``, `mode: "artlist"`, `format: "json"`, `maxrecords: String(maxRecords)`, `timespan`, `sort: "datedesc"`, where `LANG = { en: "english", ja: "japanese", ko: "korean", zh: "chinese" }`. A `FetchError` whose message starts `HTTP 429`, and any body starting `Please limit requests`, throw `FetchError("GDELT rate limited")`. A body that is not JSON throws `FetchError("GDELT returned non-JSON: " + body.slice(0, 80))`. `{}` gives `[]`. Each article gives `{ url: article.url, title: article.title ?? null, published_at, language, text: null }`, where `language` is the function's `language` argument (the code, such as `"en"`) and `published_at` comes from `seendate` `YYYYMMDDTHHMMSSZ` as UTC.
  - `openalexSearch`: `fetcher.get("https://api.openalex.org/works", { checkRobots: false, params })` with `search`, `filter: \`from_publication_date:${fromDate}\``, `"per-page": String(perPage)`, `select: "id,doi,title,publication_date,language,primary_location,abstract_inverted_index"`. Never send `mailto` or an email. Skip works whose abstract is empty. URL = `primary_location?.landing_page_url ?? doi ?? id`. `text = \`${title}\n\n${abstract}\``. `published_at` from `publication_date` (`YYYY-MM-DD`, UTC midnight); `language` from the work.
  - Missing fields: a GDELT article without `url` is skipped; a missing or malformed `seendate` gives `published_at: null`. An OpenAlex work with a null `title` uses `""` in `text` and `title: null`; a missing `publication_date` gives `published_at: null`.
  - `reconstructAbstract`: place each word at each of its positions, join by single spaces in position order; null, undefined or `{}` gives `""`.
  - `discoverQueries` rules: enabled queries with `last_run_at` null or ≤ `now − 20 h`, by id. For engine `gdelt`: `timespan = query.last_run_at ? "7d" : "30d"`. For `openalex`: `fromDate = ymd(new Date(now.getTime() - 90 * 86_400_000))`. Keep the first `maxItemsPerQuery` hits per engine. New documents get `url: normaliseUrl(hit.url)`, `query_id`, `title`, `published_at`, `language: hit.language ?? query.language`, `text: hit.text`, `status: "new"`, `discovered_at: now`, skipping known URLs as above. Error text: `` `Query '${query.text}' (${engine}): ${err.message}` ``, then continue with the next engine. Set `last_run_at = now`; `queries_run` counts queries.
- steps:
  1. Write `src/discover/feeds.ts` and `src/discover/search.ts`.
  2. Write `test/discover-feeds.test.ts` and `test/search.test.ts`, with RSS, GDELT and OpenAlex bodies as inline fixtures shaped like `references/backend-libs.md`, served through `fakeFetch`.
- test_cases:
  - "creates documents from a feed": an RSS feed with 3 items (one link with `?utm_source=x`) gives 3 documents with normalised URLs, titles, `published_at`, the source's language and `source_id`; the source's `etag` and `last_polled_at` are stored.
  - "skips known URLs": a second call at `now + 21 h` with the same feed adds 0.
  - "respects the poll interval": `last_polled_at = now − 2 h` means no request and `sources_polled === 0`.
  - "handles not modified": a 304 adds nothing and updates `last_polled_at`.
  - "records feed errors": a 500 gives `errors` `["Source <name>: HTTP 500 for <url>"]` and still updates `last_polled_at`.
  - "caps items and skips disabled sources": 30 items with `maxItemsPerSource` 20 gives 20; a disabled source is not requested.
  - "parses GDELT articles": two articles give two hits with `published_at` equal to `new Date("2026-12-24T05:30:00Z")` for `20261224T053000Z`; the request has `query` ending ` sourcelang:english`, `mode=artlist`, `format=json`.
  - "handles an empty GDELT reply": `{}` gives `[]`.
  - "detects GDELT rate limiting": both a 429 and a 200 body starting `Please limit requests` reject with `FetchError("GDELT rate limited")`.
  - "rejects GDELT non-JSON": `Your search contained a keyword that was too short.` rejects with a `FetchError` starting `GDELT returned non-JSON:`.
  - "rebuilds abstracts": `{ world: [1], Hello: [0], again: [2] }` gives `"Hello world again"`; null gives `""`.
  - "searches OpenAlex": two works (one without abstract) give one hit with the landing URL and text starting with the title; the request has no `mailto` parameter.
  - "creates documents from queries": a query with engines `["gdelt", "openalex"]` creates documents from both with `query_id`; OpenAlex documents carry `text`; `last_run_at` equals `now`; the first call sends `timespan=30d`, a call 21 h later sends `timespan=7d`.
  - "continues after a query error": GDELT rate-limited still lets OpenAlex run; `errors` is `["Query '<text>' (gdelt): GDELT rate limited"]`.
- verify:
  1. `cd backend && npx vitest run test/discover-feeds.test.ts test/search.test.ts` → expect: exit 0, `Tests  14 passed (14)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: Google News RSS, HTML listing pages, sitemaps, fetching article bodies (T5).

### T7: Add seed sources, queries and the seed loader
- depends_on: [T2]
- executor: worker
- files: `backend/src/seed/loader.ts` (new), `backend/src/seed/sources.yaml` (new), `backend/src/seed/queries.yaml` (new), `backend/test/seed.test.ts` (new)
- read_first: `docs/scanner-mvp/seed-data.md`, `docs/scanner-mvp/interfaces.md#pipeline-stages`, `docs/scanner-mvp/interfaces.md#models`
- context:
  - Copy the two YAML blocks in `seed-data.md` verbatim (comment lines included) into `sources.yaml` and `queries.yaml`.
  - Signature: `export function loadSeed(db: Db, sourcesPath = DEFAULT_SOURCES, queriesPath = DEFAULT_QUERIES): { sources: number; queries: number }` returning the number of entries in each file. `DEFAULT_SOURCES = fileURLToPath(new URL("./sources.yaml", import.meta.url))`, `DEFAULT_QUERIES` likewise for `queries.yaml`.
  - Validate each entry with zod schemas defined in `loader.ts`:
    ```ts
    const LANGUAGES = ["en", "zh", "ja", "ko"] as const;
    const SourceSeed = z.strictObject({
      name: z.string(), url: z.string(), kind: z.literal("rss"), country: z.string().min(2).max(3),
      language: z.enum(LANGUAGES), tier: z.number().int().min(0).max(8),
      pillars: z.array(z.enum(codes(PILLARS))).min(1), enabled: z.boolean().default(true),
    });
    const QuerySeed = z.strictObject({
      text: z.string().min(3), pillar: z.enum(codes(PILLARS)), language: z.enum(LANGUAGES),
      engines: z.array(z.enum(["gdelt", "openalex"])).min(1), enabled: z.boolean().default(true),
    });
    ```
    `codes` and `PILLARS` come from `../taxonomy.ts`. Parse the files with `YAML.parse(readFileSync(path, "utf8"))`; each must be an array. A failing entry throws `InputError(\`Invalid seed entry ${index} in ${basename(path)}: ${details}\`)` (index from 0; `details` = the zod issues as `path: message` joined by `; `) before anything is written. `InputError` comes from `../util.ts`.
  - In one `db.transaction`: upsert sources by `url` (update name, kind, country, language, tier, pillars, enabled; keep `etag`, `last_modified`, `last_polled_at`) and queries by `text` (update pillar, language, engines, enabled; keep `last_run_at`).
- steps:
  1. Create `sources.yaml` and `queries.yaml`.
  2. Write `src/seed/loader.ts`.
  3. Write `test/seed.test.ts`.
- test_cases:
  - "loads the default seed": `loadSeed(testDb())` returns `{ sources: 28, queries: 30 }`; the database then holds 28 sources and 30 queries.
  - "is idempotent": loading twice still gives 28 sources and 30 queries.
  - "updates existing rows": a source with `etag` `"v1"` keeps its etag when a temp YAML with the same URL and a new name is loaded; the name changes.
  - "rejects an invalid entry": a temp sources file whose first entry has `tier: x` throws an `InputError` starting `Invalid seed entry 0 in sources.yaml`, and no source is written.
  - "ships valid seed files": every default source has `kind` `rss` and an `https://` URL; URLs are unique; query texts are unique.
- verify:
  1. `cd backend && npx vitest run test/seed.test.ts` → expect: exit 0, `Tests  5 passed (5)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: adding, removing or editing seed entries beyond `seed-data.md`; checking URLs live (T25 gate).

### T8: Add the evidence schema, quote check and prescreen
- depends_on: [T2]
- executor: worker
- files: `backend/src/extract/schema.ts` (new), `backend/src/extract/quotecheck.ts` (new), `backend/src/extract/prescreen.ts` (new), `backend/test/extract-rules.test.ts` (new)
- read_first: `docs/scanner-mvp/interfaces.md#evidence`, `docs/scanner-mvp/design.md#extraction`, `docs/scanner-mvp/references/backend-libs.md#fuzzball`
- context:
  - `extract/schema.ts` is given complete in `interfaces.md#evidence`; copy it. It imports from `../taxonomy.ts` (T2).
  - `normaliseQuoteText(s)`: `s.normalize("NFKC").toLowerCase()`, replace `“ ” „` with `"` and `‘ ’` with `'`, collapse whitespace to single spaces, trim.
  - `quoteFound(quote, text, threshold = 90)`: `q = normaliseQuoteText(quote)`, `t = normaliseQuoteText(text)`; false when `q.length < 4`; true when `t.includes(q)`; else `fuzz.partial_ratio(q, t, { full_process: false }) >= threshold`.
  - `applyQuoteCheck(ev, text)`: work on `structuredClone(ev)`. For each field in `QUOTED_FIELDS` whose value is not null: if its quote (`supporting_quotes[field]`) is missing or not found, record the field in `dropped`, set the value to null and delete its quote; for `initiative_name`, return `{ evidence: null, dropped: ["initiative_name"] }` at once. Return `{ evidence: copy, dropped }`; `dropped` keeps `QUOTED_FIELDS` order.
  - `prescreen(title, text, language)` returns the first matching reason, else null:
    1. `language` not null and not in `SUPPORTED_LANGUAGES` → `` `Unsupported language: ${language}` ``.
    2. `n = [...text.trim()].length` (code points); under 150 for `zh`, `ja`, `ko`, or under 400 otherwise → `` `Too short (${n} characters)` ``.
    3. title matches (case-insensitive) any of `/\bjobs?\b/i`, `/\bvacanc(y|ies)\b/i`, `/\bcareers?\b/i`, `/\bwe'?re hiring\b/i`, `/\bwebinar\b/i`, `/\bregister now\b/i` → `` `Excluded title: ${title}` ``.
- steps:
  1. Write `src/extract/schema.ts`, `quotecheck.ts`, `prescreen.ts`.
  2. Write `test/extract-rules.test.ts`.
- test_cases:
  - "accepts minimal evidence": name, pillars `["A"]` and a 20-character `what_it_does` parse; list fields default to `[]`, `supporting_quotes` to `{}`, `extraction_confidence` to 0.5.
  - "parses codes leniently": `pillars: ["A","Z","A"]` → `["A"]`; `tech_types: ["genai","blockchain","quantum"]` → `["genai","other"]`; `stage: "live"` → null; `country: "gb"` → `"GB"`; `country: "United Kingdom"` → null; `start_date: "2025-07"` kept, `"July 2025"` → null; `areas: null` → `[]`.
  - "requires a pillar": `pillars: ["Z"]` fails `EvidenceSchema.safeParse`.
  - "allows at most three initiatives": 4 initiatives fail `ExtractionOutputSchema.safeParse`; `{ initiatives: [] }` and `{}` parse to `{ initiatives: [] }`.
  - "finds quotes exactly and fuzzily": an exact quote with different case and spacing is found; one with a single changed character in a 60-character quote is found; an unrelated sentence is not; a 3-character quote is not.
  - "drops fields without a supporting quote": stage `pilot` with a matching quote is kept; `funding` with a quote not in the text becomes null; `scale` with no quote becomes null; `dropped` is `["scale", "funding"]`; the input object is unchanged.
  - "drops an initiative whose name is not quoted": returns `{ evidence: null, dropped: ["initiative_name"] }`.
  - "prescreens": `language: "fr"` → `"Unsupported language: fr"`; 100 English characters → `"Too short (100 characters)"`; 200 Japanese characters pass; title `"Senior social worker jobs"` → `"Excluded title: Senior social worker jobs"`; a normal 500-character English page returns null.
- verify:
  1. `cd backend && npx vitest run test/extract-rules.test.ts` → expect: exit 0, `Tests  8 passed (8)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: LLM calls (T9); translation of quotes.

### T9: Extract evidence from fetched documents with DeepSeek
- depends_on: [T3, T8]
- executor: worker
- files: `backend/src/extract/extractor.ts` (new), `backend/test/extractor.test.ts` (new)
- read_first: `docs/scanner-mvp/design.md#extraction`, `docs/scanner-mvp/prompts.md#user-messages`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/interfaces.md#llm`, `docs/scanner-mvp/interfaces.md#evidence`
- context:
  - Exports (in this file): `PROMPT_VERSION = "extract_v1"`, `MAX_TEXT_CHARS = 30_000`, `type ExtractStats = { rejected; extracted; not_initiative; failed; evidence; input_tokens; output_tokens }` (all numbers), `async function extractPending(db: Db, llm: LLMClient, opts: { limit: number; concurrency: number }): Promise<ExtractStats>`.
  - Imports (don't redefine): `documents`, `sources`, `extractions`, `llmCalls` tables from `../db/schema.ts`; `Db` from `../db/index.ts`; `LLMClient`, `LLMError`, `LLMResult`, `loadPrompt`, and `FakeLLM` (tests) from `../llm.ts`; `ExtractionOutputSchema`, `Evidence` from `./schema.ts`; `applyQuoteCheck` from `./quotecheck.ts`; `prescreen` from `./prescreen.ts`; `mapLimit` from `../util.ts`.
  - Error text helper (in this file): `errorText(err)` = for a `ZodError` its issues as `path: message` joined by `; `; for any other `Error` its `message`; else `String(err)`.
  - Flow:
    1. Load up to `limit` documents with `status = "fetched"`, ordered by `fetched_at`, then `id`.
    2. Prescreen each (`title`, `text ?? ""`, `language`); a reason → `status = "rejected"`, `status_detail = reason`, `rejected += 1`.
    3. Build `(system, user)` for the rest: `system = loadPrompt("extract_v1")`; `user` in the `extract_v1` format from `prompts.md#user-messages` (source name from the document's source, else `search result`; `unknown` for missing values; `published_at` as `YYYY-MM-DD` with `ymd` from `../util.ts`; text cut to `MAX_TEXT_CHARS` characters).
    4. `await mapLimit(pending, concurrency, call)`, where `call` runs `llm.completeJson({ system, user })` and validates with `ExtractionOutputSchema.parse(result.data)`. On `LLMError` or `ZodError` it retries once with `user + "\n\nYour previous reply was invalid: " + errorText(err).slice(0, 500) + "\nReply again with one valid JSON object only."`. It resolves to `{ output | error, results: LLMResult[] }` (every result the LLM returned) and never rejects. No database access inside `call`.
    5. After all calls, per document in the original order: insert one `llm_calls` row `{ purpose: "extract", model: llm.model, prompt_version: PROMPT_VERSION, input_tokens, output_tokens, ok: true, document_id }` per result; add tokens to the stats. On final failure also insert `{ ok: false, error: errorText(err).slice(0, 2000), input_tokens: 0, output_tokens: 0 }` and set `status = "extract_failed"`, `status_detail = errorText(err).slice(0, 2000)`, `failed += 1`.
    6. On success run `applyQuoteCheck(ev, doc.text)` for each initiative. Kept ones become `extractions` rows `{ document_id, data: kept, dropped_fields: dropped, model: llm.model, prompt_version: PROMPT_VERSION }`. If at least one is kept: `status = "extracted"`, `extracted += 1`, `evidence += kept count`. Otherwise `status = "not_initiative"`, `not_initiative += 1`, and `status_detail = "All initiatives failed the quote check"` when the model returned some.
    7. Write each document's rows and status in one `db.transaction`.
- steps:
  1. Write `src/extract/extractor.ts`.
  2. Write `test/extractor.test.ts` with documents inserted directly (`status: "fetched"`, `text` set) and `FakeLLM`.
- test_cases:
  - "extracts a quoted initiative": one valid initiative whose quotes appear in the text → document `extracted`, one extraction with `prompt_version` `extract_v1` and `model` `fake-llm`, one ok `llm_calls` row, stats `extracted === 1`, `evidence === 1`.
  - "drops unquoted fields": funding without a quote → the extraction's `data.funding === null` and `dropped_fields` `["funding"]`.
  - "records pages without initiatives": `{ initiatives: [] }` → `not_initiative`, no extraction.
  - "records initiatives that all fail the quote check": the name quote is not in the text → `not_initiative` with `status_detail === "All initiatives failed the quote check"`.
  - "retries an invalid reply": the first reply misses `pillars`, the second is valid → `extracted`; two `llm_calls` rows; the second user message contains `Your previous reply was invalid`.
  - "gives up after two invalid replies": → `extract_failed`, three `llm_calls` rows (2 ok results + 1 failure row), `stats.failed === 1`.
  - "records LLM errors": `new LLMError("boom")` twice → `extract_failed` with `status_detail === "boom"`.
  - "prescreens without calling the LLM": a 50-character text → `rejected` with `Too short (50 characters)`, `FakeLLM.calls` empty.
  - "formats the user message": the captured user message starts with `Source: search result\nURL: ` and contains `\n\nPage text:\n`; a 40,000-character text is cut so the message holds at most 30,000 characters of it.
  - "respects limit and concurrency": 5 documents with `limit` 3, `concurrency` 2 and a function reply → exactly 3 processed.
- verify:
  1. `cd backend && npx vitest run test/extractor.test.ts` → expect: exit 0, `Tests  10 passed (10)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: prompt text (T3 owns it); a second "summary supported by quotes" LLM check (later plan).

### T10: Resolve evidence into initiatives
- depends_on: [T3, T8]
- executor: worker
- files: `backend/src/resolve.ts` (new), `backend/test/resolve.test.ts` (new)
- read_first: `docs/scanner-mvp/design.md#entity-resolution`, `docs/scanner-mvp/prompts.md#user-messages`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/interfaces.md#embeddings`, `docs/scanner-mvp/interfaces.md#llm`
- context:
  - Exports (in this file): `type ResolveStats = { new: number; merged: number; llm_decisions: number }`, `async function resolvePending(db: Db, embedder: Embedder, llm: LLMClient, now: Date): Promise<ResolveStats>`. Constants: `AUTO_MERGE = 0.92`, `ASK_LLM_MIN = 0.8`, `MERGE_PROMPT_VERSION = "merge_v1"`, `STAGE_ORDER: Record<string, number> = { idea: 0, announced: 1, pilot: 2, scaled: 3, evaluated: 3, discontinued: 4 }`, `EVIDENCE_ORDER = ["none", "anecdote", "descriptive", "quasi_experimental", "rct", "systematic_review"]`.
  - Helpers (exported, tested): `initiativeText(name: string, summary: string | null, country: string | null): string` returns `` `${name}. ${summary ?? ""} (${country ?? "unknown country"})` ``; `nameKey(name: string): string` returns the lower-cased name with every character that is not a letter or digit removed (`name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")`).
  - Imports (don't redefine): `initiatives`, `extractions`, `initiativeEvents`, `llmCalls` tables and the `Initiative` type from `./db/schema.ts`; `Db` from `./db/index.ts`; `Embedder`, `toBlob`, `fromBlob`, `cosineTopK` from `./embed.ts`; `LLMClient`, `LLMError`, `loadPrompt` from `./llm.ts`; `EvidenceSchema`, `Evidence` from `./extract/schema.ts`.
  - Flow: load every initiative's id, `nameKey(name)`, country and embedding once into parallel arrays; a null embedding becomes a zero vector of length `embedder.dim` (so the row can still merge by exact name but never by similarity). Keep the in-memory country up to date when a merge fills it. For each extraction with `initiative_id` null, by id: `ev = EvidenceSchema.parse(ex.data)`; `vec = (await embedder.embed([initiativeText(ev.initiative_name, ev.what_it_does, ev.country)]))[0]`. Countries are compatible when equal or either is null. Then apply the rules of `design.md#entity-resolution` in order (exact name key with compatible country, taking the lowest id when several match; then the best match ≥ `AUTO_MERGE` among compatible-country candidates; then the LLM on each of the top 3 compatible-country candidates with similarity ≥ `ASK_LLM_MIN`, best first (filter by country first, then take 3); then create).
  - LLM merge question: `system = loadPrompt("merge_v1")`, user in the `merge_v1` format from `prompts.md#user-messages` (missing values print as `unknown`). Insert an `llm_calls` row `{ purpose: "merge", model: llm.model, prompt_version: MERGE_PROMPT_VERSION, input_tokens, output_tokens, ok: true, initiative_id: candidate id }` per call (`ok: false`, tokens 0 and `error: err.message` on `LLMError`, which counts as "not same"). `llm_decisions` counts calls. `data.same` must be the boolean `true` to merge.
  - Create: insert an initiative with `name: ev.initiative_name`, `country`, `implementing_org`, `summary: ev.what_it_does`, `problem_addressed`, `target_population`, `pillars`, `areas`, `professional_tasks`, `ecosystem_mechanisms`, `tech_types`, `partners`, `vendors`, `funders`, `risks: ev.risks_noted`, `stage`, `evidence_level`, `start_date`, `scale`, `funding`, `outcomes_claimed`, `embedding: toBlob(vec)`, `first_seen_at: now`, `updated_at: now`, `needs_scoring: true`, plus an event `{ kind: "first_seen", to_stage: ev.stage, document_id: ex.document_id, occurred_at: now }`; append it to the in-memory candidate arrays so later extractions in the same call can merge into it.
  - Merge: fill null scalars (`country`, `implementing_org`, `summary` from `what_it_does`, `problem_addressed`, `target_population`, `start_date`, `scale`, `funding`, `outcomes_claimed`); union list fields keeping existing order, then new items (`risks` with `risks_noted`); `evidence_level` becomes the higher in `EVIDENCE_ORDER`; when `ev.stage` is set and (`stage` is null or `STAGE_ORDER[ev.stage] > STAGE_ORDER[stage]`), add `{ kind: "stage_change", from_stage: old, to_stage: ev.stage, document_id, occurred_at: now }` and set the stage. Always add an `evidence_added` event; set `needs_scoring: true`, `updated_at: now`. The initiative's embedding does not change.
  - Set `ex.initiative_id`; write each extraction's changes in one `db.transaction`.
- steps:
  1. Write `src/resolve.ts`.
  2. Write `test/resolve.test.ts` using `testDb()`, `new HashEmbedder(256)` and `FakeLLM`. To control similarity exactly, tests may define a small stub embedder in the test file that returns given vectors.
- test_cases:
  - "creates a new initiative": one extraction → one initiative with fields copied, embedding set, a `first_seen` event, `stats.new === 1`, and the extraction's `initiative_id` set.
  - "merges an exact name": `"FamilyLink"` and `"Family-Link"` with the same country merge without an LLM call.
  - "keeps exact names in different countries apart": same name, `GB` vs `NZ`, low similarity → two initiatives.
  - "merges high similarity": a stub embedder giving cosine 0.95 with compatible countries merges with no LLM call.
  - "asks the LLM in the grey zone": cosine 0.85 and a FakeLLM reply `{ same: true, reason: "x" }` merges; `llm_decisions === 1`; one `llm_calls` row with `purpose` `merge`.
  - "creates when the LLM says different": cosine 0.85 and `{ same: false }` creates a new initiative.
  - "treats LLM errors as different": an `LLMError` creates a new initiative and records `ok: false`.
  - "merges fields and moves the stage forward": an existing `pilot` with `funding` null; merging `scaled` evidence with funding adds a `stage_change` event (`pilot` → `scaled`), fills funding, unions `tech_types`, keeps the higher evidence level, sets `needs_scoring`.
  - "never moves the stage back": existing `scaled`, new `pilot` → stage stays `scaled`, no `stage_change` event.
  - "merges within one batch": two extractions about the same new initiative in one call produce one initiative with two extractions.
  - "helpers": `nameKey("Family-Link 2.0") === "familylink20"`; `initiativeText("X", null, null) === "X.  (unknown country)"`.
- verify:
  1. `cd backend && npx vitest run test/resolve.test.ts` → expect: exit 0, `Tests  11 passed (11)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: duplicate review items and manual merging; re-embedding existing initiatives.

### T11: Score initiatives and suggest labels
- depends_on: [T3, T2]
- executor: worker
- files: `backend/src/score.ts` (new), `backend/test/score.test.ts` (new)
- read_first: `docs/scanner-mvp/design.md#scoring`, `docs/scanner-mvp/prompts.md#user-messages`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/interfaces.md#embeddings`, `docs/scanner-mvp/interfaces.md#llm`
- context:
  - Export: `async function scoreInitiatives(db: Db, llm: LLMClient, now: Date, concurrency = 8): Promise<number>` (the number scored). Constants: `ASSESS_PROMPT_VERSION = "assess_v1"`, `WEIGHTS = { relevance: 0.35, novelty: 0.2, evidence: 0.15, maturity: 0.1, transferability: 0.2 }`, `EVIDENCE_SCORE: Record<string, number> = { none: 1, anecdote: 2, descriptive: 3, quasi_experimental: 4, rct: 5, systematic_review: 5 }` (null → 1), `MATURITY_SCORE: Record<string, number> = { idea: 1, announced: 2, pilot: 3, scaled: 5, evaluated: 4, discontinued: 2 }` (null → 1), `SG_TWIN_SIM = 0.8`, `NEW_DAYS = 14`.
  - zod schema for the LLM reply (in this file):
    ```ts
    const ScoreWithReason = z.object({ score: z.number().int().min(1).max(5), reason: z.string() });
    const AssessmentSchema = z.object({
      relevance: ScoreWithReason,
      transferability: ScoreWithReason,
      checklist: z.array(z.object({
        item: z.enum(codes(CHECKLIST_ITEMS)), answer: z.enum(CHECKLIST_ANSWERS), note: z.string().default(""),
      })).default([]),
      risk_level: z.enum(codes(RISK_LEVELS)),
      risk_reasons: z.array(z.string()).default([]),
    });
    ```
    `codes`, `CHECKLIST_ITEMS`, `CHECKLIST_ANSWERS`, `RISK_LEVELS` come from `./taxonomy.ts`.
  - Pure helpers (exported, tested), each returning `[score, reason]`: `evidenceComponent(level: string | null)` with reason `` `Evidence level: ${level ?? "not stated"}` ``; `maturityComponent(stage: string | null)` with reason `` `Stage: ${stage ?? "not stated"}` ``; `noveltyComponent(country: string | null, firstSeenAt: Date, sgTwinName: string | null, now: Date)` returning `[1, "Singapore initiative (baseline)"]` for `SG` (this rule wins over a twin), `[1, \`Similar to '${sgTwinName}' in Singapore\`]` when a twin is given, `[5, \`First seen ${day(firstSeenAt)}\`]` within `NEW_DAYS` days of `now`, else `[3, \`Tracked since ${day(firstSeenAt)}\`]`, where `day(d)` is `DD Mon YYYY` in UTC with a two-digit day (`03 Dec 2026`). Also `priority(scores: Record<string, number>): number` (weighted sum, rounded to 2 decimals with `Math.round(x * 100) / 100`) and `suggestLabel(country: string | null, scores: Record<string, number>, reasons: Record<string, string>, prio: number): [label: string, confidence: number, reason: string]` implementing the four rules in `design.md#scoring` with the reasons `` `Low relevance: ${reasons.relevance}` ``, `` `Priority ${prio.toFixed(2)} is at or above 4.0` ``, `` `Priority ${prio.toFixed(2)} is below 4.0` ``; rule 1's reason is `reasons.novelty`.
  - Imports (don't redefine): `initiatives`, `extractions`, `llmCalls` tables and `Initiative` type from `./db/schema.ts`; `Db` from `./db/index.ts`; `fromBlob`, `cosineTopK` from `./embed.ts`; `LLMClient`, `LLMError`, `LLMResult`, `loadPrompt` from `./llm.ts`; `mapLimit` from `./util.ts`. Upstream contracts used:
    ```ts
    export function fromBlob(blob: Uint8Array): Float32Array;   // initiatives.embedding holds these bytes, already L2-normalised
    export function cosineTopK(query: Float32Array, matrix: Float32Array[], k: number): [number, number][];   // [row index, similarity], best first
    export interface LLMClient { readonly model: string; completeJson(req: { system: string; user: string; maxTokens?: number }): Promise<LLMResult>; }
    export type LLMResult = { data: Record<string, unknown>; model: string; input_tokens: number; output_tokens: number };
    ```
  - `extractions.data.supporting_quotes` is a `Record<string, string>` of field name → quote. "Newest extractions" means `created_at` desc, then `id` desc; collect `{ field, quote }` items until 10.
  - `llm_calls` rows: `purpose: "assess"`, `model: llm.model`, `prompt_version: ASSESS_PROMPT_VERSION`, `initiative_id`; on success tokens from the result and `ok: true`; on failure `ok: false`, `error: message.slice(0, 2000)`, tokens from the result when the LLM replied (validation error) else 0.
  - Flow: initiatives with `needs_scoring`. SG twins: a matrix of initiatives with `country = "SG"` that have embeddings; for a non-SG initiative with an embedding, the best match ≥ `SG_TWIN_SIM` (skipping itself) gives the twin's name. SG initiatives skip the LLM (relevance and transferability `3`, reason `"Singapore baseline, not assessed"`, checklist `[]`, risk level null). Others get one `assess_v1` call (user message `JSON.stringify(payload, null, 2)` per `prompts.md#user-messages`) through `mapLimit(..., concurrency, ...)`; a `ZodError` or `LLMError` writes `ok: false` and leaves `needs_scoring: true` (not counted). On success store `scores` (all five numbers), `score_reasons` (five strings), `checklist`, `risk_level`, `risk_reasons`, `priority`, `suggested_label`, `suggested_confidence`, `suggested_reason`, `needs_scoring: false`, and write the `llm_calls` row. Database writes happen after the calls, one `db.transaction` per initiative.
- steps:
  1. Write `src/score.ts`.
  2. Write `test/score.test.ts`.
- test_cases:
  - "computes components": `evidenceComponent("rct")` is `[5, "Evidence level: rct"]`; `evidenceComponent(null)` is `[1, "Evidence level: not stated"]`; `maturityComponent("evaluated")` is `[4, "Stage: evaluated"]`.
  - "computes novelty": the four cases, with `firstSeenAt` 3 days and 30 days before `now`.
  - "computes priority": all scores 5 → `5`; relevance 4, novelty 5, evidence 3, maturity 3, transferability 4 → `3.95`.
  - "suggests labels": SG → `known_in_sg` with 0.9; relevance 2 → `not_relevant` with 0.85 and reason starting `Low relevance: `; priority 4.4 → `shortlist` with confidence 0.7; priority 3.0 → `file` with 0.95.
  - "scores with the LLM": a GB initiative and a FakeLLM reply (relevance 5, transferability 4, risk medium, 5 checklist items) → `needs_scoring === false`, `scores` has 5 keys, `priority` set, an `assess` `llm_calls` row; the user message parses as JSON with a `name` key.
  - "skips the LLM for Singapore": an SG initiative is scored with no LLM call and `suggested_label === "known_in_sg"`.
  - "marks Singapore twins": a GB initiative whose embedding equals an SG initiative's gets novelty 1 with reason `Similar to '<SG name>' in Singapore` and suggestion `known_in_sg`.
  - "leaves invalid assessments for retry": a reply missing `relevance` leaves `needs_scoring === true`, returns 0, and records `ok: false`.
- verify:
  1. `cd backend && npx vitest run test/score.test.ts` → expect: exit 0, `Tests  8 passed (8)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: few-shot examples and fitted weights (later plans).

### T12: Build the weekly review queue
- depends_on: [T2]
- executor: worker
- files: `backend/src/queue.ts` (new), `backend/test/queue.test.ts` (new)
- read_first: `docs/scanner-mvp/design.md#weekly-review-queue`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/references/backend-libs.md#node-and-typescript`
- context:
  - Exports: `weekStartFor(now: Date, tz: string): string` — `Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(tz).toPlainDate()`, minus `dayOfWeek − 1` days, as `YYYY-MM-DD`; `weekStartUtc(weekStart: string, tz: string): Date` — `new Date(Temporal.PlainDate.from(weekStart).toZonedDateTime({ timeZone: tz }).epochMilliseconds)`; `buildQueue(db: Db, weekStart: string, size: number, rng: () => number, replacePending = false): number` (items created).
  - Imports: `initiatives`, `queueItems` tables from `./db/schema.ts`; `Db` from `./db/index.ts`; `sample` from `./util.ts`. Tests use `seededRandom(seed: number): () => number` from `src/util.ts` and `testDb()` from `test/helpers.ts`.
  - Rules in `design.md#weekly-review-queue`. With `replacePending` false and any item already in the week, return 0. With `replacePending` true, delete the week's `pending` items, then fill `size − doneCount` slots; done items keep their positions and new positions continue after the highest remaining one. "Never queued before" means no queue item for the initiative in any week, after the deletion.
  - Group sizes come from `slots` (`size` when the week is empty, `size − doneCount` on a rebuild): top `Math.round(slots * 0.6)`, uncertain `Math.round(slots * 0.25)`, explore `slots − top − uncertain`. Pick top, then uncertain, then explore; any group short of candidates is filled with the next items in top order (reason `top`), until `slots` items or no eligible initiatives remain.
  - Explore: candidates with `priority < 3` not already chosen, sorted by id, then `sample(candidates, n, rng)`.
  - Uncertain order: `suggested_confidence` asc, then `priority` desc, then `id` desc.
  - Insert all new items in one `db.transaction`, together with the deletion.
- steps:
  1. Write `src/queue.ts`.
  2. Write `test/queue.test.ts`.
- test_cases:
  - "finds the local Monday": `weekStartFor(new Date("2026-12-20T17:00:00Z"), "Asia/Singapore")` (Monday 01:00 in Singapore) is `"2026-12-21"`; `new Date("2026-12-20T15:00:00Z")` gives `"2026-12-14"`.
  - "converts the week start to UTC": `weekStartUtc("2026-12-21", "Asia/Singapore").toISOString()` is `"2026-12-20T16:00:00.000Z"`.
  - "mixes top, uncertain and explore": 60 eligible initiatives with varied priority and confidence, size 35 → 21 `top`, 9 `uncertain`, 5 `explore`; positions 1..35; tops are the 21 highest priorities in order; explore items all have priority < 3.
  - "excludes ineligible initiatives": labelled, unscored, `known_in_sg` and previously queued initiatives are not queued.
  - "fills short groups from top": 10 eligible, none below 3, size 35 → 10 items, none `explore`.
  - "leaves a filled week alone": a second call for the same week returns 0.
  - "rebuilds pending items and keeps done ones": 5 items with 2 `done`; rebuild with size 5 → the 2 done items keep their positions, 3 new pending items follow with higher positions, and the deleted pending initiatives are not treated as previously queued.
  - "explores deterministically with a seed": two runs with `seededRandom(1)` on copies of the data pick the same explore ids.
- verify:
  1. `cd backend && npx vitest run test/queue.test.ts` → expect: exit 0, `Tests  8 passed (8)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: active learning beyond the fixed mix; possible-duplicate items.

### T13: Add local accounts, passwords and sessions
- depends_on: [T2]
- executor: worker
- review: opus
- files: `backend/src/auth.ts` (new), `backend/test/auth.test.ts` (new)
- read_first: `docs/scanner-mvp/interfaces.md#auth`, `docs/scanner-mvp/interfaces.md#models`
- context:
  - Signatures, `hashPassword` and `verifyPassword` (verbatim) and messages are in `interfaces.md#auth`. Imports: `users`, `sessions` tables and the `User` type from `./db/schema.ts`; `Db` from `./db/index.ts`; `ROLES` from `./taxonomy.ts`; `InputError` from `./util.ts`.
  - `createUser` validates in this order: username pattern, password length, role, duplicate username. It stores `password_hash`, and returns the inserted user.
  - `authenticate` returns null for an unknown user or a wrong password. For an unknown user it still calls `verifyPassword` once against a fixed dummy hash (computed once with `hashPassword` and kept in a module variable), so timing does not reveal which usernames exist.
  - `createSession`: `token = randomBytes(32).toString("base64url")`; insert `{ token_hash: sha256 hex of token, user_id, created_at: now, expires_at: now + days × 86,400,000 ms }`; return the raw token.
  - `userForToken`: look up by hash; null if missing or `expires_at <= now`; an expired row is deleted when found.
  - `deleteSession`: delete the row for the token's hash if present.
- steps:
  1. Write `src/auth.ts`.
  2. Write `test/auth.test.ts`.
- test_cases:
  - "hashes and verifies passwords": the hash starts with `$argon2id$v=19$m=19456,t=2,p=1$` and differs from the password; verification works with the right password, fails with a wrong one and with a string that is not a hash.
  - "validates new users": each of the four `InputError` messages from `interfaces.md#auth` is thrown for `"Al"`, a 9-character password, role `"admin"`, and a repeated username.
  - "authenticates": the right password returns the user; a wrong password and an unknown username return null.
  - "round-trips a session": `createSession` returns a token not stored in plain text (the row's `token_hash` is its SHA-256 hex); `userForToken` returns the user before expiry.
  - "expires sessions": at `now + 31 days` `userForToken` returns null and the row is gone.
  - "deletes sessions": after `deleteSession`, `userForToken` returns null.
- verify:
  1. `cd backend && npx vitest run test/auth.test.ts` → expect: exit 0, `Tests  6 passed (6)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: HTTP routes (T14); password reset; login rate limiting.

### T14: Add the API app, auth routes and static serving
- depends_on: [T13, T24]
- executor: worker
- review: opus
- files: `backend/src/api/app.ts` (new), `backend/src/api/deps.ts` (new), `backend/src/api/routes-auth.ts` (new), `backend/src/api/routes-read.ts` (new), `backend/src/api/routes-review.ts` (new), `backend/test/api-auth.test.ts` (new)
- read_first: `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/interfaces.md#auth`, `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/design.md#api-and-dashboard`, `docs/scanner-mvp/references/backend-libs.md#fastify`
- context:
  - T13 provides in `src/auth.ts` (import, don't redefine):
    ```ts
    export const SESSION_COOKIE = "ts_session";
    export function authenticate(db: Db, username: string, password: string): User | null;
    export function createSession(db: Db, user: User, days: number, now: Date): string;
    export function userForToken(db: Db, token: string, now: Date): User | null;
    export function deleteSession(db: Db, token: string): void;
    export function createUser(db: Db, username: string, password: string, role: string): User;   // tests
    ```
  - T24 provides in `src/api/schemas.ts`: `LoginRequestSchema`, the `Me` type (`{ id, username, role }`), `iso`, `toSummary` and every other schema and response type. Import them; don't redefine.
  - `api/deps.ts` exactly as in `interfaces.md#api-app`: `AppContext`, `HttpError`, `currentUser` (reads `req.cookies[SESSION_COOKIE]`, calls `userForToken(ctx.db, token, ctx.nowFn())`), `requireReviewer`, `parseOr422`.
  - `createApp(settings, db, nowFn = utcnow)`: `Fastify({ logger: false })`; `await app.register(cookie)`; the error handler from `interfaces.md#api-app`; then `registerAuthRoutes`, `registerReadRoutes`, `registerReviewRoutes` with `ctx = { settings, db, nowFn }`. `routes-read.ts` and `routes-review.ts` export their register functions with empty bodies in this task (T15 and T16 fill them). Static serving only when `settings.staticDir` is set and `join(staticDir, "index.html")` exists: `await app.register(fastifyStatic, { root: resolve(staticDir), wildcard: false })`. Not-found handler: a path equal to `/api` or starting with `/api/`, or any method other than GET → 404 `{ detail: "Not Found" }`; else, with static serving on, `reply.sendFile("index.html")`, otherwise 404 `{ detail: "Not Found" }`. `createApp` must not call `app.ready()` or `listen` (tests add routes afterwards).
  - `routes-auth.ts`: `POST /api/auth/login` (body through `parseOr422(LoginRequestSchema, req.body)`) → `authenticate`; failure → 401 `Invalid username or password`; success → `createSession(db, user, settings.sessionDays, nowFn())`, `reply.setCookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: settings.sessionDays * 86400, secure: settings.cookieSecure })`, return `Me`. `POST /api/auth/logout` → `deleteSession` when the cookie is present, `reply.clearCookie(SESSION_COOKIE, { path: "/" })`, 204. `GET /api/auth/me` → `Me` of `currentUser`.
  - Other imports: `Settings` from `../config.ts`; `Db`, `utcnow` from `../db/index.ts`; `User` type from `../db/schema.ts`.
  - Tests: `createApp(testSettings({ staticDir: ... }), testDb(), () => now)` with `now` a variable the test can move; users from `createUser`; requests with `app.inject`, passing the session as `cookies: { ts_session: token }` taken from the login response's `cookies`.
- steps:
  1. Write `api/deps.ts`, `api/routes-auth.ts`, the stub `api/routes-read.ts` and `api/routes-review.ts`, and `api/app.ts`.
  2. Write `test/api-auth.test.ts`.
- test_cases:
  - "signs in and sets the cookie": correct credentials → 200 `{ id, username, role }`; the `set-cookie` header contains `ts_session=`, `HttpOnly`, `SameSite=Lax`, `Max-Age=2592000`, `Path=/`, and not `Secure`.
  - "rejects a wrong password": 401 `{ detail: "Invalid username or password" }`.
  - "rejects a malformed login": `{ username: 1 }` → 422 with a `detail` string.
  - "requires a session for me": no cookie → 401 `{ detail: "Not signed in" }`; after login → 200 with the username.
  - "signs out": after logout `GET /api/auth/me` with the old cookie returns 401 and the session row is gone.
  - "expires sessions": `now` moved 31 days ahead → 401.
  - "requires a reviewer": a route added in the test (`app.get("/api/test-reviewer", async (req) => { requireReviewer(ctx, req); return { ok: true }; })` with the same `ctx` values) returns 403 `Reviewer role required` for a viewer and 200 for a reviewer.
  - "serves the dashboard": a `staticDir` with `index.html` and `assets/app.js` → `GET /` and `GET /library` return the index HTML, `GET /assets/app.js` returns the JS, `GET /api/nope` returns 404 JSON, `GET /..%2f..%2fetc%2fpasswd` returns the index HTML.
  - "serves no dashboard without a static dir": with `staticDir` null, `GET /` returns 404.
- verify:
  1. `cd backend && npx vitest run test/api-auth.test.ts` → expect: exit 0, `Tests  9 passed (9)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: read and review endpoints (T15, T16); `schemas.ts` (T24); CORS (the dashboard is same-origin).

### T24: Add the API request schemas and response types
- depends_on: [T2]
- executor: worker
- files: `backend/src/api/schemas.ts` (new), `backend/test/schemas.test.ts` (new)
- read_first: `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/interfaces.md#models`
- context:
  - `api/schemas.ts` exports:
    - The request schemas `LoginRequestSchema`, `LabelRequestSchema`, `LibraryQuerySchema` and their types `LabelRequest`, `LibraryQuery`, verbatim from `interfaces.md#http-api` (`codes`, `LABELS`, `REASON_CODES` from `../taxonomy.ts`).
    - Every response type in `interfaces.md#http-api`, with the same names and fields, as exported `type`s: `Me`, `CodeLabel`, `Meta`, `Scores`, `InitiativeSummary`, `EvidenceItem`, `TimelineEvent`, `LabelEntry`, `ChecklistEntry`, `InitiativeDetail`, `InitiativePage`, `Overview`, `QueueEntry`, `ReviewQueue`.
    - `iso(d: Date | null): string | null` — `d.toISOString().replace(/\.\d{3}Z$/, "Z")`; null stays null.
    - `toSummary(i: Initiative, evidenceCount: number): InitiativeSummary` — copies the fields of the same names; `first_seen_at: iso(i.first_seen_at)!`; `evidence_count: evidenceCount`. `Initiative` is the row type from `../db/schema.ts`.
- steps:
  1. Write `src/api/schemas.ts`.
  2. Write `test/schemas.test.ts`.
- test_cases:
  - "formats ISO times": `iso(new Date(Date.UTC(2026, 11, 21, 3, 0, 0, 123)))` is `"2026-12-21T03:00:00Z"`; `iso(null)` is null.
  - "builds a summary": an inserted initiative with pillars, scores and `first_seen_at` 2026-12-21 03:00 UTC gives a summary with the same id, name, pillars, scores, `first_seen_at === "2026-12-21T03:00:00Z"` and the given `evidence_count`.
  - "validates label requests": `{ label: "maybe" }` and `{ label: "file", reason_code: "nope" }` fail `safeParse`; `{ label: "file" }` gives `reason_code === null` and `note === null`; a 2,001-character note fails.
  - "validates library queries": `{}` gives `sort "priority"`, `page 1`, `page_size 25`; `{ page: "2", page_size: "10" }` gives numbers; `{ page_size: "0" }` and `{ sort: "x" }` fail.
- verify:
  1. `cd backend && npx vitest run test/schemas.test.ts` → expect: exit 0, `Tests  4 passed (4)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: routes (T14–T16).

### T15: Add the read API: overview, initiatives, meta and snapshots
- depends_on: [T14, T12, T24]
- executor: worker
- spec: outcome
- files: `backend/src/api/routes-read.ts`, `backend/test/api-read.test.ts` (new)
- read_first: `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/interfaces.md#auth`, `docs/scanner-mvp/interfaces.md#taxonomy`, `docs/scanner-mvp/references/backend-libs.md#drizzle-orm-with-better-sqlite3`
- context:
  - Outcome: `GET /api/meta`, `/api/overview`, `/api/initiatives`, `/api/initiatives/:id` and `/api/documents/:id/snapshot` return the shapes and follow the rules in `interfaces.md#http-api`, for signed-in users only.
  - T14 provides (import, don't redefine): `registerReadRoutes(app, ctx)` already declared in `api/routes-read.ts` with an empty body; `AppContext`, `HttpError`, `currentUser`, `parseOr422` from `./deps.ts`. T24 provides every response type plus `LibraryQuerySchema`, `iso` and `toSummary` in `./schemas.ts`. T12 provides `weekStartFor(now, tz): string` and `weekStartUtc(weekStart, tz): Date` in `../queue.ts`. Taxonomy objects from `../taxonomy.ts`; `snapshotDir(settings)` from `../config.ts`.
  - "Now" is `ctx.nowFn()`; the timezone is `ctx.settings.timezone`.
  - Test setup: `db = testDb()`, `settings = testSettings()` (from `test/helpers.ts`), `app = await createApp(settings, db, () => now)` (`src/api/app.ts`); users from `createUser(db, "kyle", "longenough1", "reviewer")` (and a `viewer`) and a token from `createSession(db, user, 30, now)` (`src/auth.ts`); requests with `app.inject({ method, url, cookies: { ts_session: token } })`.
  - `/api/meta` builds each list from the taxonomy objects as `{ code, name }` in key order; labels add `key` from `LABEL_KEYS`; `checklist_items` from `CHECKLIST_ITEMS`. A `snapshot_path` that resolves outside the snapshot folder is treated as missing (404 `Snapshot not found`). Label lists order by `created_at` desc, then `id` desc.
  - JSON list filters use `like(initiatives.pillars, \`%"${code}"%\`)` (same for `tech_types`). `q` uses `like(sql\`lower(${column})\`, \`%${q.toLowerCase()}%\`)` over `name`, `summary` and `implementing_org`, ORed. `label=unlabelled` means `label` is null. Sorting: `priority` → `sql\`${initiatives.priority} is null\``, then `priority desc`, then `id desc`; `recent` → `first_seen_at desc, id desc`; `name` → `lower(name) asc, id desc`. Query parameters go through `parseOr422(LibraryQuerySchema, req.query)` (422 on a bad `page`, `page_size` or `sort`).
  - `evidence_count` comes from one grouped count query per page (`count()` grouped by `extractions.initiative_id` with `inArray` over the page's ids), not one query per row.
  - Detail: evidence joins extractions → documents → sources (for `source_name`); `quotes` = that extraction's `data.supporting_quotes`; `has_snapshot` = `snapshot_path !== null`; newest `fetched_at` first. Timeline oldest first; labels newest first with `username` from `users`. 404 `Initiative not found`.
  - Snapshot: path = `join(snapshotDir(settings), doc.snapshot_path)`, which must stay inside the snapshot folder; reply with the file's bytes, `reply.type(doc.content_type || "application/octet-stream")`, and headers `Content-Security-Policy: sandbox` and `X-Content-Type-Options: nosniff`; 404 `Snapshot not found` when the document, its `snapshot_path` or the file is missing.
  - Overview rules in `interfaces.md#http-api` ("Rules behind the numbers"). `new_by_pillar`: the 12 weeks ending with the current one, oldest first (week starts from `Temporal.PlainDate.from(weekStart).subtract({ weeks: n })`), counting initiatives by `first_seen_at` per pillar (an initiative with two pillars counts in both). `last_run`: the newest run by `started_at`; `new_documents` and `initiatives_new` from its `stats` (0 when missing).
- steps:
  1. Implement the five endpoints in `api/routes-read.ts`.
  2. Write `test/api-read.test.ts` with a fixed `nowFn` (`new Date("2026-12-23T04:00:00Z")`, a Wednesday) and rows inserted directly.
- test_cases:
  - "requires a session": each of the five endpoints returns 401 without a session.
  - "returns meta": labels carry keys `"1"`–`"5"` in taxonomy order; `countries` is the sorted distinct initiative countries.
  - "counts the overview": initiatives first seen this week and last week, one `stage_change` event this week, 3 pending and 1 done queue item this week, one `shortlist` and one `trial_candidate` label → the right `new_this_week`, `updates_this_week === 1`, `to_review === 3`, `review_minutes_left === 5`, `shortlisted === 2`; `top_picks` ordered by priority; `new_by_pillar` has 12 entries ending with `week_start === "2026-12-21"`.
  - "filters the overview by pillar": `?pillar=C` counts only pillar C initiatives in `new_this_week` and `top_picks`.
  - "shows the last run": the newest run's status and stats appear; no runs gives `last_run === null`.
  - "filters initiatives": `q` (case-insensitive, matches the organisation), `pillar`, `country`, `stage`, `tech`, `label=unlabelled` and `label=shortlist` each narrow the list correctly.
  - "sorts and pages initiatives": `sort=priority` puts null priority last; `sort=recent` and `sort=name` order correctly; `page=2&page_size=2` returns the right slice and `total`; `page_size=0` → 422.
  - "returns initiative detail": evidence with quotes, `source_name` and `has_snapshot`, timeline oldest first, labels newest first with usernames, and `evidence_count` matching.
  - "returns 404 for a missing initiative": `{ detail: "Initiative not found" }`.
  - "serves snapshots": a file under the snapshot folder comes back with its content type and `content-security-policy: sandbox`; a document without `snapshot_path` → 404 `Snapshot not found`.
- verify:
  1. `cd backend && npx vitest run test/api-read.test.ts` → expect: exit 0, `Tests  10 passed (10)`
  2. `cd backend && npm test` → expect: exit 0, all tests pass
  3. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: review endpoints (T16); `schemas.ts` (T24 owns it; every type this task needs is already there).

### T16: Add the review API: queue, label and undo
- depends_on: [T14, T12, T24]
- executor: worker
- files: `backend/src/api/routes-review.ts`, `backend/test/api-review.test.ts` (new)
- read_first: `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/interfaces.md#auth`
- context:
  - T14 provides (import, don't redefine): `registerReviewRoutes(app, ctx)` already declared in `api/routes-review.ts` with an empty body; `AppContext`, `HttpError`, `currentUser`, `requireReviewer`, `parseOr422` from `./deps.ts`. T24 provides `ReviewQueue`, `QueueEntry`, `InitiativeSummary`, `LabelRequestSchema` and `toSummary(initiative, evidenceCount)` in `./schemas.ts`. T12 provides `weekStartFor` in `../queue.ts`.
  - `GET /api/review/queue` (any signed-in user): `week = weekStartFor(ctx.nowFn(), settings.timezone)`; that week's items ordered by `position`, each with `toSummary(initiative, evidenceCount)`; `total`, `done`, `minutes_left = Math.ceil(pending * 1.5)`.
  - `POST /api/initiatives/:id/label` (`requireReviewer`, body through `parseOr422(LabelRequestSchema, req.body)`): 404 `Initiative not found`; in one `db.transaction`: insert a label `{ initiative_id, user_id, label, reason_code, note, suggested_label: initiative.suggested_label, created_at: now }`; set the initiative's `label` and `labelled_at = now`; this week's queue item for the initiative, if any, becomes `done`. Return the summary.
  - `DELETE /api/initiatives/:id/label` (`requireReviewer`): 404 as above; no labels → 409 `No label to undo`; in one transaction: delete the newest label (highest `created_at`, then `id`); set the initiative's `label` to the next newest label or null (`labelled_at` to its `created_at` or null); when the label becomes null, this week's queue item goes back to `pending`. Return the summary.
  - Invalid `label` or `reason_code` values give 422 through `LabelRequestSchema`.
  - `evidenceCount` is the number of `extractions` rows for the initiative. "Newest" and "next newest" label order by `created_at` desc, then `id` desc.
  - Test setup: `db = testDb()`, `settings = testSettings()` (from `test/helpers.ts`), `app = await createApp(settings, db, () => now)` (`src/api/app.ts`); users from `createUser(db, "kyle", "longenough1", "reviewer")` (and a `viewer`) and a token from `createSession(db, user, 30, now)` (`src/auth.ts`); requests with `app.inject({ method, url, cookies: { ts_session: token } })`.
- steps:
  1. Implement the three endpoints in `api/routes-review.ts`.
  2. Write `test/api-review.test.ts` with a fixed `nowFn`.
- test_cases:
  - "returns the queue": 3 items (1 done) → `total === 3`, `done === 1`, `minutes_left === 3`, items in position order with `initiative.name`.
  - "hides other weeks": items from last week are not returned.
  - "labels and marks done": POST `{ label: "shortlist" }` → 200 with `label === "shortlist"`; a label row with `suggested_label` copied; the queue item is `done`.
  - "stores reason and note": both are saved on the label row.
  - "validates labels": `{ label: "maybe" }` → 422; `{ label: "file", reason_code: "nope" }` → 422; an unknown id → 404.
  - "refuses viewers": a viewer gets 403 `Reviewer role required` on POST and DELETE.
  - "undoes to the previous label": labels `file` then `shortlist`; DELETE → `label === "file"`, the queue item stays `done`.
  - "undoes to none and reopens": one label; DELETE → `label === null`, queue item `pending`.
  - "refuses undo without a label": 409 `{ detail: "No label to undo" }`.
- verify:
  1. `cd backend && npx vitest run test/api-review.test.ts` → expect: exit 0, `Tests  9 passed (9)`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: editing initiative fields; bulk labelling.

### T17: Wire the pipeline run
- depends_on: [T5, T6, T9, T10, T11, T12, T14, T16]
- executor: worker
- spec: outcome
- files: `backend/src/pipeline.ts` (new), `backend/test/pipeline.test.ts` (new)
- read_first: `docs/scanner-mvp/design.md#pipeline-run`, `docs/scanner-mvp/interfaces.md#pipeline-stages`, `docs/scanner-mvp/interfaces.md#settings`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/interfaces.md#embeddings`, `docs/scanner-mvp/interfaces.md#llm`, `docs/scanner-mvp/interfaces.md#fetcher`, `docs/scanner-mvp/interfaces.md#evidence`, `docs/scanner-mvp/interfaces.md#auth`, `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/interfaces.md#http-api`
- context:
  - Outcome: `runPipeline` runs every stage in order, records a run with stats, never rejects, and refuses to overlap a running run.
  - Upstream functions (import, don't redefine), with their modules under `src/`: `discoverFeeds` (`discover/feeds.ts`), `discoverQueries` (`discover/search.ts`), `fetchPending` (`fetch/documents.ts`), `Fetcher`, `GDELT_HOST` (`fetch/http.ts`), `extractPending` (`extract/extractor.ts`), `resolvePending` (`resolve.ts`), `scoreInitiatives` (`score.ts`), `weekStartFor`, `buildQueue` (`queue.ts`), `DeepSeekClient`, `FakeLLM`, `loadPrompt` (`llm.ts`), `TransformersEmbedder`, `HashEmbedder` (`embed.ts`), `Settings`, `snapshotDir`, `modelCacheDir` (`config.ts`), `Db`, `utcnow` (`db/index.ts`), `runs`, `llmCalls` tables (`db/schema.ts`). Tests also use `createUser` (`auth.ts`) and `createApp` (`api/app.ts`). Signatures are in the `read_first` sections.
  - `runPipeline(db, settings, deps = {})` (types in `interfaces.md#pipeline-stages`):
    1. `now = (deps.nowFn ?? utcnow)()`. If a run with `status = "running"` started after `now − 6 h` exists, return `{ run_id: null, status: "skipped", stats: {}, error: "Another run is in progress" }`. Else insert a run `{ status: "running", started_at: now }`. Note `maxLlmId` = the highest `llm_calls.id` so far (0 if none).
    2. Inside `try`, defaults when not injected: `new Fetcher({ userAgent: settings.userAgent, timeoutS: settings.requestTimeoutS, perDomainDelayS: settings.perDomainDelayS, domainDelays: { [GDELT_HOST]: 6 } })`; `new DeepSeekClient({ apiKey: settings.deepseekApiKey, baseUrl: settings.deepseekBaseUrl, model: settings.deepseekModel })`, but when the key is empty throw `new Error("DEEPSEEK_API_KEY is not set")`; `new TransformersEmbedder(settings.embedModel, modelCacheDir(settings), settings.embedDtype)`; `Math.random`.
    3. Stages in the order of `design.md#pipeline-run`: `discoverFeeds(db, fetcher, now, settings.maxItemsPerSource)`, `discoverQueries(db, fetcher, now)`, `fetchPending(db, fetcher, snapshotDir(settings), settings.maxFetchPerRun, now)`, `extractPending(db, llm, { limit: settings.maxLlmDocsPerRun, concurrency: settings.llmConcurrency })`, `resolvePending(db, embedder, llm, now)`, `scoreInitiatives(db, llm, now, settings.llmConcurrency)`, `buildQueue(db, weekStartFor(now, settings.timezone), settings.queueSize, rng)`. `skipDiscover` skips the first two.
    4. Stats keys, all present on `success` and `failed` (0 for stages not reached): `sources_polled`, `queries_run`, `new_documents`, `fetched`, `fetch_failed`, `blocked`, `duplicates`, `rejected`, `extracted`, `not_initiative`, `extract_failed`, `evidence`, `initiatives_new`, `initiatives_merged`, `merge_llm_calls`, `scored`, `queued`, `llm_input_tokens`, `llm_output_tokens` (sums over `llm_calls` rows with `id > maxLlmId`), `errors` (the first 50 discovery errors). Mapping: `FetchStats.failed` → `fetch_failed`, `ExtractStats.failed` → `extract_failed`, `ResolveStats.new` / `merged` / `llm_decisions` → `initiatives_new` / `initiatives_merged` / `merge_llm_calls`, the score count → `scored`, `buildQueue`'s result → `queued`; same-named keys copy across. `seededRandom` comes from `src/util.ts`; the scorer accepts an empty `checklist`.
    5. Success: update the run to `status: "success"`, `finished_at: (deps.nowFn ?? utcnow)()`, `stats`, and return `error: null`. Any thrown error: `status: "failed"`, `error` = the last 2,000 characters of `err.stack ?? String(err)`, `finished_at`, `stats`. Return the summary; never reject.
  - Response shapes the offline test's `FakeLLM` must return:
    - extract: `{ initiatives: [{ initiative_name, country: "GB", pillars: ["A"], what_it_does, stage: "pilot", supporting_quotes: { initiative_name: "<text copied from the page>", country: "<text copied from the page>", stage: "<text copied from the page>" } }] }` (other evidence fields optional).
    - merge: `{ same: false, reason: "x" }`.
    - assess: `{ relevance: { score: 5, reason: "r" }, transferability: { score: 4, reason: "t" }, checklist: [], risk_level: "low", risk_reasons: [] }`.
    - `FakeLLM` consumes one queued item per call, so queue one function many times: `new FakeLLM(Array(50).fill(handler))`. The handler picks the reply by comparing `system` with `loadPrompt("extract_v1")`, `loadPrompt("merge_v1")` and `loadPrompt("assess_v1")`.
  - Offline end-to-end test "runs offline end to end": insert one source (rss) and one query (`engines: ["gdelt"]`); serve the RSS (2 items), two article pages and a GDELT JSON (`{"articles": []}`) through a `Fetcher` with `fetch: fakeFetch(handler)` (robots 404) and a `sleep` that resolves at once. Each article page has at least 400 characters of main text, so it passes the prescreen. Use `new HashEmbedder()`, a fixed `nowFn` and `rng: seededRandom(0)`. Run `runPipeline(db, testSettings(), deps)`. Status is `success`, at least one initiative exists, and the queue for the week has at least one item. Then `createUser(db, "kyle", "longenough1", "reviewer")`, build `createApp(settings, db, nowFn)`, sign in with `app.inject`, and check that `GET /api/review/queue` returns those items.
- steps:
  1. Write `src/pipeline.ts`.
  2. Write `test/pipeline.test.ts`.
- test_cases:
  - "runs offline end to end": as above.
  - "skips while another run is running": a `running` run started 1 h ago → `status === "skipped"`; one started 7 h ago does not block.
  - "records a failed run": insert a document (`status: "extracted"`) and an extraction with `initiative_id` null; run with `skipDiscover: true`, a `FakeLLM`, a fake-fetch `Fetcher` and an embedder whose `embed` rejects with `new Error("boom")` → `status === "failed"`, and the run row has `status` `failed` and an `error` containing `boom`.
  - "fails without an API key": no LLM injected and `testSettings({ deepseekApiKey: "" })` → `failed` with `DEEPSEEK_API_KEY is not set` in `error`.
  - "skips discovery when asked": `skipDiscover: true` makes no feed or search requests and reports `sources_polled === 0`.
- verify:
  1. `cd backend && npx vitest run test/pipeline.test.ts` → expect: exit 0, `Tests  5 passed (5)`
  2. `cd backend && npm test` → expect: exit 0, every test passes
  3. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: changing any stage module; the CLI and scheduler (T25).

### T25: Add the scheduler and the techscan CLI
- depends_on: [T17, T7, T13, T14]
- executor: worker
- spec: outcome
- files: `backend/src/scheduler.ts` (new), `backend/src/cli.ts` (new), `backend/test/scheduler.test.ts` (new), `backend/test/cli.test.ts` (new)
- read_first: `docs/scanner-mvp/design.md#scheduler`, `docs/scanner-mvp/interfaces.md#cli`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/references/backend-libs.md#rss-parser`, `docs/scanner-mvp/interfaces.md#settings`, `docs/scanner-mvp/interfaces.md#pipeline-stages`, `docs/scanner-mvp/interfaces.md#fetcher`, `docs/scanner-mvp/interfaces.md#auth`, `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/references/backend-libs.md#commander`
- context:
  - Outcome: `techscan serve` serves the API and dashboard and runs the pipeline daily on a timer; every command in `interfaces.md#cli` works with the output given there.
  - Upstream (import, don't redefine), modules under `src/`: `runPipeline`, `RunSummary` (`pipeline.ts`); `loadSeed` (`seed/loader.ts`, returns `{ sources, queries }`); `createUser` (`auth.ts`); `createApp` (`api/app.ts`); `Fetcher` (`fetch/http.ts`); `weekStartFor`, `buildQueue` (`queue.ts`); `Settings`, `loadSettings`, `dbPath` (`config.ts`); `Db`, `openDb`, `initDb`, `closeDb`, `utcnow` (`db/index.ts`); `runs`, `sources` tables (`db/schema.ts`); `InputError` (`util.ts`).
  - `scheduler.ts`:
    ```ts
    export function isDue(lastSuccessFinished: Date | null, now: Date, intervalHours: number): boolean;
    //   true when null or now − last ≥ intervalHours hours
    export type RunFn = (db: Db, settings: Settings) => Promise<RunSummary>;
    export class PipelineScheduler {
      constructor(db: Db, settings: Settings, opts?: { run?: RunFn; checkMinutes?: number; firstDelayS?: number;
                                                      nowFn?: () => Date; log?: (message: string, err: unknown) => void });
      //   defaults: run runPipeline, checkMinutes 30, firstDelayS 60, nowFn utcnow, log console.error
      start(): void;          // first check after firstDelayS
      stop(): Promise<void>;  // no further checks; resolves after a check in progress finishes
    }
    ```
    A check reads the newest run with `status = "success"` (by `finished_at`), awaits `run(db, settings)` when `isDue(..., settings.runIntervalHours)`, catches any error with `log("Scheduled run failed", err)`, then schedules the next check after `checkMinutes` minutes unless stopped. Timers use `setTimeout(...).unref()`. Only one check runs at a time.
  - `cli.ts`: `main(argv, io = defaultIo, env = process.env)` as in `interfaces.md#cli`; each action stores its exit code in a variable `main` returns after `parseAsync` (default 0), built with commander (`references/backend-libs.md#commander`): `exitOverride()`, output through `io`, `parseAsync(argv, { from: "user" })`; a `CommanderError` returns its `exitCode`; an `InputError` writes `Error: <message>` through `io.err` and returns 1. Each command builds `settings = loadSettings(env)`, `db = openDb(dbPath(settings))`, calls `initDb(db)`, and closes the database when it finishes (except `serve`, which closes it on shutdown).
    - `init-db` prints `Database ready: <dbPath(settings)>`.
    - `seed` prints `Seeded <sources> sources and <queries> queries`.
    - `create-user <username> --role <role> [--password <password>]`: without `--password`, ask twice with the hidden prompt from `references/backend-libs.md#commander` (`Password: `, `Repeat password: `); different answers → `InputError("Passwords do not match")`. Prints `Created <role> <username>`.
    - `run [--skip-discover]`: `runPipeline(db, settings, { skipDiscover })`. Skipped → prints `Run skipped: <error>` and returns 0. Otherwise prints `Run <id> <status>`, then one `key: value` line per stat in sorted key order (`errors` printed as one `error: <text>` line each, with no `errors:` line); when failed, prints `error: <first line of the error>` and returns 1.
    - `queue-rebuild`: `buildQueue(db, ws, settings.queueSize, Math.random, true)` with `ws = weekStartFor(utcnow(), settings.timezone)`; prints `Queued <n> items for week of <ws>`.
    - `sources-check`: `new Fetcher({ userAgent: settings.userAgent, timeoutS: settings.requestTimeoutS, perDomainDelayS: settings.perDomainDelayS })`, robots checked; each enabled source in id order is fetched and parsed with rss-parser; prints `OK   <n> entries  <name>` or `FAIL <error message>  <name>`.
    - `serve [--host 127.0.0.1] [--port 8000] [--no-scheduler]`: when `settings.staticDir` is null set it to `fileURLToPath(new URL("../../frontend/dist", import.meta.url))`; `app = await createApp(settings, db)`; `await app.listen({ host, port: Number(port) })`; print `Listening on http://<host>:<port>`; start a `PipelineScheduler` unless `--no-scheduler`. Then wait for `SIGINT` or `SIGTERM`: stop the scheduler if one was started, `await app.close()`, close the database, return 0.
    - The last lines of `cli.ts`: `if (import.meta.main) { if (existsSync(".env")) process.loadEnvFile(".env"); process.exitCode = await main(process.argv.slice(2)); }`.
- steps:
  1. Write `src/scheduler.ts` and `src/cli.ts`.
  2. Write `test/scheduler.test.ts` and `test/cli.test.ts`. CLI tests call `main([...], io, { TECHSCAN_DATA_DIR: dir })` with an `io` that collects lines.
- test_cases:
  - "decides when a run is due": null → true; 23 h ago with 24 → false; 24 h ago → true.
  - "runs when due and stops": `firstDelayS: 0`, `checkMinutes: 0.001`, a fake run function that records calls and inserts a `success` run finished now; once it has run (poll up to 2 s), `await stop()`; after another 100 ms the fake has run exactly once.
  - "sets up from the CLI": with `TECHSCAN_DATA_DIR` a temp dir: `init-db` prints `Database ready: <dir>/techscan.db`; `seed` prints `Seeded 28 sources and 30 queries`; `create-user kyle --role reviewer --password longenough1` prints `Created reviewer kyle`; repeating it returns 1 and writes `Error: User kyle already exists`.
  - "rebuilds the queue from the CLI": after `init-db`, with one scored, unlabelled initiative (`{ name: "X", priority: 4, suggested_label: "file", suggested_confidence: 0.5 }` inserted into the `initiatives` table of `<dir>/techscan.db` with `openDb`, then closed), `queue-rebuild` prints `Queued 1 items for week of <YYYY-MM-DD>`.
- verify:
  1. `cd backend && npx vitest run test/scheduler.test.ts test/cli.test.ts` → expect: exit 0, `Tests  4 passed (4)`
  2. `cd backend && npm test` → expect: exit 0, every test passes
  3. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
  4. `cd backend && TECHSCAN_DATA_DIR=$(mktemp -d) node src/cli.ts --help` → expect: exit 0, lists `init-db`, `seed`, `create-user`, `sources-check`, `run`, `queue-rebuild`, `serve`
- gate:
  1. `cd backend && export TECHSCAN_DATA_DIR=/tmp/techscan-gate && node src/cli.ts init-db && node src/cli.ts seed && node src/cli.ts sources-check` → expect: at least 24 of 28 lines start with `OK`
  2. `cd backend && TECHSCAN_DATA_DIR=/tmp/techscan-gate TECHSCAN_MAX_FETCH_PER_RUN=60 TECHSCAN_MAX_LLM_DOCS_PER_RUN=40 node src/cli.ts run` → expect: `Run 1 success`, `extracted:` above 0, `initiatives_new:` above 0, `queued:` above 0, `llm_input_tokens:` above 0
  3. Manual: `sqlite3 /tmp/techscan-gate/techscan.db "select name, country, stage, priority, suggested_label from initiatives order by priority desc limit 15"`. Read the rows: names are real programmes, countries plausible, top priorities are on-topic for the three pillars. Open 3 `extractions.data` rows and confirm each kept quote appears in its `documents.text`. Note any threshold or prompt problem for the user; do not tune constants in this plan.
- out_of_scope: systemd or cron units; `pipeline.ts` (T17).

### T18: Scaffold the dashboard with Vite, React and SGDS
- depends_on: []
- executor: worker
- files: `frontend/package*.json` (new), `frontend/index.html` (new), `frontend/tsconfig.json` (new), `frontend/vite.config.ts` (new), `frontend/src/main.tsx` (new), `frontend/src/App.tsx` (new), `frontend/src/styles.css` (new), `frontend/src/test/*` (new)
- read_first: `docs/scanner-mvp/references/sgds.md`
- context:
  - `frontend/package.json`, verbatim:
    ```json
    {
      "name": "techscan-dashboard",
      "private": true,
      "version": "0.1.0",
      "type": "module",
      "scripts": {
        "dev": "vite",
        "build": "tsc --noEmit -p tsconfig.json && vite build",
        "typecheck": "tsc --noEmit -p tsconfig.json",
        "lint": "oxlint src",
        "test": "vitest run"
      },
      "dependencies": {
        "@govtechsg/sgds-web-component": "3.34.0",
        "@tanstack/react-query": "^5.108.9",
        "react": "^19.3.1",
        "react-dom": "^19.3.1",
        "react-router-dom": "^7.18.8"
      },
      "devDependencies": {
        "@testing-library/jest-dom": "^8.0.0",
        "@testing-library/react": "^16.3.3",
        "@testing-library/user-event": "^14.6.15",
        "@types/node": "^26.6.12",
        "@types/react": "^19.3.4",
        "@types/react-dom": "^19.3.0",
        "@vitejs/plugin-react": "^6.4.0",
        "jsdom": "^31.3.0",
        "oxlint": "^1.99.0",
        "typescript": "~7.1.2",
        "vite": "^8.4.5",
        "vitest": "^5.1.2"
      }
    }
    ```
  - `frontend/tsconfig.json`, verbatim:
    ```json
    {
      "compilerOptions": {
        "target": "ES2022",
        "lib": ["ES2022", "DOM", "DOM.Iterable"],
        "module": "ESNext",
        "moduleResolution": "bundler",
        "jsx": "react-jsx",
        "strict": true,
        "noUnusedLocals": true,
        "noUnusedParameters": true,
        "skipLibCheck": true,
        "isolatedModules": true,
        "noEmit": true,
        "types": ["vite/client", "@testing-library/jest-dom"]
      },
      "include": ["src", "vite.config.ts"]
    }
    ```
  - `frontend/vite.config.ts`, verbatim:
    ```ts
    /// <reference types="vitest/config" />
    import { defineConfig } from "vite";
    import react from "@vitejs/plugin-react";

    export default defineConfig({
      plugins: [react()],
      server: { proxy: { "/api": "http://127.0.0.1:8000" } },
      build: { chunkSizeWarningLimit: 1500 },
      test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"], css: false },
    });
    ```
  - `frontend/src/test/setup.ts`, verbatim:
    ```ts
    import "@testing-library/jest-dom/vitest";
    import { cleanup } from "@testing-library/react";
    import { afterEach } from "vitest";

    afterEach(() => cleanup());
    ```
  - `frontend/src/main.tsx` imports, in order: `@govtechsg/sgds-web-component/themes/day.css`, `@govtechsg/sgds-web-component/css/fouc.css`, `./styles.css`, then renders `<StrictMode><App /></StrictMode>` into `#root`.
  - `frontend/index.html`: `<html lang="en">`, `<meta charset="UTF-8">`, viewport meta, `<title>Tech Scan</title>`, `<div id="root"></div>`, `<script type="module" src="/src/main.tsx"></script>`.
  - `frontend/src/App.tsx` for now: `export default function App()` renders `<main className="ts-container"><h1 className="ts-page-title">Tech Scan</h1><SgdsButton>Get started</SgdsButton></main>` (T19 replaces it).
  - `frontend/src/styles.css` defines, using only SGDS tokens from `references/sgds.md#tokens-for-the-app's-own-css`: `body` (font `--sgds-font-family-body`, background `--sgds-bg-default`, colour `--sgds-color-default`, margin 0); `.ts-container` (max-width 1280px, centred, padding `--sgds-gap-lg`); `.ts-page-title` (font `--sgds-font-family-heading`, 2rem, margin-block-end `--sgds-gap-md`); `.ts-muted` (`--sgds-color-subtle`); `.ts-section` (margin-block `--sgds-gap-lg`); `.ts-cards` (CSS grid, `repeat(auto-fit, minmax(180px, 1fr))`, gap `--sgds-gap-md`); `.ts-field` (label stacked over control); `.ts-input`, `.ts-select`, `.ts-textarea` (border `--sgds-border-color-default`, radius `--sgds-border-radius-md`, padding 8px 12px, min-height 44px); `.ts-table` (full width, collapsed borders, header weight 600, row borders `--sgds-border-color-muted`, `font-variant-numeric: tabular-nums`); `.ts-button-primary` (native button styled with `--sgds-primary-surface-default` background, `--sgds-color-fixed-light` text, radius, min-height 44px); `.ts-chip` (inline-block, small padding, radius, border `--sgds-border-color-muted`); `.visually-hidden` (the standard clip pattern); `:root` variables `--ts-pillar-a: var(--sgds-primary-color-default)`, `--ts-pillar-b: var(--sgds-cyan-600)`, `--ts-pillar-c: var(--sgds-purple-600)`; `:focus-visible` outline 2px `--sgds-primary-color-default`; `.ts-skip-link` (visible only on focus).
  - `frontend/src/test/smoke.test.tsx`: renders `<App />`, expects the heading `Tech Scan` and the text `Get started`.
- steps:
  1. Create the files above.
  2. Run `cd frontend && npm install` to create `package-lock.json`.
- test_cases:
  - "renders the app title": `Tech Scan` heading and `Get started` button text are in the document.
- verify:
  1. `cd frontend && npm ci && npm run typecheck` → expect: exit 0, no output from tsc
  2. `cd frontend && npm run lint` → expect: exit 0
  3. `cd frontend && npm test` → expect: exit 0, `Tests  1 passed (1)`
  4. `cd frontend && npm run build` → expect: exit 0, `built in`, and `frontend/dist/index.html` exists
- out_of_scope: routing, API client, pages (T19 onwards); importing `css/sgds.css` or `css/utility.css`.

### T19: Add the API client, auth provider and test utilities
- depends_on: [T18]
- executor: worker
- spec: outcome
- files: `frontend/src/api/types.ts` (new), `frontend/src/api/client.ts` (new), `frontend/src/auth.tsx` (new), `frontend/src/test/utils.tsx` (new), `frontend/src/test/setup.ts`, `frontend/src/test/client.test.tsx` (new)
- read_first: `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/interfaces.md#frontend-api-client`, `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/interfaces.md#taxonomy`
- context:
  - Outcome: the dashboard has typed API access, an auth context with sign-in and sign-out, a route guard, and the test helpers every page test uses.
  - `api/types.ts`: every type in `interfaces.md#http-api`, exported with the same names. `api/client.ts`: `ApiError`, `LibraryParams`, `api` exactly as in `interfaces.md#frontend-api-client`. Query strings put keys in the order `q, pillar, country, stage, tech, label, sort, page, page_size` and skip `undefined` and `""`.
  - `auth.tsx` as in `interfaces.md#frontend-shared-modules`. `AuthProvider` uses `useQuery({ queryKey: ["me"], queryFn: api.me, retry: false })`; an `ApiError` with status 401 means `user = null`; `loading` is the query's `isPending`. `signIn` calls `api.login` and sets `["me"]` data to the result; `signOut` calls `api.logout`, then `queryClient.clear()` and sets `["me"]` to null. `RequireAuth` shows `<SgdsSpinner label="Loading" />` while loading, and when there is no user renders `<Navigate to={"/login?next=" + encodeURIComponent(pathname + search)} replace />`.
  - `test/utils.tsx` exactly as in `interfaces.md#frontend-shared-modules`, with `fixtures.meta` built from every list in `interfaces.md#taxonomy`. `mockApi` stubs `fetch` with `vi.stubGlobal("fetch", ...)`.
  - Add `afterEach(() => vi.unstubAllGlobals())` to `test/setup.ts` (keep its existing lines).
  - SGDS React components come from `@govtechsg/sgds-web-component/react`.
- steps:
  1. Write `api/types.ts`, `api/client.ts`, `auth.tsx`.
  2. Write `test/utils.tsx`, update `test/setup.ts`, write `test/client.test.tsx`.
- test_cases:
  - "builds query strings without empty params": `api.initiatives({ q: "", pillar: "A", page: 2 })` requests `/api/initiatives?pillar=A&page=2`.
  - "throws ApiError with the detail": 403 `{"detail": "Reviewer role required"}` → `ApiError` with `status === 403` and that message.
  - "resolves 204 to undefined": `api.logout()` resolves to `undefined`.
  - "auth reports no user on 401": a test component inside `renderWithProviders` that prints `useAuth().user?.username ?? "nobody"` shows `nobody` when `GET /api/auth/me` returns 401.
  - "signIn stores the user": calling `signIn("kyle", "pw")` from that component (button click) posts `{"username":"kyle","password":"pw"}` to `/api/auth/login` and then shows `kyle`.
- verify:
  1. `cd frontend && npm run typecheck && npm run lint` → expect: exit 0
  2. `cd frontend && npx vitest run src/test/client.test.tsx` → expect: exit 0, `Tests  5 passed (5)`
  3. `cd frontend && npm run build` → expect: exit 0
- out_of_scope: routes, shell and pages (T26); `App.tsx`.

### T26: Add sign-in, routing and the app shell
- depends_on: [T19]
- executor: worker
- spec: outcome
- files: `frontend/src/components/common.tsx` (new), `frontend/src/components/AppShell.tsx` (new), `frontend/src/pages/*.tsx` (new), `frontend/src/App.tsx`, `frontend/src/test/shell.test.tsx` (new), `frontend/src/test/smoke.test.tsx`
- read_first: `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/interfaces.md#frontend-api-client`, `docs/scanner-mvp/references/sgds.md`, `docs/scanner-mvp/design.md#api-and-dashboard`
- context:
  - Outcome: signing in, protected routes, the navigation shell and the shared display helpers work; each page is a placeholder that T20–T23 replace.
  - T19 provides (import, don't redefine): `api`, `ApiError` from `../api/client`; types from `../api/types`; `AuthProvider`, `useAuth`, `RequireAuth` from `../auth`; `mockApi`, `json`, `renderWithProviders`, `fixtures` from `./utils`. Contracts in `interfaces.md#frontend-shared-modules`.
  - `components/common.tsx`: every export listed under `common.tsx` in `interfaces.md#frontend-shared-modules`. `formatDate` uses `new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" })`; a bare `YYYY-MM-DD` is read as that calendar date. `countryName`: `null` → `Unknown country`, `INT` → `International`, `EU` → `European Union`; otherwise `new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code` inside `try`, returning `code` if it throws. `useMeta` is `useQuery({ queryKey: ["meta"], queryFn: api.meta, staleTime: Infinity })`.
  - `App.tsx` exports `AppRoutes()`: `/login` → `LoginPage`; a layout route wrapped in `RequireAuth` rendering `AppShell` with children `/` → `OverviewPage`, `/review` → `ReviewPage`, `/library` → `LibraryPage`, `/initiatives/:id` → `InitiativePage`; anything else → `<Navigate to="/" replace />`. The default export `App` wraps `AppRoutes` in `QueryClientProvider` (one `new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })`), `BrowserRouter` and `AuthProvider`.
  - `pages/LoginPage.tsx`: heading `Sign in to Tech Scan`; a native `<form>` with labelled inputs `Username` (autocomplete `username`) and `Password` (type `password`, autocomplete `current-password`), and a native `<button type="submit" className="ts-button-primary">Sign in</button>`. On 401 show `<SgdsAlert variant="danger" show>Invalid username or password</SgdsAlert>`; on other errors show the error message. On success navigate to `next` (when it starts with `/`) or `/`. A signed-in user visiting `/login` is redirected to `/`.
  - Placeholder pages `pages/OverviewPage.tsx`, `ReviewPage.tsx`, `LibraryPage.tsx`, `InitiativePage.tsx`, each a default export rendering `<h1 className="ts-page-title">Overview</h1>` (and `Review`, `Library`, `Initiative`).
  - `components/AppShell.tsx`: a skip link `Skip to content` (`href="#main"`, class `ts-skip-link`); `<SgdsMainnav brandHref="/" expand="lg">` with `<span slot="brand">Tech Scan</span>`; `SgdsMainnavItem`s wrapping React Router `<Link>`s `Overview` (`/`), `Review` (`/review`, text `Review (n)` where n = `total - done` from `useQuery({ queryKey: ["queue"], queryFn: api.queue })`, plain `Review` while loading) and `Library` (`/library`, also active on `/initiatives/...`), with `active` on the current section; in a `<div slot="end">`: the username, the role in muted text, and `<SgdsButton variant="ghost" onClick={signOut}>Sign out</SgdsButton>`. Then `<main id="main" className="ts-container"><Outlet /></main>`.
  - Delete `test/smoke.test.tsx` (it tested the T18 placeholder `App`).
  - `signIn` rejects with the `ApiError` from `api.login` (status 401 on a wrong password). The shell shows the role as stored (`reviewer`, `viewer`). `ErrorState` shows `error.message` for an `Error`, else `Something went wrong`.
- steps:
  1. Write `components/common.tsx`, `components/AppShell.tsx`, the five pages, and the new `App.tsx`.
  2. Delete `test/smoke.test.tsx`; write `test/shell.test.tsx`.
- test_cases:
  - "redirects to login when signed out": `GET /api/auth/me` 401, `renderWithProviders(<AppRoutes />, { route: "/library" })` → heading `Sign in to Tech Scan`.
  - "signs in and returns to the requested page": route `/login?next=%2Flibrary`, login 200 → heading `Library`.
  - "shows an error for a wrong password": login 401 → `Invalid username or password`.
  - "shows navigation and the user": me 200, queue with total 3 and done 1 → links `Overview`, `Review (2)`, `Library`, and text `kyle`.
  - "signs out": clicking `Sign out` calls `POST /api/auth/logout` and shows the sign-in page.
  - "formats countries, dates and percents": `countryName("GB") === "United Kingdom"`, `countryName("INT") === "International"`, `formatDate("2026-12-21T03:00:00Z") === "21 Dec 2026"`, `formatDate("2026-12-21") === "21 Dec 2026"`, `formatPercent(0.72) === "72%"`.
- verify:
  1. `cd frontend && npm run typecheck && npm run lint` → expect: exit 0
  2. `cd frontend && npx vitest run src/test/shell.test.tsx` → expect: exit 0, `Tests  6 passed (6)`
  3. `cd frontend && npm test && npm run build` → expect: exit 0
- out_of_scope: real page content (T20–T23); dark theme; mobile bottom navigation.

### T20: Build the Overview page
- depends_on: [T26]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/OverviewPage.tsx`, `frontend/src/pages/OverviewPage.css` (new), `frontend/src/components/PillarTrend.tsx` (new), `frontend/src/test/overview.test.tsx` (new)
- read_first: `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/references/sgds.md`, `docs/scanner-mvp/interfaces.md#http-api`, `docs/design.md` §6.4 "Overview (desktop)"
- context:
  - Outcome: `/` shows this week's KPIs, top picks, updates on tracked items and a 12-week trend per pillar, filterable by pillar through the URL.
  - From T19 and T26 (import, don't redefine; contracts in `interfaces.md#frontend-shared-modules`): `api`, types from `../api/types`; `PillarBadges`, `countryName`, `formatDate`, `nameFor`, `useMeta`, `LoadingState`, `ErrorState` from `../components/common`; test helpers `mockApi`, `json`, `renderWithProviders`, `fixtures` from `./utils`.
  - Data: `useQuery({ queryKey: ["overview", pillar ?? "all"], queryFn: () => api.overview(pillar) })`; `pillar` from the URL search param `pillar`.
  - Layout and text, verbatim:
    - Heading `Overview`, then `Week of {formatDate(week_start)}`.
    - A native `<select>` labelled `Pillar` with options `All pillars` (empty value), `A · Families and society`, `B · Social service professionals`, `C · Ecosystem`; changing it sets or removes `?pillar=`.
    - While loading show `LoadingState`; on error `ErrorState`.
    - KPI cards (`SgdsCard` in a `.ts-cards` grid); each whole card sits inside one `Link`, with the title and value as text: `New this week` → `/library?sort=recent`; `Updates` → `/library?sort=recent`; `To review` with `~{review_minutes_left} min` → `/review`; `Shortlisted` → `/library?label=shortlist`; `Last scan` showing `formatDate(finished_at)`, or `Running` when `status === "running"`, or `No scans yet` when `last_run` is null → no link.
    - When `last_run.status === "failed"`: `<SgdsAlert variant="warning" show>The last scan failed. Check the server log.</SgdsAlert>`.
    - Section `Top picks this week`: an ordered list; each item links to `/initiatives/{id}` with the name, then `countryName(country)`, `PillarBadges`, the stage name and `Priority {p.toFixed(1)}`. Empty: `No new initiatives this week yet.`
    - Section `Updates on tracked items`: `{name}: {from stage name} → {to stage name}` and the date, each linking to the initiative. Empty: `No stage changes on tracked initiatives this week.`
    - Section `New by pillar (12 weeks)`: `<PillarTrend weeks={new_by_pillar} />`.
  - `PillarTrend({ weeks }: { weeks: Overview["new_by_pillar"] })`: one row per pillar with the label (`A`, `B`, `C`) and an inline `<svg role="img">` of 12 bars scaled to the largest count across all pillars (minimum bar height 1px so zeros show), `aria-label` `Pillar A new initiatives per week: 0, 1, 3, …` (all 12 numbers, comma-separated). Bar colour is `var(--ts-pillar-a)`, `var(--ts-pillar-b)` or `var(--ts-pillar-c)`.
- steps:
  1. Write `components/PillarTrend.tsx`.
  2. Write `pages/OverviewPage.tsx` and `pages/OverviewPage.css`.
  3. Write `test/overview.test.tsx`.
- test_cases:
  - "shows KPIs and top picks": a full overview → `New this week`, its number, `~5 min`, top pick names linking to `/initiatives/<id>`.
  - "filters by pillar": choosing `C · Ecosystem` requests `/api/overview?pillar=C`.
  - "reads the pillar from the URL": route `/?pillar=B` requests `/api/overview?pillar=B` and the select shows B.
  - "shows empty states": no picks, no updates, `last_run: null` → both empty messages and `No scans yet`.
  - "warns when the last scan failed": `last_run.status = "failed"` → the warning text.
  - "renders an accessible trend": the `img` named `Pillar A new initiatives per week: …` lists 12 numbers.
- verify:
  1. `cd frontend && npx vitest run src/test/overview.test.tsx` → expect: exit 0, `Tests  6 passed (6)`
  2. `cd frontend && npm run typecheck && npm run lint && npm run build` → expect: exit 0
- out_of_scope: charts libraries; other pages.

### T21: Build the keyboard-driven Review page
- depends_on: [T26]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/ReviewPage.tsx`, `frontend/src/pages/ReviewPage.css` (new), `frontend/src/pages/review/*` (new), `frontend/src/test/review.test.tsx` (new)
- read_first: `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/references/sgds.md`, `docs/scanner-mvp/design.md#review-screen-behaviour`, `docs/scanner-mvp/interfaces.md#http-api`, `docs/design.md` §6.4 "Review (desktop, split view)"
- context:
  - Outcome: `/review` shows this week's queue in a split view; the reviewer labels each item with one or two key presses, can undo, and sees progress; viewers get a read-only view.
  - From T19 and T26 (import, don't redefine; contracts in `interfaces.md#frontend-shared-modules`): `api`, `ApiError`, types; `useAuth` from `../auth`; `PillarBadges`, `ScoreSummary`, `countryName`, `formatDate`, `nameFor`, `useMeta`, `LoadingState`, `ErrorState` from `../components/common`; test helpers from `./utils`.
  - Data: `useQuery(["queue"], api.queue)`; the selected item's detail with `useQuery(["initiative", id], () => api.initiative(id))`. After a label or undo succeeds, invalidate `["queue"]`, `["overview"]` and `["initiative", id]`.
  - Left panel: `Queue {done} / {total}` with `<SgdsProgressBar value={total ? Math.round(done / total * 100) : 0} ariaLabel="Review progress" />` and `~{minutes_left} min left`; a list of items (button per item, `aria-current="true"` on the selected one) showing position, name, pillar codes, and a done marker (`SgdsStatusDot tone="success"` plus visually hidden text `Done`).
  - Right panel for the selected item: name (h2); `countryName · implementing_org · stage name`; `PillarBadges` and tech-type chips; `ScoreSummary`; risk level when present (`Risk: Medium`, first letter capitalised); summary; `Evidence ({n})` with up to 3 quotes from the detail's evidence (field name in bold, quote in `<blockquote>`, link to the source URL opening in a new tab); a timeline line (`First seen {date}`, then `{from} → {to} {date}` for stage changes); `Suggested: {label name} ({formatPercent(suggested_confidence)}) — {reason}`; a native `<textarea>` labelled `Note (optional)`; label buttons `SgdsButton` for the five labels, text `{key} {name}` (for example `4 Shortlist`), the suggested one `variant="primary"`, others `variant="outline"`; and `SgdsButton variant="ghost"` `Undo`.
  - Behaviour: exactly the table and bullets in `design.md#review-screen-behaviour`. The keydown listener is on `document`; ignore events whose target is an `input`, `select` or `textarea`, or that have `altKey`. Selection starts on the first pending item. After saving, select the next pending item after the current position, else the first pending item; when none remain show `All done for this week.` Reason row text: `Why not {suggested label name}?` followed by buttons `1 Off topic` … `7 Other` (order of `meta.reason_codes`) and the hint `Enter or Esc to skip`. The label request body is `{ label, reason_code: <code or null>, note: <textarea value or null when empty> }`. Undo works on a stack of initiative ids labelled on this screen; after undo, select that item. `j`/`k` move over all items, done ones included. `Enter` does nothing when `suggested_label` is null. Stage names in the timeline come from `nameFor(meta.stages, code)`.
  - Viewer (`!isReviewer`): no label buttons, no reason row, no note field; show `View only: reviewers label items.`; `j`/`k` still navigate.
  - Empty queue: `Nothing to review this week. New items arrive after the next scan.`
  - Errors from label or undo show `ErrorState` above the buttons and keep the selection.
- steps:
  1. Write the components under `pages/review/` (for example `QueueList.tsx`, `ItemDetail.tsx`, `LabelBar.tsx`, `useReviewKeys.ts`) and `pages/ReviewPage.tsx` with `pages/ReviewPage.css`.
  2. Write `test/review.test.tsx` with `mockApi` routes for `GET /api/auth/me`, `GET /api/meta`, `GET /api/review/queue`, `GET /api/initiatives/<id>`, `POST`/`DELETE /api/initiatives/<id>/label`.
- test_cases:
  - "shows progress and the first pending item": a queue of 3 with item 1 done → `Queue 1 / 3`, `~3 min left`, the detail of item 2 with its quote.
  - "Enter accepts the suggestion": POST body `{"label":"shortlist","reason_code":null,"note":null}` for the selected item; selection moves to item 3.
  - "a matching number key saves at once": suggested `file`, pressing `2` posts `file` with no reason row.
  - "a different label asks for a reason": suggested `shortlist`, `1` shows `Why not Shortlist?`; `5` posts `{"label":"not_relevant","reason_code":"poor_fit_sg","note":null}`.
  - "Escape saves without a reason": `1` then `Escape` posts `reason_code: null`.
  - "the note is sent": typing `check PDPA` in the note (typing `j` inside it does not move the selection), then clicking the `4 Shortlist` button, posts `{"label":"shortlist","reason_code":null,"note":"check PDPA"}`.
  - "j and k move the selection": `j` selects the next item and fetches its detail, `k` goes back.
  - "u undoes the last label": after `Enter`, pressing `u` sends `DELETE /api/initiatives/<id>/label` and selects that item again.
  - "viewers see a read-only view": me = viewer → `View only: reviewers label items.` and no `4 Shortlist` button; `Enter` sends nothing.
  - "empty queue": `Nothing to review this week. New items arrive after the next scan.`
- verify:
  1. `cd frontend && npx vitest run src/test/review.test.tsx` → expect: exit 0, `Tests  10 passed (10)`
  2. `cd frontend && npm run typecheck && npm run lint && npm run build` → expect: exit 0
- out_of_scope: editing fields; mobile card layout; labelling outside this page.

### T22: Build the Library page
- depends_on: [T26]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/LibraryPage.tsx`, `frontend/src/pages/LibraryPage.css` (new), `frontend/src/test/library.test.tsx` (new)
- read_first: `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/references/sgds.md`, `docs/scanner-mvp/interfaces.md#http-api`
- context:
  - Outcome: `/library` lists every initiative in a sortable, filterable, paged table whose state lives in the URL, so any view can be bookmarked or shared.
  - From T19 and T26 (import, don't redefine; contracts in `interfaces.md#frontend-shared-modules`): `api`, `LibraryParams`, types; `PillarBadges`, `countryName`, `formatDate`, `nameFor`, `useMeta`, `LoadingState`, `ErrorState`; test helpers.
  - URL params: `q`, `pillar`, `country`, `stage`, `tech`, `label`, `sort` (default `priority`), `page` (default 1). The request is `api.initiatives({ ...filters, sort, page, page_size: 25 })` with query key `["initiatives", params]`.
  - Filters (native controls with visible labels): `Search` text input (updates `q` 300 ms after typing stops); selects `Pillar`, `Country` (from `meta.countries`, shown with `countryName`), `Stage`, `Technology`, `Label` (`All`, `Unlabelled` = `unlabelled`, then the five labels), `Sort by` (`Priority`, `Newest`, `Name`). Option text comes from `meta` names (`nameFor`); each select starts with an `All` option (empty value) except `Sort by`. Changing any filter, including the search text, removes `page`.
  - Table (`<table className="ts-table">` with caption `Initiatives` as visually hidden): columns `Name` (link to `/initiatives/{id}`), `Country`, `Pillars` (`PillarBadges`), `Stage`, `Priority` (one decimal, `—` when null), `Label` (label name, or `Suggested: {name}` in muted text when unlabelled, or `—`), `First seen` (`formatDate`).
  - Under the table: `Showing {from}–{to} of {total}` and `SgdsButton variant="outline"` `Previous` / `Next`, disabled at the ends.
  - Empty result: `No initiatives match these filters.` and a `Clear filters` button that resets the URL to `/library`.
- steps:
  1. Write `pages/LibraryPage.tsx` and `pages/LibraryPage.css`.
  2. Write `test/library.test.tsx`.
- test_cases:
  - "renders rows": two summaries → names link to their pages, `United Kingdom`, `Priority`-column values `4.3` and `—`, `Suggested: Shortlist` for the unlabelled row.
  - "reads filters from the URL": route `/library?pillar=B&sort=recent` → the request URL contains `pillar=B`, `sort=recent`, `page=1`, `page_size=25`, and the selects show those values.
  - "search updates the URL after typing stops": typing `care` leads (within 1 s) to a request with `q=care`.
  - "changing a filter resets the page": from `?page=3`, choosing a stage requests `page=1`.
  - "paginates": total 60 on page 1 → `Showing 1–25 of 60`; clicking `Next` requests `page=2`; `Previous` is disabled on page 1.
  - "empty state clears filters": no items → `No initiatives match these filters.`; clicking `Clear filters` requests the list with no filters.
- verify:
  1. `cd frontend && npx vitest run src/test/library.test.tsx` → expect: exit 0, `Tests  6 passed (6)`
  2. `cd frontend && npm run typecheck && npm run lint && npm run build` → expect: exit 0
- out_of_scope: saved views; bulk actions; CSV export.

### T23: Build the Initiative detail page
- depends_on: [T26]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/InitiativePage.tsx`, `frontend/src/pages/InitiativePage.css` (new), `frontend/src/test/initiative.test.tsx` (new)
- read_first: `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/references/sgds.md`, `docs/scanner-mvp/interfaces.md#http-api`, `docs/design.md` §6.5 "UX principles"
- context:
  - Outcome: `/initiatives/:id` shows one initiative in full: what it is, every score with its reason, the transferability checklist, risks, the evidence with quotes and snapshot links, the timeline and the label history.
  - From T19 and T26 (import, don't redefine; contracts in `interfaces.md#frontend-shared-modules`): `api`, `ApiError`, types; `PillarBadges`, `ScoreSummary`, `countryName`, `formatDate`, `nameFor`, `useMeta`, `LoadingState`, `ErrorState`; test helpers (`renderWithProviders(<InitiativePage />, { route: "/initiatives/7", path: "/initiatives/:id" })`).
  - Data: `useQuery({ queryKey: ["initiative", id], queryFn: () => api.initiative(id) })`.
  - Sections and text, verbatim, skipping any section or row whose data is empty:
    - Header: name (h1); `{countryName} · {implementing_org} · {stage name}`; `PillarBadges`; chips for areas, professional tasks, ecosystem mechanisms and tech types (names from meta).
    - When `label` is null: `Machine-written summary, not yet confirmed by a reviewer.` and `Suggested: {label name} ({formatPercent(suggested_confidence)}) — {reason}`. When set: `Label: {label name}`.
    - `Summary`: the summary; `Problem addressed`; `Who it serves` (target_population).
    - `Scores`: a table with columns `Component`, `Score`, `Reason`; rows `Relevance`, `Novelty`, `Evidence`, `Maturity`, `Transferability`, then `Priority` (one decimal, reason `Weighted sum of the five scores`); a missing score shows `—`.
    - `Transferability checklist`: rows of checklist item name (from `meta.checklist_items`), answer (`Yes`, `Partly`, `No`, `Unknown`), note.
    - `Risk`: `Level: {risk level with first letter capitalised}`, the reasons as a list, and the risk tags.
    - `Details`: a `<dl>` with `Started` (raw string), `Scale`, `Funding`, `Outcomes claimed`, `Evidence level` (meta name), `Partners`, `Vendors`, `Funders` (lists joined with `, `); rows with no value are left out.
    - `Evidence ({evidence.length})`: per item, the title linking to `url` (`target="_blank" rel="noopener noreferrer"`), `source_name`, `Published {date}` when `published_at` is set, else `Fetched {date}` (nothing when both are null), each quote with its field name (`Stage`, `Funding`, … from this fixed map, falling back to the raw key: `initiative_name` Name, `country` Country, `implementing_org` Organisation, `stage` Stage, `start_date` Started, `scale` Scale, `funding` Funding, `outcomes_claimed` Outcomes claimed, `evidence_level` Evidence level) in a `<blockquote>`, and `View snapshot` linking to `/api/documents/{document_id}/snapshot` (new tab) when `has_snapshot`.
    - `Timeline`: `First seen`, `Stage: {from} → {to}`, `New evidence`, each with its date.
    - `Label history`: `{label name} by {username} on {date}`, then the reason name and note when present.
  - 404 (`ApiError` status 404): `Initiative not found.` and a link `Back to Library` to `/library`. Other errors: `ErrorState`. While loading: `LoadingState`.
- steps:
  1. Write `pages/InitiativePage.tsx` and `pages/InitiativePage.css`.
  2. Write `test/initiative.test.tsx`.
- test_cases:
  - "renders the header and scores": the name heading, `United Kingdom · Leeds City Council · Pilot`, and a `Relevance` row with its score and reason.
  - "shows evidence quotes and the snapshot link": a quote inside a blockquote labelled `Stage`; `View snapshot` links to `/api/documents/11/snapshot`.
  - "marks machine-written text when unlabelled": label null → the machine-written note and `Suggested: Shortlist (72%)`; label set → `Label: File` and no note.
  - "renders the timeline and label history": `Stage: Pilot → Scaled` and `Shortlist by kyle on 21 Dec 2026`.
  - "hides empty sections": no checklist and no risk → no `Transferability checklist` or `Risk` heading.
  - "shows not found": 404 → `Initiative not found.` and a `Back to Library` link.
- verify:
  1. `cd frontend && npx vitest run src/test/initiative.test.tsx` → expect: exit 0, `Tests  6 passed (6)`
  2. `cd frontend && npm run typecheck && npm run lint && npm run build` → expect: exit 0
- out_of_scope: labelling or editing from this page; related initiatives.

## End-to-end verification

Run in the integration worktree on `feature/scanner-mvp` once every task is merged. Every step must pass before the feature is reported done.

Branch-wide checks:
1. `cd backend && npm ci` → expect: exit 0
2. `cd frontend && npm ci && npm run build` → expect: exit 0, `frontend/dist/index.html` exists
3. `cd backend && npm run typecheck` and `cd frontend && npm run typecheck` → expect: both exit 0 with no output from tsc
4. `cd backend && npm run lint` and `cd frontend && npm run lint` → expect: exit 0
5. `cd backend && npm test` and `cd frontend && npm test` → expect: exit 0, no failures
6. `git log --format=%s main..feature/scanner-mvp` → expect: one `T<n>: <title>` line per task (26), nothing else except plan updates
7. `grep -rn "python\|\.py\b" backend/src backend/package.json` → expect: no matches (exit 1)

Feature scenarios:
1. Offline pipeline to API: `cd backend && npx vitest run test/pipeline.test.ts -t "runs offline end to end"` → expect: exit 0, `1 passed`
2. CLI setup: `export TECHSCAN_DATA_DIR=$(mktemp -d) && cd backend && node src/cli.ts init-db && node src/cli.ts seed && node src/cli.ts create-user kyle --role reviewer --password e2e-password-1 && node src/cli.ts create-user ana --role viewer --password e2e-password-2` → expect: `Database ready: …`, `Seeded 28 sources and 30 queries`, `Created reviewer kyle`, `Created viewer ana`
3. Server and dashboard (same shell as 2): `node src/cli.ts serve --no-scheduler --port 8765 &` then, after 3 s:
   - `curl -s localhost:8765/ | grep -c 'id="root"'` → expect: `1`
   - `curl -s localhost:8765/library | grep -c 'id="root"'` → expect: `1` (client-side route)
   - `curl -s -o /dev/null -w '%{http_code}' localhost:8765/api/auth/me` → expect: `401`
   - `curl -s -c /tmp/ts.cookies -H 'Content-Type: application/json' -d '{"username":"kyle","password":"e2e-password-1"}' localhost:8765/api/auth/login` → expect: `{"id":1,"username":"kyle","role":"reviewer"}`
   - `curl -s -b /tmp/ts.cookies localhost:8765/api/review/queue` → expect: JSON with `"total":0`
   - `curl -s -b /tmp/ts.cookies localhost:8765/api/meta | grep -c '"code":"A"'` → expect: `1`
   - `kill %1` → expect: the server exits within 2 s (`wait %1` returns)

Manual or service-dependent checks (orchestrator, after the T25 gate's live run in `/tmp/techscan-gate`):
1. `cd backend && export TECHSCAN_DATA_DIR=/tmp/techscan-gate && node src/cli.ts create-user kyle --role reviewer --password gate-password-1 && node src/cli.ts serve --no-scheduler --port 8766`, then open `http://127.0.0.1:8766/` with the preview tools:
   - Sign in → Overview shows non-zero `New this week` and top picks.
   - Review → the first item's evidence quote is visible; pressing `Enter` labels it and moves on; `u` undoes it.
   - Library → filtering by pillar C and searching a word from a name both narrow the table; the URL holds the filters.
   - Open an initiative → scores with reasons, evidence quotes, `View snapshot` opens the stored page.
   - Narrow the window to phone width: navigation collapses and pages stay readable.
2. Report to the user: the number of initiatives found, 5 example top picks, the share of documents per status, and the LLM tokens used.

## Execution notes

- The install command needs both `backend/` and `frontend/`, which T1 and T18 create. Run T1 and T18 first
  with `worker.py run ... --no-setup`, land them with `worker.py land ... --no-setup`, then run
  `cd backend && npm ci` and `cd frontend && npm ci` in the integration worktree and record the baseline
  before starting `auto`.
- Live gates (T3, T25) cost DeepSeek tokens (cents) and download the 283 MB embedding model on first use into
  `~/.local/share/techscan/models`. Run them once; do not run them in parallel with each other.
- GDELT rate-limits by IP: never run two live pipeline runs at the same time.
- Frontend tasks (T18–T23, T26) do not depend on the backend; their tests mock `fetch`.
- `/tmp/techscan-gate` is scratch data for the gates and manual checks; delete it when the plan is done.
