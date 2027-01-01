# Emerging tech scan plan

- Plan: `emerging-tech-scan`
- Source: `docs/emerging-tech-scan/proposal.md`
- Base branch: `main`
- Feature branch: `feature/emerging-tech-scan`
- Worker model: `opencode-go/deepseek-v4.1-flash`
- Max parallel: `3`

## Goal

Tech Scan becomes a weekly, read-only list of up to 10 publications about emerging technologies, for the technology team
at the Ministry of Social and Family Development (MSF).

- Each entry is a real publication from an approved source. It was checked against its own page, and is linked to the
  technology it covers.
- The ranking looks at the technology only. The link to MSF is a label added last.
- The dashboard shows the weekly lists, every technology followed, and every source, with any that failed or went quiet.
- The product scan, with its entries, labels and review page, is gone.

## Value

- Users: the reviewer gets publications they can pass on to leadership, in a list that takes 1 to 2 hours a week. Today's
  list shows existing products, each with an AI summary and no single publication to share.
- Operations: a source that stops working shows on the dashboard. Today it shows only in the run record.
- Maintainers: the review, label, merge and embedding code goes, with its 1 GB model download. What replaces it is
  smaller, and sources and technologies are changed by editing one file each.

Added complexity:

| Item | Who benefits | What changes for them | Without it |
|---|---|---|---|
| Five new tables (migration 0003) | The reviewer | Publications, technologies and weekly lists exist to be shown | Nothing can be stored; the product tables have no place for a publication's check or its technology |
| Removal of the product scan's tables (migration 0004) | The reviewer, maintainers | Old entries are gone, as decided in the proposal | Old products stay in the database and the code that reads them has to stay too |
| News page reader (`discover/page.ts`) | The reviewer | 30 pages without a feed are read, such as KAIST, CEA-Leti and ENISA | Much of Asia and Europe goes missing |
| PubMed search (`discover/pubmed.ts`) | The reviewer | Papers from *Science*, *PNAS* and others, by author country | Chinese, Japanese and Korean research is mostly missing |
| Page check (`check.ts`) | The reviewer | Every claim shown has a quote found on the page, and misfits are replaced | The reviewer has to open and check all 10 by hand |
| Tracing news to the original (`original.ts`) | The reviewer | An official plan is listed itself, not a newspaper's story about it | Leadership gets second-hand sources |
| Made-up web and demo database (`backend/test/fake-world.ts`, `demo-db.ts`) | Maintainers | The whole scan is tested, and the dashboard opened, with no network or key | A full run can only be tried against 134 live sites |

## Scope

In scope:
- The register of 134 publishers and 51 technologies, with a loader.
- Collecting, sorting, selecting, checking, the weekly list, and labelling.
- Read-only API routes and four pages.
- Removing the product scan: code, tables, prompts, settings, pages and one dependency.

Out of scope:
- Marking, approving, sharing or tracking entries.
- Advice on whether MSF should adopt a technology.
- Email, slides, paid sources, and ways around sites that refuse automated reading.
- Conference papers through OpenAlex.
- Deploying to as1, and deleting files there.

## Requirements

From "Before deployment" and "Decisions made" in the proposal.

| Requirement | Tasks | Proven by |
|---|---|---|
| Entries come from an approved source or an original found through one; the title matches the page | T2, T7, T8 | J1, T11's gate |
| No list breaks the balance rules or repeats a publication | T6, T9 | "takes the best of each field first", "makes one list a week" |
| The sort does not mention MSF, and the label does not change the order | T5, T6 | "never mentions the ministry", "ignores the MSF link" |
| A failed source shows on the dashboard and does not stop the scan | T4, T12, T14 | J2 |
| State media and company research carry a note | T12, T13 | J1 |
| The list is for reading only; nothing to mark | T13, T15 | J2 |
| Old entries are removed | T18, T19 | "removes the product scan and keeps users, sessions, model calls and the new scan" |
| The first real list is compared with the trial and shown before deployment | T11 | T11's gate, After merge 1 |

## Constraints and assumptions

- List size (10), limits per field (2) and per technology (1), the lowest score (50) and the weights are constants in the
  code, not settings.
- The list for a week is made once, by the first successful run, and does not change after that.
- The technology page lists every publication linked to the technology, and marks those not checked against their page.
- Five approved sources cannot be read at present: Lawrence Berkeley National Laboratory, Mila and the University of
  Toronto refuse the crawler (HTTP 403), KTH's robots.txt forbids it, and Karlsruhe Institute of Technology does not
  answer. They stay in the register and show as failed.
- The crawler keeps its user agent, `TechScan/0.1 (personal research crawler)`.
- Seven addresses in the register differ from the proposal's Appendix A, within the same publishers, because the listed ones did not work with the scan's reader: the second NIST feed, the MIT robotics feed (now its topic page), CEA-Leti, the University of Vienna (now its English news page), UNIST, Asia Research News, and the European Commission's digital feed, which was listed twice. No source is in German.
- Accounts and the roles reviewer and viewer stay. Both see the same pages.
- Old entries are deleted without an export. They stay in the database backups on as1 until ten more deployments.

## Shared context

- Stack: Node 26 running TypeScript 7.1 directly (no build step in the backend), Fastify 5.12, drizzle-orm 0.45 with
  better-sqlite3 13, drizzle-kit 0.31, zod 4.6, rss-parser 3.13, linkedom 0.18, fuzzball 2.2, yaml 2.9, vitest 5.1, oxlint
  1.99. Frontend: React 19, react-router-dom 7, TanStack Query 5, SGDS web components 3.34, Vite 8, vitest with jsdom and
  Testing Library.
- Install: `(cd backend && npm ci) && (cd frontend && npm ci)`
- Build: `(cd frontend && npm run build)`
- Typecheck: `(cd backend && npm run typecheck) && (cd frontend && npm run typecheck)`
- Lint: `(cd backend && npm run lint) && (cd frontend && npm run lint)`
- Test, whole suite: `(cd backend && npm test) && (cd frontend && npm test)`
- Test, one file: `cd backend && npx vitest run test/<name>.test.ts`, or `cd frontend && npx vitest run src/test/<name>.test.tsx`
- Conventions:
  - Backend imports name the file with its `.ts` ending, and types use `import type` or `type` inside the braces
    (`verbatimModuleSyntax`). No enums, namespaces or constructor parameter properties (`erasableSyntaxOnly`). Unused
    names are type errors.
  - Two spaces, double quotes, semicolons, lines up to 120 characters. Short doc comments that say why, in plain English.
    Comments and text describe what the code does now, never what it used to do.
  - Database columns are snake_case properties, as in `backend/src/db/schema.ts:11-17`. Queries use drizzle's builder,
    which runs synchronously: end with `.all()`, `.get()` or `.run()`.
  - Anything that makes requests takes a `Fetcher` (`backend/src/fetch/http.ts:50-79`), anything that asks the model takes
    an `LLMClient` (`backend/src/llm.ts:15-18`), and anything that needs the time takes `now: Date`.
  - Backend tests use `testDb()`, `testSettings()`, `tempDir()` and `fakeFetch(handler)` from
    `backend/test/helpers.ts:8-34` and `FakeLLM` from `backend/src/llm.ts:82-99`. A fetcher for tests is
    `new Fetcher({ userAgent: "test", fetch: fakeFetch(handler), sleep: async () => {} })`. It asks for `/robots.txt`
    first, so the handler answers that with status 404.
  - Frontend tests use `mockApi`, `json` and `renderWithProviders` from `frontend/src/test/utils.tsx`.
- Gotchas:
  - Tests never use the network or a real key.
  - Files in `backend/src/db/migrations` come from `npx drizzle-kit generate` in `backend`. Write one by hand only where
    the task says so.
  - linkedom's DOM types are not in the project's `lib`, so DOM objects are cast to small local types, as in
    `backend/src/fetch/text.ts:16-23`.
  - Some files are already written, under `docs/emerging-tech-scan/assets/`. A task that uses one moves it with `git mv`
    and does not retype it or change it, unless the task says so.
  - The product scan (technologies as "initiatives", labels, review queue) and the emerging tech scan exist side by side
    until the last tasks remove the former. Leave product scan code alone unless the task names it.
- Supporting docs:
  - [design.md](design.md): the rules of the scan. Read the section a task names.
  - [interfaces.md](interfaces.md): every shared type, signature, table and API shape.

## Task overview

| Task | Title | Depends on | Wave | Executor |
|---|---|---|---|---|
| T1 | Add tables, code lists and shared helpers | - | 1 | worker |
| T2 | Load the register of publishers and technologies | T1 | 2 | worker |
| T3 | Add the news page and PubMed readers | - | 1 | worker |
| T4 | Collect publications and open their pages | T1, T3 | 2 | worker |
| T5 | Sort and score publications | T1 | 2 | worker |
| T6 | Choose a balanced list | T5 | 3 | worker |
| T7 | Trace a news story to its original publication | T4, T5 | 3 | worker |
| T8 | Check a pick against its page | T7 | 4 | worker |
| T9 | Make the weekly list and label new technologies | T6, T8 | 5 | worker |
| T10 | Run the new scan | T2, T9 | 6 | worker |
| T11 | Update the commands and add a demo database | T10 | 7 | worker |
| T12 | Serve lists, technologies and sources | T1 | 2 | worker |
| T13 | Build the weekly list page | - | 1 | worker |
| T14 | Build the technology and source pages | T13 | 2 | worker |
| T15 | Switch the dashboard to the new pages | T14 | 3 | worker |
| T16 | Remove unused dashboard components | T15 | 4 | worker |
| T17 | Remove unused dashboard API code | T16 | 5 | worker |
| T18 | Remove the product scan's code | T11, T12 | 8 | worker |
| T19 | Delete the product scan's tables | T18 | 9 | worker |

## Tasks

### T1: Add tables, code lists and shared helpers
- depends_on: []
- executor: worker
- spec: outcome
- files: `backend/src/db/schema.ts`, `backend/src/db/migrations/0003_emerging_scan.sql` (new), `backend/src/db/migrations/meta/0003_snapshot.json` (new), `backend/src/db/migrations/meta/_journal.json`, `backend/src/taxonomy.ts`, `backend/src/util.ts`, `backend/src/week.ts` (new), `backend/src/queue.ts`, `backend/src/quotes.ts` (new), `backend/src/extract/quotecheck.ts`, `backend/test/foundation.test.ts` (new), `backend/test/models.test.ts`
- read_first: `docs/emerging-tech-scan/interfaces.md#code-lists`, `docs/emerging-tech-scan/interfaces.md#shared-helpers`, `docs/emerging-tech-scan/interfaces.md#tables`
- context:
  - Outcome: the five new tables exist beside the old ones, and the code lists and text helpers other tasks import are in place.
  - The table code in `interfaces.md#tables` goes into `backend/src/db/schema.ts` as it is, just before `export type User` at line 222; the row types go at the end. Add `type AnySQLiteColumn` to the import from `drizzle-orm/sqlite-core` on line 1. `now` and `ts` exist at lines 3-4.
  - The code lists in `interfaces.md#code-lists` go into `backend/src/taxonomy.ts`, just before `/** The codes of a code list` at line 136. `codeNamed` goes at the end of the file.
  - `weekStartFor` and `weekStartUtc` are in `backend/src/queue.ts:5-14`. `normaliseQuoteText` and `quoteFound` are in `backend/src/extract/quotecheck.ts:4-20`.
  - `backend/test/models.test.ts:9-30` lists every table by name.
- steps:
  1. Add the tables and row types to `backend/src/db/schema.ts`. Run `npx drizzle-kit generate --name emerging_scan` in `backend`. It asks nothing and writes the SQL file, the snapshot and the journal entry. Do not edit them.
  2. Add the code lists and `codeNamed` to `backend/src/taxonomy.ts`.
  3. Add `textKey` and `technologyKey` to `backend/src/util.ts`. `technologyKey` applies `textKey`, then removes one final `s` from each word longer than 3 letters.
  4. Move `weekStartFor` and `weekStartUtc`, with their comments, to `backend/src/week.ts`. In `backend/src/queue.ts` put `export { weekStartFor, weekStartUtc } from "./week.ts";` in their place, so that existing imports keep working.
  5. Move `normaliseQuoteText` and `quoteFound` to `backend/src/quotes.ts`. In `backend/src/extract/quotecheck.ts` import `quoteFound` from `"../quotes.ts"` for `applyQuoteCheck`, and add `export { normaliseQuoteText, quoteFound } from "../quotes.ts";`.
  6. In `backend/test/models.test.ts`, add the five new names to the expected table list, in alphabetical order. This is the only change to an existing test.
- test_cases:
  - "compares titles by their words": `textKey("  Quantum–Link: Holds, 30 Days! ")` is `"quantum link holds 30 days"`, and `textKey("量子ネットワーク、始動")` is `"量子ネットワーク 始動"`.
  - "matches technology names in singular and plural": `technologyKey("Quantum Networks")` equals `technologyKey("quantum network")`, and `technologyKey("AI gas")` is `"ai gas"`.
  - "finds a code by its name": `codeNamed(FIELDS, " security AND privacy ")` is `"security"`, `codeNamed(STAGES, "standard or rule")` is `"standard"`, and `codeNamed(STAGES, "unknown")` and `codeNamed(STAGES, null)` are `null`.
  - "fills publication defaults": insert a publisher, then a publication with only the columns that have no default. It reads back with status `"new"`, `summary` `""`, `needs_page` false, `sort_attempts` 0, `check_passed` null and a Date in `discovered_at`.
  - "lists a publication once": inserting two `list_entries` rows for the same publication in different weeks throws an error with code `SQLITE_CONSTRAINT_UNIQUE`.
- verify:
  1. `cd backend && npx vitest run test/foundation.test.ts` → expect: exit 0, `5 passed`
  2. `cd backend && npx drizzle-kit generate` → expect: exit 0, `No schema changes, nothing to migrate`
  3. `cd backend && npm run typecheck && npm run lint && npm test` → expect: exit 0, no failed tests
- out_of_scope: removing old tables or old code lists.

### T2: Load the register of publishers and technologies
- depends_on: [T1]
- executor: worker
- files: `backend/src/seed/register.ts` (new), `backend/src/seed/publishers.yaml` (new), `backend/src/seed/technologies.yaml` (new), `docs/emerging-tech-scan/assets/publishers.yaml`, `docs/emerging-tech-scan/assets/technologies.yaml`, `backend/test/register.test.ts` (new)
- read_first: `docs/emerging-tech-scan/interfaces.md#code-lists`, `docs/emerging-tech-scan/interfaces.md#tables`
- context:
  - Produces, in `backend/src/seed/register.ts`:
    ```ts
    export type SeedCounts = { publishers: number; feeds: number; technologies: number; disabled: number };
    export function loadRegister(db: Db, paths: { publishers?: string; technologies?: string } = {}): SeedCounts;
    ```
  - Copy the style of `backend/src/seed/loader.ts:36-82`: strict zod objects, `InputError` messages naming the entry and file, one transaction, upsert, then switch off what is no longer listed.
  - T1 provides the tables `publishers`, `feeds` and `technologies` in `backend/src/db/schema.ts`, `FIELDS`, `STAGES`, `MSF_LINKS`, `PUBLISHER_TYPES` and `codes()` in `backend/src/taxonomy.ts`, and `technologyKey(name)` in `backend/src/util.ts`. Import them.
  - `publishers.yaml` is a list. An entry: `{name, homepage, type, country, language, note?, feeds: [{kind, url, links?, name?, country?}]}`. `kind` is `feed`, `page` or `pubmed`. `language` is two letters; `country` is two or three.
  - `technologies.yaml` is an object: `{technologies: [{name, field, description, stage, msf_link}], not_followed: [names]}`. `field`, `stage` and `msf_link` are codes. Every key is required, and `not_followed` may be empty.
- steps:
  1. `git mv` the two YAML files from `docs/emerging-tech-scan/assets/` to `backend/src/seed/`. They are the default paths.
  2. Check both files with strict zod schemas. Beyond types: a `page` feed needs `links`, which must compile as a RegExp; a `pubmed` feed needs `country`; a `feed` or `page` `url` must be a URL. Throw `InputError`, worded `Invalid publisher 3 in publishers.yaml: <details>` or `Invalid technology 3 in technologies.yaml: <details>`, counting from 0. For a file of the wrong overall shape the message is `Invalid seed file <file>: <details>`.
  3. Before writing, throw `InputError` when a publisher name, a feed url or a `technologyKey` appears twice: `Listed twice in <file>: <value>`. The value is the name or url as written the second time.
  4. In one transaction, upsert publishers by `name` and feeds by `url` (so a feed can move to another publisher), setting every column from the file and `enabled: true`. Columns missing from the file become null. Leave `etag`, `last_modified`, `last_polled_at`, `last_new_at`, `last_error` and `created_at` of existing rows alone.
  5. In the same transaction, upsert technologies by `name_key`, setting `name`, `field`, `description`, `stage`, `msf_link`, `origin: "register"` and `enabled: true`. Leave `first_seen_at` of existing rows alone.
  6. Then switch off (`enabled: false`) publishers and feeds that are enabled but not in the file, technologies with origin `register` that are enabled but not in the file, and any enabled technology whose `name_key` equals the `technologyKey` of a name under `not_followed`. `disabled` is the number of rows switched off. Technologies with origin `scan` that are not under `not_followed` stay on.
  7. Return the number of publishers, feeds and technologies in the files, and `disabled`.
- test_cases:
  - "loads the approved register": `loadRegister(testDb())` returns `{ publishers: 134, feeds: 182, technologies: 51, disabled: 0 }`, and a second call on the same database returns the same.
  - "switches off what is no longer listed": load a small register with two publishers, then one without the second. The second publisher and its feed have `enabled` false and `disabled` is 2.
  - "keeps reading state when a feed is loaded again": set `etag` and `last_polled_at` on a feed, load again, and both are unchanged.
  - "stops following a technology": insert a technology with origin `scan`, load a file that names it in the plural under `not_followed`, and it is switched off. Another with origin `scan` stays on.
  - "rejects a page without links": error `Invalid publisher 0 in publishers.yaml:` followed by details.
  - "rejects a name listed twice": error `Listed twice in publishers.yaml: NIST`.
- verify:
  1. `cd backend && npx vitest run test/register.test.ts` → expect: exit 0, `6 passed`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: `backend/src/seed/loader.ts`, `backend/src/cli.ts`, and the content of the YAML files.

### T3: Add the news page and PubMed readers
- depends_on: []
- executor: worker
- files: `backend/src/discover/page.ts` (new), `backend/src/discover/pubmed.ts` (new), `backend/src/seed/journals.yaml` (new), `docs/emerging-tech-scan/assets/page.ts`, `docs/emerging-tech-scan/assets/pubmed.ts`, `docs/emerging-tech-scan/assets/journals.yaml`, `backend/test/page.test.ts` (new), `backend/test/pubmed.test.ts` (new)
- context:
  - The three source files are written and were tried on the live sites. This task puts them in place and adds their tests. If a test shows a real fault in them, report BLOCKED.
  - `page.ts` exports `findDate`, `readLinks`, `pageDate` and `outsideLinks`. `pubmed.ts` exports `searchTerm`, `parsePapers`, `searchPapers`, `JOURNAL_SEARCH` and `PAPERS_PER_COUNTRY`, and reads `backend/src/seed/journals.yaml`.
  - `searchPapers` calls `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi` (JSON: `{"esearchresult":{"idlist":["1"]}}`), then `efetch.fcgi` (XML).
- steps:
  1. `git mv` `page.ts` and `pubmed.ts` from `docs/emerging-tech-scan/assets/` to `backend/src/discover/`, and `journals.yaml` to `backend/src/seed/`.
  2. Write `backend/test/page.test.ts` and `backend/test/pubmed.test.ts` with the cases below. Build the HTML and XML as short strings in the tests.
- test_cases:
  - In `page.test.ts`:
    - "reads dates in the ways news pages write them": `3 December 2026`, `3rd Dec 2026`, `Dec 3, 2026`, `2026-12-03`, `2026.12.03`, `2026年12月3日` and `03/12/2026` all give `2026-12-03T00:00:00.000Z`. `31 February 2026` and `no date` give null.
    - "lists the articles on a page": base `https://q.example/news`, pattern `/news/\d+`, and a list with five items: a link to `/news/1` holding `<h3>Quantum link holds for 30 days</h3>` next to `<span>3 December 2026</span>`; a link to `/news/2#top` reading `Second story with a long title`; a link to `/about`; a link to `/news/3` reading `Short`; and a link to `/index.php/news/20261201-third` reading `Third story has its date in the address`. The result is three links: `https://q.example/news/1` dated 2026-12-03, `https://q.example/news/2` with date null, and `https://q.example/news/20261201-third` dated 2026-12-01.
    - "keeps the longer title of a repeated link": two links to one address, with titles of 25 and 40 characters, give one entry with the longer title.
    - "finds the date an article states": a `citation_online_date` meta tag of `2026/12/03`, a JSON-LD script with `"datePublished": "2026-12-03T08:00:00Z"` and a `<time datetime="2026-12-03">` each give 2026-12-03 on their own. An empty string gives null.
    - "lists links to other sites only": for base `https://news.b.com/story`, an article with links to `https://www.a.org/x#y`, `/in`, `https://b.com/` and `mailto:x@y.z` gives one link, `https://www.a.org/x`.
  - In `pubmed.test.ts`:
    - "reads papers with an abstract and a DOI": XML with three `PubmedArticle` elements, one without an abstract and one without a DOI, gives one paper. It has `url` `https://doi.org/10.1/abc`, `title` without its final full stop, `journal` `Science` (from `Science (New York, N.Y.)`), the abstract's two parts joined by a space, and `country` `JP` from the affiliation `RIKEN, Wako, Japan.` although `US` was searched.
    - "prefers the online date": with both `ArticleDate` 2026-12-09 and `PubDate` Dec 2026 the date is 2026-12-09; with `PubDate` only it is 2026-12-01.
    - "searches by country and dates": `searchPapers(fetcher, "KR", 2026-12-02, 2027-01-01)` sends `mindate=2026/12/02`, `maxdate=2027/01/01` and `tool=techscan`, a `term` that ends with `"Korea"[ad]`, and no parameter named `email`. It never asks for `/robots.txt`. An empty `idlist` gives `[]` after one request.
- verify:
  1. `cd backend && npx vitest run test/page.test.ts test/pubmed.test.ts` → expect: exit 0, `8 passed`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0

### T4: Collect publications and open their pages
- depends_on: [T1, T3]
- executor: worker
- spec: outcome
- files: `backend/src/collect.ts` (new), `backend/src/fetch/pages.ts` (new), `backend/src/fetch/text.ts`, `backend/test/collect.test.ts` (new), `backend/test/pages.test.ts` (new)
- read_first: `docs/emerging-tech-scan/interfaces.md#tables`, `docs/emerging-tech-scan/interfaces.md#readers`, `docs/emerging-tech-scan/interfaces.md#collect-and-open-pages`, `docs/emerging-tech-scan/design.md#collect`, `docs/emerging-tech-scan/design.md#open-pages`
- context:
  - Outcome: `collect` saves new publications from every due feed, and `openPages` fills in text and dates for those that need their page. Signatures are in `interfaces.md#collect-and-open-pages`.
  - T1 provides the tables and `textKey` in `backend/src/util.ts`. T3 provides `readLinks`, `pageDate` and `outsideLinks` in `backend/src/discover/page.ts`, and `searchPapers` in `backend/src/discover/pubmed.ts`. Import them.
  - Copy the polling loop of `backend/src/discover/feeds.ts:26-87`: feeds one after another, the 20 hour cutoff, `etag` and `lastModified`, and a try and catch around each feed. Only feeds that are switched on, and whose publisher is, are read, by id.
  - `normaliseUrl` and `pdfToText` are in `backend/src/fetch/text.ts:38-61`. PDF detection: `backend/src/fetch/documents.ts:59-61`.
  - `readFeed` by `feed.kind`:
    - `feed`: rss-parser. The address is `item.link` resolved against `feed.url`; items without one are left out. The summary is the longest of `contentSnippet`, `content:encodedSnippet` and `summary`, with tags removed and white space collapsed, cut to `MAX_TEXT_CHARS`. The date is `isoDate`; an invalid one counts as none.
    - `page`: `readLinks(html, result.url, feed.links)`, with summary `""`. No links at all throws `Error("No article links found")`.
    - `pubmed`: `searchPapers(fetcher, feed.country, from, now)`, where `from` is 90 days before `now` when `feed.last_new_at` is null and 30 days otherwise. The summary is the abstract. `etag` and `last_modified` are null. It never returns null.
    - For all kinds: addresses go through `normaliseUrl`, titles have white space collapsed, items with an empty title are left out, a date later than `now` becomes `now`, and at most the first 200 items are returned.
  - Saving an item: leave out those dated more than `COLLECT_DAYS` before `now`, those whose address is known, and those whose `textKey(title)` has 20 characters or more and is known. Known means in `publications` already, or saved earlier in this run.
  - Columns: `publisher_name` is the item's, else the feed's `name`, else the publisher's. `country` is the item's, else the publisher's. `publisher_type` and `language` are the publisher's. `date_kind` is `published` with a date. Without one it is `found` with `published_at: now` when the feed's `last_new_at` was not null before this reading, else `unknown` with null. `needs_page` is true when the item had no date, the feed's kind is `page`, or the summary is under 80 characters. `discovered_at` is `now`.
  - After a reading that worked: `last_polled_at: now`, `last_error: null`, the new `etag` and `last_modified`, and `last_new_at: now` if anything was saved. When nothing has changed (304): only `last_polled_at` and `last_error: null`. After a failure: `last_polled_at: now` and `last_error`, cut to 300 characters; the run's `errors` gets `<publisher name>: <message>`. `feeds_read` counts those that worked, 304 included. The register guarantees `links` on a `page` feed and `country` on a `pubmed` feed; throw `Error("Feed without links")` or `Error("Feed without country")` where the types need it.
  - `readPage`: fetches with the default robots check, and reads a PDF with `pdfToText` (title and date null, no links). For HTML: `htmlToText`; the date is `pageDate` of the whole decoded response, else the one from `htmlToText`; links are `outsideLinks` of `htmlToText`'s new `html`, with `result.url`. Empty text throws `FetchError("No text on the page: <url>")`. Any other error, such as one from the parser or a broken download, is rethrown as `FetchError("Could not read <url>: <message>")`; a `FetchError` passes through unchanged.
  - `openPages` takes publications with status `new` and `needs_page` true, by id, up to `limit`, one after another. Whatever happens, `needs_page` becomes false. On success: `page_text` is the text; a page date replaces the saved date, with `date_kind: "published"`, and a later one than `now` becomes `now`. The page's title replaces the saved one (with its `title_key`) only when it has 20 characters or more and its `textKey` is contained in the saved title's `textKey`, because links on news pages often hold the title and a teaser. Then a date more than `COLLECT_DAYS` before `now` gives status `too_old`. In any case, also after a failure, an item whose `date_kind` is still `unknown` gets status `no_date`.
- steps:
  1. Add `html: string | null` to `PageText` in `backend/src/fetch/text.ts`: the article's `innerHTML`, read before the line breaks are added at line 24, and null wherever `text` is null because nothing was read.
  2. Write `backend/src/fetch/pages.ts` and `backend/test/pages.test.ts`.
  3. Write `backend/src/collect.ts` and `backend/test/collect.test.ts`.
- test_cases:
  - In `pages.test.ts`:
    - "reads an article's text, date and outside links": also shows that a link in `<nav>` is not returned.
    - "reports a page without text": `FetchError` with the message above.
    - "fills in text, title and date": the saved title `Quantum link holds for 30 days The institute said on Monday` becomes the page's `Quantum link holds for 30 days`; an unrelated page title leaves the saved one.
    - "sets aside pages that are too old or have no date": statuses `too_old` and `no_date`.
    - "keeps a dated item whose page fails": status stays `new`, `needs_page` is false, `pages_failed` is 1.
    - "stops at the limit": with three waiting and a limit of 2, one still has `needs_page` true.
  - In `collect.test.ts`:
    - "saves new items from a feed once": a second run a day later with the same feed saves nothing new.
    - "skips items that are old or repeat a title": an item 91 days old, and the same long title at another address.
    - "reads a news page": items get `needs_page` true.
    - "saves a paper under its journal and country": a `pubmed` feed.
    - "dates an undated item only after the first reading": `unknown` in the first run; a new undated item in a later run is `found`.
    - "records a failed feed and reads the rest": the first feed answers 403; `last_error` is set, `errors` is `["<publisher>: HTTP 403 for <url>"]`, and the second feed's items are saved. When the first works again its `last_error` is null.
    - "does not read a feed again within 20 hours": no requests in the second run, 1 hour later.
    - "sends the saved etag and accepts 304": nothing is saved and `feeds_read` is 1.
- verify:
  1. `cd backend && npx vitest run test/pages.test.ts test/collect.test.ts` → expect: exit 0, `14 passed`
  2. `cd backend && npx vitest run test/fetch-text.test.ts test/fetch-documents.test.ts` → expect: exit 0, no failed tests
  3. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: `backend/src/discover/feeds.ts` and `backend/src/fetch/documents.ts` belong to the product scan; copy from them, do not change them.

### T5: Sort and score publications
- depends_on: [T1]
- executor: worker
- spec: outcome
- files: `backend/src/ask.ts` (new), `backend/src/technologies.ts` (new), `backend/src/sort.ts` (new), `backend/src/prompts/sort_v1.md` (new), `docs/emerging-tech-scan/assets/prompts/sort_v1.md`, `backend/test/ask.test.ts` (new), `backend/test/sort.test.ts` (new)
- read_first: `docs/emerging-tech-scan/interfaces.md#tables`, `docs/emerging-tech-scan/interfaces.md#ask-the-model`, `docs/emerging-tech-scan/interfaces.md#technologies`, `docs/emerging-tech-scan/interfaces.md#sort`, `docs/emerging-tech-scan/assets/prompts/sort_v1.md`
- context:
  - Outcome: `sortPending` gives every waiting publication a verdict and, when it is emerging, a field, a technology and a score. `askModel` and `findTechnology` are ready for the later steps. Signatures are in `interfaces.md`.
  - T1 provides the tables, `FIELDS`, `STAGES` and `codeNamed` in `backend/src/taxonomy.ts`, and `technologyKey` in `backend/src/util.ts`. `loadPrompt`, `LLMError` and `FakeLLM` are in `backend/src/llm.ts`, `mapLimit` and `ymd` in `backend/src/util.ts`.
  - `askModel` copies the retry of `backend/src/extract/extractor.ts:61-85`, including its text after an invalid reply: `\n\nYour previous reply was invalid: <reason, at most 500 characters>\nReply again with one valid JSON object only.` It retries after an `LLMError` or a `ZodError`. After the second it throws `ModelError` with the reason as its message. Other errors pass through. It saves one `llm_calls` row per call: with the token counts and `ok: true` when a reply came back and `parse` took it, else `ok: false` with the reason in `error` (and the token counts if a reply came back). `model` is `llm.model`.
  - `promptWithTechnologies` lists switched-on technologies only, each in double quotes, joined by `; `.
  - Waiting means status `new` and `needs_page` false. Take them by id, in batches of 12, `concurrency` batches at a time. The user message is a JSON array of `{id, source, title, date, text}`: `id` counts from 1 in the batch, `source` is `publisher_name`, `date` is `ymd(published_at)`, and `text` is the longer of `page_text` and `summary`, cut to 900 characters. The system prompt is `promptWithTechnologies(db, loadPrompt("sort_v1"))`. `maxTokens` is 12000, purpose `sort`, `prompt` `sort_v1`. With nothing waiting, return zeros without asking.
  - The reply is `{"items": [...]}` as the prompt file describes. Check each item on its own, so that one bad item does not spoil its batch. Scores become whole numbers from 0 to 5 (round, then clamp; anything that is not a number is 0). An unknown stage is null.
  - Not emerging: status `not_emerging`, nothing else is saved.
  - Emerging: status `sorted`; `stage_move` is saved as `movement` and `what` as `finding`. The technology comes from `watch`, else from `new_technology`, through `findTechnology`. Found and switched on: set `technology_id`, and use that technology's field whatever the reply says. Found but switched off: leave `technology_id` and `new_technology` null, so it can never be listed. Not found: a `new_technology` name is saved in `new_technology`, and a `watch` name that is not followed is treated the same way. The field is otherwise `codeNamed(FIELDS, field)`, or null.
  - `score` is `scoreOf`: advance x 8 + movement x 6 + reach x 4 + `sourcePoints(publisher_type)`.
  - A failed attempt: an item missing from the reply or invalid (`emerging` is not a boolean, or it is emerging and `what` is blank), and every item of a batch whose question ended in `ModelError`. It adds 1 to `sort_attempts`; at 3 the status becomes `sort_failed`. But when every batch of the run ended in `ModelError`, change no publication and throw `Error("Sorting failed: <last message>")`, because then the model service is down.
  - `SortStats`: `sorted` counts publications given a verdict, `emerging` those with status `sorted`, `sort_failed` those with a failed attempt in this run.
- steps:
  1. `git mv docs/emerging-tech-scan/assets/prompts/sort_v1.md backend/src/prompts/sort_v1.md`.
  2. Write `backend/src/ask.ts` and its tests.
  3. Write `backend/src/technologies.ts`, covered by the sort tests.
  4. Write `backend/src/sort.ts` and its tests.
- test_cases:
  - In `ask.test.ts`: "returns the parsed reply and records the call"; "asks again after an invalid reply" (the second user message ends with the text above; two `llm_calls` rows, `ok` false then true); "gives up after two failures" (`ModelError`, two rows with `ok` false).
  - In `sort.test.ts`:
    - "scores an emerging item": university, advance 4, stage_move 3, reach 3 gives 72; the same for company research gives 67.
    - "links a followed technology and uses its field": the reply's field is different. The system prompt sent holds the technology's name in double quotes, and no `{{`.
    - "keeps a new technology's name until it is checked": no row is added to `technologies`.
    - "matches a proposed name to a technology already followed": plural and capital letters differ.
    - "never lists a technology that was switched off": both links are null.
    - "marks the rest as not emerging".
    - "clamps scores": 9, -1 and `"x"` give 5, 0 and 0.
    - "counts a failed attempt for an item the reply leaves out": after three runs its status is `sort_failed`, and the other items of the batch are sorted in the first run.
    - "changes nothing when every batch fails": throws `Sorting failed:` and `sort_attempts` stays 0.
    - "never mentions the ministry": neither the system prompt nor the user message sent contains `MSF`, `ministry` or `social service`.
- verify:
  1. `cd backend && npx vitest run test/ask.test.ts test/sort.test.ts` → expect: exit 0, `13 passed`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: the wording of the prompt.

### T6: Choose a balanced list
- depends_on: [T5]
- executor: worker
- files: `backend/src/select.ts` (new), `backend/test/select.test.ts` (new)
- read_first: `docs/emerging-tech-scan/interfaces.md#tables`, `docs/emerging-tech-scan/interfaces.md#select`, `docs/emerging-tech-scan/design.md#select`
- context:
  - Produces `LIST_SIZE`, `MAX_PER_FIELD`, `MIN_SCORE`, `Candidate`, `chooseList` and `loadCandidates`, as in `interfaces.md#select`.
  - T1 provides the tables and `technologyKey` (`backend/src/util.ts`). T5 provides `sourcePoints(publisherType: string): number` in `backend/src/sort.ts`.
  - Order, used everywhere: score, highest first; then `source_points`, highest first; then `published_at`, newest first; then `id`, lowest first.
  - `msf_link` is never read in this file.
- steps:
  1. Write `chooseList`. Sort the candidates in the order above. First pass: go through them and take one if its field has none yet, its technology has not been taken, and fewer than 10 are taken. Second pass: go through the rest in order and take one if its field has fewer than 2, its technology has not been taken, and fewer than 10 are taken. Return those taken, in the order above. It does not look at `check_passed`, and does not apply `MIN_SCORE`.
  2. Write `loadCandidates`: publications with status `sorted`, `score` at least `MIN_SCORE`, `field` not null, `published_at` not null, `check_passed` null or true, and no row in `list_entries`, left joined with their technology. Keep those with a switched-on technology, or with no `technology_id` and a `new_technology`. Keep those dated on or after `now` minus `windowDays` days. The date compared is `published_at`; for a publication with a `via_id` it is `discovered_at`, because an original may be older than the news story that led to it.
  3. `technology` is `technologyKey` of the technology's name, or of `new_technology` when `technology_id` is null. `source_points` is `sourcePoints(publisher_type)`.
- test_cases:
  - "takes the best of each field first": scores quantum 90, 88, 86 and robotics 55 give 90, 88, 55. The third quantum item is left out.
  - "lists one publication for a technology": the two best share a technology, so the second is skipped.
  - "stops at ten": 24 candidates over 8 fields, each with its own technology, give 10, and every field is present.
  - "breaks ties by source, date, then id": four candidates with score 70, each with its own field and technology: id 1 with 5 source points dated 5 January; id 2 with 10, dated 3 January; id 4 and id 3 with 10, dated 4 January. The order is 3, 4, 2, 1.
  - "loads only publications that can be listed": one good row, and one row each that is below 50, has no field, is already listed, failed its check, is 31 days old with a window of 30, has a switched-off technology, or has neither technology nor proposed name. Only the good one is returned. With a window of 90 the 31-day-old one is returned too.
  - "keeps an older original found through a recent story": `via_id` set, `published_at` 200 days ago, `discovered_at` today, window 30: returned.
  - "ignores the MSF link": `chooseList(loadCandidates(...))` is the same after every `msf_link` changes from `none` to `direct`.
- verify:
  1. `cd backend && npx vitest run test/select.test.ts` → expect: exit 0, `7 passed`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0

### T7: Trace a news story to its original publication
- depends_on: [T4, T5]
- executor: worker
- files: `backend/src/original.ts` (new), `backend/src/prompts/original_v1.md` (new), `docs/emerging-tech-scan/assets/prompts/original_v1.md`, `backend/test/original.test.ts` (new)
- read_first: `docs/emerging-tech-scan/interfaces.md#tables`, `docs/emerging-tech-scan/interfaces.md#ask-the-model`, `docs/emerging-tech-scan/assets/prompts/original_v1.md`
- context:
  - Produces, in `backend/src/original.ts`:
    ```ts
    export type OriginalResult = { kind: "none" } | { kind: "listed" } | { kind: "found"; publication: Publication; content: PageContent };
    export function findOriginal(db: Db, fetcher: Fetcher, llm: LLMClient, story: Publication, page: PageContent, now: Date): Promise<OriginalResult>;
    ```
  - From T4, `backend/src/fetch/pages.ts`: `readPage(fetcher, url): Promise<PageContent>`, which throws `FetchError` (`backend/src/fetch/http.ts:14-19`), and `type PageContent = { url: string; title: string | null; text: string; published_at: Date | null; links: { text: string; url: string }[] }`.
  - From T5: `askModel(db, llm, { purpose, prompt, system, user, maxTokens?, parse })` and `ModelError` in `backend/src/ask.ts`, and `scoreOf(parts: { advance; movement; reach }, publisherType: string): number` in `backend/src/sort.ts`.
  - From T1: `Publication` and the tables in `backend/src/db/schema.ts`, and `textKey` in `backend/src/util.ts`. `normaliseUrl` is in `backend/src/fetch/text.ts`, `loadPrompt` in `backend/src/llm.ts`.
- steps:
  1. `git mv docs/emerging-tech-scan/assets/prompts/original_v1.md backend/src/prompts/original_v1.md`.
  2. In `backend/src/original.ts`, write `findOriginal`. Return `{ kind: "none" }` unless `story.publisher_type` is `media` or `state_media` and `page.links` has an entry left after removing excluded hosts: `arxiv.org`, `medrxiv.org`, `biorxiv.org`, `ssrn.com`, `researchgate.net`, `github.com`, `techxplore.com`, `phys.org`, `sciencedaily.com`, `thequantuminsider.com`, `x.com`, `twitter.com`, `facebook.com`, `linkedin.com`, `youtube.com`, `instagram.com`, `t.co`, `bsky.app`, `reddit.com`, each with its subdomains.
  3. Ask the model: purpose `original`, prompt `original_v1`, system `loadPrompt("original_v1")`, user message `JSON.stringify({ title: story.title, story: page.text.slice(0, 6000), links })`, where `links` holds the links left as `{ n, text, url }`, `n` from 1. The reply is `{ link: number | null, publisher: string | null, publisher_type: string | null }`; check it with zod in `parse`, where a missing value counts as null. Return none when `link` is null or not one of the numbers, when `publisher` is empty, when `publisher_type` is not one of `government`, `research_institute`, `university`, `journal`, `international_body`, `company_research`, or when `askModel` throws `ModelError`.
  4. Read the link with `readPage`. Return none on `FetchError`, when the text has fewer than 200 characters, when the title is null, or when the page that opened is on an excluded host or on the story's own host (ignoring `www.`).
  5. Look for the original in `publications`, by `normaliseUrl(content.url)`, `normaliseUrl` of the link, or a `title_key` equal to `textKey(content.title)` when that has 20 characters or more. If it is in `list_entries`, return `{ kind: "listed" }`. If it exists and its `check_passed` is false, return none.
  6. Otherwise save it, as a new row or over the existing one: `url` is `normaliseUrl(content.url)` (an existing row keeps its own), `via_id` the story's id, `title` and `title_key` from the page, `page_text` the text, `published_at` the page's date (a later one than `now` becomes `now`), else the story's; `date_kind` `published`, or `found` when the page gives no date; `discovered_at` `now`, `status` `sorted`, `needs_page` false. `field`, `technology_id`, `new_technology`, `stage`, `advance`, `movement`, `reach` and `finding` are copied from the story. `check_passed`, `check_reason`, `checked_at`, `read_from`, `whats_new`, `application`, `main_limit` and `title_english` are set to null. The publisher is the switched-on one in `publishers` whose `homepage` has the same host, ignoring `www.`: then `publisher_id`, `publisher_name`, `publisher_type`, `country` and `language` come from it. If there is none, `publisher_id`, `country` and `language` are null, and name and type come from the reply. `score` is `scoreOf` with the original's type. Return `{ kind: "found", publication, content }`.
- test_cases:
  - "follows a link to an official publication": an unknown host gives `publisher_id` null and score `scoreOf` with the reply's type.
  - "uses the register for a known publisher": name, type and country come from `publishers`.
  - "never follows excluded sites": the only link is `https://export.arxiv.org/abs/1`; none, and the model is not asked.
  - "ignores publishers of other types": reply type `other`; none.
  - "keeps the story when the original cannot be opened": none, and no row is added.
  - "reports an original that is already listed".
  - "asks only about news stories": a university's publication with links gives none, and the model is not asked.
- verify:
  1. `cd backend && npx vitest run test/original.test.ts` → expect: exit 0, `7 passed`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: the wording of the prompt.

### T8: Check a pick against its page
- depends_on: [T7]
- executor: worker
- review: opus
- files: `backend/src/check.ts` (new), `backend/src/prompts/check_v1.md` (new), `docs/emerging-tech-scan/assets/prompts/check_v1.md`, `backend/test/check.test.ts` (new)
- read_first: `docs/emerging-tech-scan/interfaces.md#tables`, `docs/emerging-tech-scan/interfaces.md#check`, `docs/emerging-tech-scan/design.md#check`, `docs/emerging-tech-scan/assets/prompts/check_v1.md`
- context:
  - Produces `checkPublication` in `backend/src/check.ts`, as in `interfaces.md#check`.
  - From T7, `backend/src/original.ts`: `findOriginal(db, fetcher, llm, story, page, now)`, which gives `{ kind: "none" }`, `{ kind: "listed" }` or `{ kind: "found", publication, content }`. It saves the original in `publications` and does not throw for a page or a model that fails.
  - From T4, `backend/src/fetch/pages.ts`: `MAX_TEXT_CHARS = 30_000`, `readPage(fetcher, url): Promise<PageContent>` which throws `FetchError`, and `type PageContent = { url: string; title: string | null; text: string; published_at: Date | null; links: { text: string; url: string }[] }`.
  - From T5, `backend/src/ask.ts`: `askModel(db, llm, { purpose, prompt, system, user, maxTokens?, parse })` which throws `ModelError`. `backend/src/technologies.ts`: `findTechnology(db, name)` and `promptWithTechnologies(db, prompt)`.
  - From T1: `quoteFound(quote, text, threshold = 90)` in `backend/src/quotes.ts`, `codeNamed` and `STAGES` in `backend/src/taxonomy.ts`, `technologyKey` in `backend/src/util.ts`.
  - `loadPrompt` is in `backend/src/llm.ts`.
  - Reasons saved in `check_reason`, verbatim:
    `The page could not be read, and the source gives no summary` · `The page does not show this title` · `Not the same publication` · `Not emerging: <reason>` · `No quote supports what is new` · `No quote supports the stage` · `No technology named` · `Technology not followed` · `Listed as its original publication` · `Its original publication is already listed`
- steps:
  1. `git mv docs/emerging-tech-scan/assets/prompts/check_v1.md backend/src/prompts/check_v1.md`.
  2. In `backend/src/check.ts`, write `checkPublication`. Load the publication and call `readPage`. On `FetchError` (from `backend/src/fetch/http.ts`) go on without a page. With a page, call `findOriginal`:
     - `listed`: fail the story with `Its original publication is already listed`.
     - `found`: run steps 3 to 7 on the original, with its content. If it passes, fail the story with `Listed as its original publication` and return `passed`. If the outcome is `error`, return `error`. If it fails, go on with the story itself.
  3. Choose the text. From the page, when it shows the title, where `pageTitle` is `content.title ?? ""`: `quoteFound(title, pageTitle, 80)` or `quoteFound(pageTitle, title, 80)`, or `quoteFound(title, text.slice(0, 2000), 80)`; and it has 200 characters or more. Without a page, use the saved `page_text` if it has 200 characters or more. Both count as `read_from: "full"`. Otherwise use `summary` if it has 200 characters or more, with `read_from: "summary"`. Otherwise fail: `The page does not show this title` when a page with 200 characters or more was read, else `The page could not be read, and the source gives no summary`.
  4. Ask the model: purpose `check`, prompt `check_v1`, system `promptWithTechnologies(db, loadPrompt("check_v1"))`, user `JSON.stringify({ title, publisher: publisher_name, finding, text })`, with the text cut to `MAX_TEXT_CHARS`. Parse with zod: the two booleans are required; every other value is a string or null, where missing and blank count as null. `ModelError` gives the outcome `error` and saves nothing on the publication.
  5. If `same_publication` is false, `read_from` is `full` and `summary` has 200 characters or more, repeat step 4 once with the summary, and `read_from` is `summary` from then on. If it is still false, or there is no such summary, fail with `Not the same publication`. If `emerging` is false, fail with `Not emerging: <reason>`, or `Not emerging: no reason given`.
  6. Check the quotes with `quoteFound` against `title + "\n" + text`, the saved title and the text last sent. A claim is good when its value and its quote are both given and the quote is found; `stage` must also be a known name (`codeNamed(STAGES, stage)`). If `whats_new` or `stage` is not good, or `application` or `limit` is given with a quote that is missing or not found, ask once more with the same user message followed by `\n\nThese quotes were not found in the text: <names, comma separated>. Copy each quote exactly from the text, or use null.` The names are `stage`, `whats_new`, `application`, `limit`, in that order. Use the second reply instead of the first, unless it ends in `ModelError`. Apply the rules of step 5 to it: if it now says `same_publication` false, or `emerging` false, fail at once with that reason. Then, if `whats_new` is still not good, fail with `No quote supports what is new`; else if `stage` is not good, with `No quote supports the stage`. An `application` or `limit` without a good quote is saved as null.
  7. Find the technology. The name is `technology`, else `new_technology`, else the technology the publication already has, else its saved `new_technology`. None: fail with `No technology named`. `findTechnology` finds it switched off: fail with `Technology not followed`. It is not found: add a row with that name, `technologyKey(name)`, the publication's field, the checked stage, `description` and `msf_link` null, `origin: "scan"` and `first_seen_at: now`. Then save on the publication: `check_passed` true, `check_reason` null, `checked_at`, `read_from`, `stage` (the code), `whats_new`, `application`, `main_limit`, `title_english`, `technology_id`, `new_technology` null, and the technology's `field`. Return `passed`.
  8. Failing always means: save `check_passed` false, `check_reason` and `checked_at`, and return `failed`.
- test_cases:
  - Every case uses made-up pages of more than 200 characters.
  - "passes a pick whose claims are on its page": saves every field in step 7.
  - "asks again for quotes it cannot find": the second message names `whats_new`, and the second reply passes.
  - "fails when what is new has no quote", with the reason and no row added to `technologies`.
  - "drops an application and a limit without a quote": passes with both null.
  - "rejects a page with another title": no summary; reason `The page does not show this title`, and the model is not asked.
  - "reads the abstract when the page is refused": 403 and a long summary; passes with `read_from` `summary`.
  - "tries the summary when the page is a different text": the first reply says `same_publication` false, the second passes.
  - "fails a pick that is not emerging": reason `Not emerging: an ordinary product`.
  - "adds a new technology only when the pick passes": origin `scan`, and a later pick naming it in the plural links to the same row.
  - "fails a technology that was switched off".
  - "saves nothing when the model gives no reply": outcome `error`, `check_passed` null.
  - "lists the original of a news story": the story fails with `Listed as its original publication`, the original passes with `via_id` set, and the outcome is `passed`.
  - "keeps the story when its original fails the check": the story passes.
  - "never mentions the ministry": no message sent contains `MSF` or `ministry`.
- verify:
  1. `cd backend && npx vitest run test/check.test.ts` → expect: exit 0, `14 passed`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0
- out_of_scope: the wording of the prompt; choosing which publication to check.

### T9: Make the weekly list and label new technologies
- depends_on: [T6, T8]
- executor: worker
- spec: outcome
- files: `backend/src/weekly.ts` (new), `backend/src/label.ts` (new), `backend/src/prompts/label_v1.md` (new), `docs/emerging-tech-scan/assets/prompts/label_v1.md`, `backend/test/weekly.test.ts` (new), `backend/test/label.test.ts` (new)
- read_first: `docs/emerging-tech-scan/interfaces.md#tables`, `docs/emerging-tech-scan/interfaces.md#weekly-list-and-labels`, `docs/emerging-tech-scan/design.md#weekly-list`, `docs/emerging-tech-scan/assets/prompts/label_v1.md`
- context:
  - Outcome: `makeWeeklyList` fills this week's list with checked publications, and `labelTechnologies` describes technologies the scan added. Signatures are in `interfaces.md#weekly-list-and-labels`.
  - From T6, `backend/src/select.ts`: `chooseList(candidates: readonly Candidate[]): Candidate[]` and `loadCandidates(db, now, windowDays): Candidate[]`; a `Candidate` has `id` and `check_passed: boolean | null`.
  - From T8, `backend/src/check.ts`: `checkPublication(db, fetcher, llm, id, now): Promise<"passed" | "failed" | "error">`.
  - From T5, `backend/src/ask.ts`: `askModel` and `ModelError`. From T1, `backend/src/week.ts`: `weekStartFor(now, tz)`.
  - `makeWeeklyList`: when `list_entries` has a row for `weekStartFor(now, timezone)`, return with that `list_week`, `list_made` false and zero counts. The window is 90 days when `list_entries` is empty, else 30. Then repeat: load the candidates, leave out those whose check ended in `error` in this run, choose the list, and check its first pick with `check_passed` null. Load again after every check, because a check can change a pick's technology and field, or add an original. Stop when every pick has passed, or after 40 checks. The list is then `chooseList` of the candidates that passed. Save it in one transaction, with positions from 1.
  - `checked` counts calls of `checkPublication`, `check_failed` the outcomes `failed`, `check_errors` the outcomes `error`. When there was at least one check and every one ended in `error`, throw `Error("Every check failed")` and save no list. When nothing passed, save nothing and return `list_made` false.
  - `labelTechnologies`: switched-on technologies whose `description` or `msf_link` is null, at most 30, by id. None: return 0 without asking. The user message is a JSON array of `{ id, name, finding }`, where `finding` is the `whats_new` of its publication with `check_passed` true and the newest `checked_at` (then the highest id), or `""`. Ask with `askModel(db, llm, { purpose: "label", prompt: "label_v1", system: loadPrompt("label_v1"), user, parse })`; it returns what `parse` returns, asks once more after an `LLMError` or a `ZodError`, and then throws `ModelError`. The reply is `{ "technologies": [{ id, description, msf_link }] }` with `msf_link` `direct`, `possible` or `none`. Check each entry on its own. Save those that are valid, with a description that is not blank and an id that was sent, and leave the others for the next run. The count returned is of those saved. `ModelError` passes through.
- steps:
  1. `git mv docs/emerging-tech-scan/assets/prompts/label_v1.md backend/src/prompts/label_v1.md`.
  2. Write `backend/src/weekly.ts` and its tests. In the tests, insert sorted publications directly, and answer the check with a `FakeLLM` function that builds its reply from the title in the user message.
  3. Write `backend/src/label.ts` and its tests.
- test_cases:
  - In `weekly.test.ts`:
    - "lists picks that pass, highest score first": positions 1, 2, 3 and `list_week` `2027-01-04` for `now` 2027-01-06T02:00:00Z in Asia/Singapore.
    - "replaces a pick that fails": a third quantum item takes the place of the best one.
    - "makes one list a week": a second call the next day returns `list_made` false and adds nothing. A call 7 days later makes the next list without repeating a publication.
    - "looks back 90 days for the first list and 30 after": an item 60 days old is in the first list; another 60-day-old item is not in the second.
    - "respects the limits after a check changes the technology": two picks that turn out to cover one technology give one entry.
    - "leaves out a pick when the model gives no reply": the others are listed and `check_errors` is 1.
    - "saves no list when every check fails to get a reply": throws `Every check failed`, and `list_entries` is empty.
    - "saves no list when nothing passes": `list_made` false, and the next call checks no publication twice.
  - In `label.test.ts`: "labels technologies the scan added" (returns 1, and a registered one is not sent); "leaves a technology for next time when the reply skips it" (returns 1 of 2, and the other still has a null `description`); "asks nothing when all are labelled".
- verify:
  1. `cd backend && npx vitest run test/weekly.test.ts test/label.test.ts` → expect: exit 0, `11 passed`
  2. `cd backend && npm run typecheck && npm run lint` → expect: exit 0

### T10: Run the new scan
- depends_on: [T2, T9]
- executor: worker
- review: opus
- files: `backend/src/pipeline.ts`, `backend/src/cli.ts`, `backend/test/fake-world.ts` (new), `backend/test/fixtures/*.yaml` (new), `docs/emerging-tech-scan/assets/fake-world.ts`, `docs/emerging-tech-scan/assets/fixtures/*.yaml`, `backend/test/pipeline.test.ts`
- read_first: `docs/emerging-tech-scan/interfaces.md#run`, `docs/emerging-tech-scan/interfaces.md#collect-and-open-pages`, `docs/emerging-tech-scan/assets/fake-world.ts`
- context:
  - `fake-world.ts` and the YAML files are only moved.
  - Calls, in this order, all written by earlier tasks (import them):
    ```ts
    collect(db, fetcher, now): Promise<{ feeds_read; feeds_failed; new_publications; errors: string[] }> // collect.ts
    openPages(db, fetcher, limit, now): Promise<{ pages_opened; pages_failed }>                        // fetch/pages.ts
    sortPending(db, llm, concurrency): Promise<{ sorted; emerging; sort_failed }>                      // sort.ts
    makeWeeklyList(db, fetcher, llm, now, timezone): Promise<{ list_week: string; list_made: boolean; listed; checked; check_failed; check_errors }> // weekly.ts
    labelTechnologies(db, llm): Promise<number>                                                        // label.ts
    ```
    `ModelError` in `ask.ts`, and `loadRegister(db, paths?): { publishers, feeds, technologies, disabled }` in `seed/register.ts`.
  - Keep from `backend/src/pipeline.ts`: the running check (`:36-53`), the token totals (`:81-95`), the default fetcher and model (`:98-113`) and the saving of success and failure (`:152-168`).
  - `backend/test/fake-world.ts` is ready in the assets folder. `fakeWorld(base)` gives `{ fetch, llm, now }`: a made-up web and model with seven publishers. `WORLD_REGISTER` holds the paths of its register. Set `world.now` to run the scan on an earlier day.
- steps:
  1. `git mv` `fake-world.ts` to `backend/test/` and the two YAML files in `fixtures/` to `backend/test/fixtures/`, from `docs/emerging-tech-scan/assets/`.
  2. Rewrite the body of `runPipeline` in `backend/src/pipeline.ts` to call the five steps. `PipelineDeps` is `{ fetcher?, llm?, nowFn?, skipCollect? }`; with `skipCollect` the `collect` step is left out. `stats` starts with every key, in this order: `feeds_read`, `feeds_failed`, `new_publications`, `pages_opened`, `pages_failed`, `sorted`, `emerging`, `sort_failed` (all 0), `list_week` (null), `list_made` (false), `listed`, `checked`, `check_failed`, `check_errors`, `labelled`, `llm_input_tokens`, `llm_output_tokens` (all 0), `errors` ([]). Fill each in after its step. Pass `settings.maxFetchPerRun`, `settings.llmConcurrency` and `settings.timezone`. A `ModelError` from `labelTechnologies` adds `Labelling failed: <message>` to `errors` and does not fail the run. `errors` holds the errors of `collect`, then that of labelling; the first 50 are kept.
  3. In `backend/src/cli.ts`, rename the option `--skip-discover` of `run` to `--skip-collect`, described as `skip reading the sources`, and pass `skipCollect`. Change nothing else there.
  4. Replace the tests in `backend/test/pipeline.test.ts` with the ones below. The old ones test steps that no longer run.
- test_cases:
  - In `pipeline.test.ts`, with `BASE = new Date("2027-01-06T02:00:00Z")` and `loadRegister(db, WORLD_REGISTER)`:
    - "makes a list each week from a made-up web": a run with `world.now` at 2026-12-30T02:00:00Z has status `success`, `feeds_read` 6, `feeds_failed` 1, `new_publications` 2, `pages_opened` 1, `list_week` `2026-12-28` and `listed` 2, with the titles `Quantum link holds for 30 days across 40 km of city fibre` and `Battery-free ring reads heart rhythm in a six-week home trial`, in that order. A second run with `world.now` at BASE has `new_publications` 7, `sorted` 7, `emerging` 6, `list_week` `2027-01-04`, `listed` 5, `checked` 6, `check_failed` 1 and `labelled` 2. Its titles in order are `Robot arm learns to help people dress from ten demonstrations` (score 72), `National plan for moving to post-quantum encryption` (70), `Agent sandbox blocks tool misuse in company test` (57), `Tactile display lets blind readers feel moving graphics` (54, `read_from` `summary`) and `City opens robot guide service at metro stations` (53).
    - "records a failed source and goes on": `errors` is `["Closed Agency: HTTP 403 for https://closed.example/rss.xml"]`.
    - "succeeds when labelling fails": the model throws `LLMError` for prompts that start with `You describe`; the status is `success`, `errors` has an entry that starts with `Labelling failed:`, and the list is saved.
    - "records a failed run": a model that always throws `LLMError("boom")` gives status `failed`, an error with `Sorting failed: boom` (the message `sortPending` throws), and a finished row in `runs`.
    - "fails without an API key": as the present test of that name, without the dependencies that no longer exist.
    - "skips reading the sources when asked": no requests, status `success`.
    - "skips while another run is running": as the present test of a similar name.
- verify:
  1. `cd backend && npx vitest run test/pipeline.test.ts` → expect: exit 0, `7 passed`
  2. `cd backend && npm run typecheck && npm run lint && npm test` → expect: exit 0, no failed tests
- out_of_scope: `backend/src/config.ts`, `backend/src/scheduler.ts` and `backend/src/api/`; deleting the modules that no longer run.

### T11: Update the commands and add a demo database
- depends_on: [T10]
- executor: worker
- files: `backend/src/cli.ts`, `backend/src/config.ts`, `backend/test/demo-db.ts` (new), `backend/test/cli.test.ts`, `backend/test/config-db.test.ts`
- context:
  - From T2, `backend/src/seed/register.ts`: `loadRegister(db, paths?: { publishers?: string; technologies?: string }): { publishers; feeds; technologies; disabled }`, all numbers.
  - From T4, `backend/src/collect.ts`: `readFeed(fetcher: Fetcher, feed: Feed, now: Date): Promise<{ items: FeedItem[] } | null>`. The tables `publishers` and `feeds` are in `backend/src/db/schema.ts`.
  - From T10, `backend/src/pipeline.ts`: `runPipeline(db, settings, { fetcher?, llm?, nowFn?, skipCollect? }): Promise<{ run_id; status: "success" | "failed" | "skipped"; stats: Record<string, unknown>; error: string | null }>`; `stats` has `list_week` and `listed`. `backend/test/fake-world.ts`: `fakeWorld(base: Date)` gives `{ fetch, llm, now }`, a made-up web and model, and `WORLD_REGISTER` holds the paths of its register. Set `world.now` to run the scan on an earlier day.
  - `createUser(db, username, password, role)` is in `backend/src/auth.ts:40`.
- steps:
  1. In `backend/src/config.ts`, remove `openalexApiKey`, `embedModel`, `embedDtype`, `maxLlmDocsPerRun`, `maxItemsPerSource`, `queueSize` and `modelCacheDir`, with their comments. Change the default of `maxFetchPerRun` to 1000 and give it the comment `/** The most pages opened before sorting in one run; the first run needs about 950. */`.
  2. In `backend/src/cli.ts`, make `seed` call `loadRegister(db)` and print `Seeded 134 publishers, 182 feeds and 51 technologies, switched off 0` with the real numbers. Its description is `load the publishers and technologies, and switch off those no longer listed`.
  3. Make `sources-check` read every switched-on feed of every switched-on publisher with `readFeed`, by publisher name then feed id, and print `OK   <n> items  <publisher>  <url>` or `FAIL <message>  <publisher>  <url>`. `now` is `utcnow()`, and a null from `readFeed` counts as 0 items. Its description is `read every source once, without saving`.
  4. In `backend/src/cli.ts`, remove the `queue-rebuild` command and the imports it used.
  5. Write `backend/test/demo-db.ts`, run as `node test/demo-db.ts <folder>` in `backend`. It makes `<folder>/techscan.db` with `openDb` and `initDb`, closes it at the end, and fills it with `WORLD_REGISTER` and a reviewer `demo` with the password `demo-password`, then runs `runPipeline` twice with `world = fakeWorld(base)`, where `base` is the time the script started: first with `world.now` 7 days before `base`, then at `base`. Settings are `loadSettings({}, { dataDir: <folder>, deepseekApiKey: "demo" })`, the model is `world.llm`, and the `Fetcher` has `userAgent: "demo"`, `fetch: world.fetch` and a `sleep` that does not wait. `nowFn` is `() => world.now`. It prints `Demo database ready: <path>` and, for each run, `Week of <list_week>: <listed> publications`. Without a folder it prints `Usage: node test/demo-db.ts <folder>` to stderr and exits 1. When the file exists it prints `<path> already exists` to stderr and exits 1. If a run does not succeed it prints its error and exits 1.
  6. Update `backend/test/cli.test.ts` (the `Seeded` line; delete the queue test and the imports it used) and `backend/test/config-db.test.ts` (use `maxFetchPerRun`, default 1000, and `TECHSCAN_MAX_FETCH_PER_RUN` where it used `queueSize` and `TECHSCAN_QUEUE_SIZE`; delete the `embedDtype` line).
- test_cases:
  - In `cli.test.ts`: "sets up from the CLI" expects `Seeded 134 publishers, 182 feeds and 51 technologies, switched off 0`.
  - In `config-db.test.ts`: "uses the defaults" and "reads the environment" use `maxFetchPerRun`, as in step 6.
- verify:
  1. `cd backend && npx vitest run test/cli.test.ts test/config-db.test.ts` → expect: exit 0, `7 passed`
  2. `cd backend && d=$(mktemp -d) && node test/demo-db.ts "$d" && node test/demo-db.ts "$d"; echo "exit $?"` → expect: exit 0, `Demo database ready:`, a line ending `: 2 publications`, a line ending `: 5 publications`, then `already exists` and a last line that shows the second call returned 1
  3. `cd backend && npm run typecheck && npm run lint && npm test` → expect: exit 0, no failed tests
- gate:
  1. `cd backend && TECHSCAN_DATA_DIR=/tmp/techscan-live node src/cli.ts seed` → expect: exit 0, `Seeded 134 publishers, 182 feeds and 51 technologies, switched off 0`
  2. `cd backend && TECHSCAN_DATA_DIR=/tmp/techscan-live node src/cli.ts run` → expect: exit 0, `Run 1 success`, `feeds_failed` at most 12, `listed` between 6 and 10, `check_errors` at most 3
  3. `cd backend && node -e 'const D=require("better-sqlite3");const d=new D("/tmp/techscan-live/techscan.db",{readonly:true});for(const r of d.prepare("select l.position p,p.score s,p.title t,p.publisher_name n,p.country c,p.field f,p.stage g,t.name k,p.read_from r,p.whats_new w,p.application a,p.main_limit m,p.url u from list_entries l join publications p on p.id=l.publication_id join technologies t on t.id=p.technology_id order by l.position").all())console.log(`${r.p}. [${r.s}] ${r.t}\n   ${r.n} (${r.c}) | ${r.k} | ${r.f} | ${r.g} | read ${r.r}\n   ${r.w} / ${r.a} / ${r.m}\n   ${r.u}`)' | tee /tmp/techscan-live/list.txt` → expect: exit 0, one block for each listed publication
  4. Manual: open every address in `/tmp/techscan-live/list.txt`. Each opens and carries the listed title, or the entry was read from its summary. No technology appears twice and no field more than twice.
  5. Manual: compare with the trial list linked in `docs/emerging-tech-scan/proposal.md`. Every entry is about an emerging technology by the definition in that file, with no ordinary product, memory chip news or funding news. At least three of the US, Europe, China, Japan and South Korea appear. If not, stop and show the user the list. Do not tune prompts or weights to pass.
- out_of_scope: deleting the modules that no longer run.

### T12: Serve lists, technologies and sources
- depends_on: [T1]
- executor: worker
- spec: outcome
- files: `backend/src/api/scan-views.ts` (new), `backend/src/api/routes-scan.ts` (new), `backend/src/api/app.ts`, `backend/test/api-scan.test.ts` (new)
- read_first: `docs/emerging-tech-scan/interfaces.md#code-lists`, `docs/emerging-tech-scan/interfaces.md#tables`, `docs/emerging-tech-scan/interfaces.md#api`
- context:
  - Outcome: the five routes in `interfaces.md#api` answer with the types there. The types and the functions that build them are in `scan-views.ts`; `routes-scan.ts` exports `registerScanRoutes(app: FastifyInstance, ctx: AppContext): void`, and `app.ts` calls it after `registerReviewRoutes` at line 34.
  - Copy the style of `backend/src/api/routes-read.ts:254-260`: `currentUser(ctx, req)` first, and `HttpError(404, ...)`. `iso()` is in `backend/src/api/schemas.ts:174-176`. T1 provides the tables and code lists.
  - `week` in the query is optional. When given it must match `^\d{4}-\d{2}-\d{2}$`; otherwise use `parseOr422` (`backend/src/api/deps.ts:33-41`) to answer 422. A list of several `week` values is also 422.
  - Entries are in order of `position`. `title_english` is null when it has the same `textKey` as the title. `via` comes from the publication in `via_id`.
  - `is_new` is true for a technology with origin `scan` whose `first_seen_at` is less than 30 days before `ctx.nowFn()`.
  - `notes`, in this order, verbatim: for company research `Company announcement`; for state media `State media. Performance claims need a second source`; when `read_from` is `summary`, `Only the abstract or summary could be read`.
  - `last_scan` is the newest row in `runs` by id, with 0 for a number missing from `stats`; null when there is none.
  - A technology's publications are those with its `technology_id`, status `sorted`, and `check_passed` null or true. `publications` counts them, and `latest_at` is their newest `published_at`. `items` holds at most the 100 newest, by `published_at` and then id, highest first. `checked` is `check_passed === true`. `summary` is `whats_new`, else `finding`, else `""`. Count them with one grouped query, not one query for each technology.
  - A switched-off technology answers 404.
  - A source's `status`, from its switched-on feeds: `failed` when any has a `last_error`; else `not_read` when none has a `last_polled_at`; else `quiet` when the newest of `last_new_at`, or `created_at` where that is null, is more than 60 days before now; else `working`. `errors` lists each `last_error`. `last_read_at` and `last_new_at` are the newest of its feeds. `type` is the name from `PUBLISHER_TYPES`. A publisher without a switched-on feed is left out. In every view, `publisher_type`, `field`, `stage` and `msf_link` are names, such as `"Possible"`, never codes.
- steps:
  1. Write `backend/src/api/scan-views.ts`.
  2. Write `backend/src/api/routes-scan.ts`, and register it in `backend/src/api/app.ts`.
  3. Write `backend/test/api-scan.test.ts`. Sign in as `backend/test/api-read.test.ts` does, and insert rows directly.
- test_cases:
  - "needs a signed-in user": 401 on `/api/list`, `/api/technologies`, `/api/technologies/1` and `/api/sources`.
  - "returns an empty list before the first scan": `{ week_start: null, weeks: [], entries: [], last_scan: null }`.
  - "returns the latest list and any earlier one": two weeks; `weeks` is newest first; an unknown week is 404 `No list for that week`; `?week=abc` is 422.
  - "shows names, notes and the story an entry came through": one full `ListEntryView` compared with `toEqual`.
  - "counts a technology's publications without those that failed a check".
  - "returns one technology with its publications": `listed_week` is set for the listed one and null for the other. An unknown id, `abc` and a switched-off one are 404 `Technology not found`.
  - "reports failed, quiet, unread and working sources": in that order, with the error text, and without a switched-off source.
- verify:
  1. `cd backend && npx vitest run test/api-scan.test.ts` → expect: exit 0, `7 passed`
  2. `cd backend && npm run typecheck && npm run lint && npx vitest run test/api-auth.test.ts` → expect: exit 0, no failed tests

### T13: Build the weekly list page
- depends_on: []
- executor: worker
- spec: outcome
- files: `frontend/src/api/types.ts`, `frontend/src/api/client.ts`, `frontend/src/pages/WeeklyListPage.tsx` (new), `frontend/src/pages/WeeklyListPage.css` (new), `frontend/src/test/scan-fixtures.ts` (new), `frontend/src/test/weekly-list.test.tsx` (new)
- read_first: `docs/emerging-tech-scan/interfaces.md#api`
- context:
  - Outcome: `WeeklyListPage`, a default export, shows one weekly list in full. It has no route yet; the tests render it directly.
  - Copy the types in `interfaces.md#api` into `frontend/src/api/types.ts`. Add to `api` in `frontend/src/api/client.ts`: `weeklyList(week: string | null): Promise<WeeklyList>` (`/list`, with `?week=` when given), `technologies(): Promise<{ technologies: TechnologyRow[] }>`, `technology(id: number): Promise<TechnologyDetail>` and `sources(): Promise<{ sources: SourceView[] }>`.
  - Reuse `PageHeader` from `frontend/src/components/ui.tsx:33-54`, `countryName`, `formatDate`, `LoadingState` and `ErrorState` from `frontend/src/components/common.tsx`, and the classes `ts-card`, `ts-chip`, `ts-field`, `ts-select`, `ts-muted` and `ts-section` from `frontend/src/styles.css`. Copy the structure of `frontend/src/pages/OverviewPage.tsx:58-105`. Colours and gaps come from the `--sgds-` variables used in `frontend/src/styles.css`.
  - The week is the `week` search parameter. Query key `["list", week]`.
  - Header: title `Weekly list`. Subtitle `Week of 4 Jan 2027 · 5 publications` (`1 publication` for one), or none when `week_start` is null. With more than one week, a select labelled `Week` in the actions, newest first, with options like `4 Jan 2027`; choosing one sets the `week` parameter. Without the parameter it shows `week_start`.
  - Under the header, from `last_scan`: `No scans yet`, or `Scan running since 6 Jan 2027`, or `Last scan 6 Jan 2027 · 6 feeds read, 1 failed · 7 new publications`. When `feeds_failed` is above 0, the words `1 failed` link to `/sources`; when it is 0, `, 0 failed` is left out. For status `failed`, an `SgdsAlert` with `The last scan failed. Check the server log.`
  - No entries: `No list yet. The first scan makes one.`
  - Entries: an ordered list in which each entry is an `<article>` with class `ts-card`:
    - the position, and the title as an `<h2>` with a link to `url` (`target="_blank" rel="noreferrer"`);
    - `In English: <title_english>` when given;
    - one line: publisher, type, country and date, joined by ` · `. The date is `3 Jan 2027`, or `found 3 Jan 2027` for `date_kind` `found`. A country or date of null is left out;
    - `Found through <publisher>`, with the outlet linked to `via.url`, when `via` is given;
    - the technology, linked to `/technologies/<id>`, then chips for `New` (when `is_new`), the stage and the field;
    - a description list with `What is new`, `Application` and `Main limit`; a term without a value is left out;
    - `Score 72 of 100 · Advance 4 · Movement 3 · Reach 3`;
    - `Link to MSF: Direct`, or `Link to MSF: Not labelled yet` when null;
    - each note.
  - Under the list: `Advance, movement and reach are scored from 0 to 5. The link to MSF does not affect the order.`
  - It reads well at 375 px: nothing scrolls sideways and long titles wrap.
  - `scan-fixtures.ts` exports `listEntry(o?: Partial<ListEntryView>): ListEntryView`, `weeklyList(o?: Partial<WeeklyList>): WeeklyList`, `technologyRow(o?: Partial<TechnologyRow>): TechnologyRow`, `technologyDetail(o?: Partial<TechnologyDetail>): TechnologyDetail` and `source(o?: Partial<SourceView>): SourceView`, each with full default values.
- steps:
  1. Add the types and client functions.
  2. Write `frontend/src/test/scan-fixtures.ts`.
  3. Write the page, its CSS (classes starting `weekly-`) and its tests.
- test_cases:
  - "shows each publication with its source, technology and claims": every line above for one entry.
  - "leaves out what the publication does not say": no application, limit, country, English title or story.
  - "marks a new technology, a found date and notes".
  - "opens an earlier week": choosing it requests `/api/list?week=2026-12-28` and shows that list.
  - "reports the last scan and links to failed sources".
  - "says when there is no list yet" and "shows an error from the server".
- verify:
  1. `cd frontend && npx vitest run src/test/weekly-list.test.tsx` → expect: exit 0, `7 passed`
  2. `cd frontend && npm run typecheck && npm run lint && npm run build` → expect: exit 0
- out_of_scope: `App.tsx`, `AppShell.tsx` and the pages of the product scan.

### T14: Build the technology and source pages
- depends_on: [T13]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/TechnologiesPage.tsx` (new), `frontend/src/pages/TechnologyPage.tsx` (new), `frontend/src/pages/SourcesPage.tsx` (new), `frontend/src/pages/scan-pages.css` (new), `frontend/src/test/scan-pages.test.tsx` (new)
- read_first: `docs/emerging-tech-scan/interfaces.md#api`
- context:
  - Outcome: three pages, each a default export, without routes yet; the tests render them directly.
  - T13 provides `api.technologies()`, `api.technology(id)` and `api.sources()` in `frontend/src/api/client.ts`, the types in `frontend/src/api/types.ts`, and `technologyRow`, `technologyDetail` and `source` in `frontend/src/test/scan-fixtures.ts`. Import them.
  - Reuse `PageHeader` (`frontend/src/components/ui.tsx:33-54`, its `before` slot holds the way back), `countryName`, `formatDate`, `LoadingState` and `ErrorState` from `frontend/src/components/common.tsx`, and the classes `ts-table`, `ts-chip`, `ts-card`, `ts-field`, `ts-select` and `ts-muted`. Wide tables sit in a wrapper with `overflow-x: auto`, as `frontend/src/pages/OverviewPage.tsx:18-56`.
  - `TechnologiesPage`: title `Technologies`, subtitle `51 followed`. A select labelled `Field`, with `All fields` and each field present, in alphabetical order. Its name is kept in the search parameter `field`. A table with the columns `Technology`, `Field`, `Stage`, `Link to MSF`, `Publications` and `Latest`. The name links to `/technologies/<id>`, with a `New` chip when `is_new`. A missing MSF link shows `Not labelled yet`; no date shows `—`. Order: latest publication first, then those without one by name. Query key `["technologies"]`.
  - `TechnologyPage`: reads `:id` from the route, query key `["technology", id]`. Above the title, a link `All technologies` to `/technologies`. The title is the name and the subtitle the description, or `Not described yet`. One line: `Field: Quantum · Stage: Prototype · Link to MSF: Possible` (`Not labelled yet` when null). A heading `Publications (3)`, then each item in a card: the title linked to `url` (new tab), `In English: ...` when given, `publisher · country · date` without the parts that are null, the summary, `Score 72 of 100`, and either `On the list of 4 Jan 2027`, linked to `/?week=2027-01-04`, or, when `checked` is false, `Not checked against its page`. A checked item that was never listed shows neither. No items: `No publications yet.` With more publications than items: `Showing the latest 100.`
  - `SourcesPage`: title `Sources`, subtitle `134 sources · 5 failed · 3 quiet`, leaving out a part that is 0. A table with the columns `Source`, `Type`, `Country`, `Status`, `Last new item` and `Note`, in the order the server gives. A missing date or note shows `—`. The name links to `homepage` (new tab). Status reads `Failed`, `Quiet`, `Not read yet` or `Working`; a failed source shows each of its errors under the status. Under the table: `Failed: could not be read in the last scan. Quiet: nothing new for 60 days.` Query key `["sources"]`.
- steps:
  1. Write the three pages and `scan-pages.css` (classes starting `scan-`).
  2. Write `frontend/src/test/scan-pages.test.tsx`.
- test_cases:
  - "lists technologies with the latest first", "filters technologies by field", "shows a technology with its publications", "says which publications were not checked", "shows the server's message for an unknown technology" (404 `Technology not found`), "lists sources and why one failed", "counts only what there is to count" (no failed or quiet source gives `2 sources`).
- verify:
  1. `cd frontend && npx vitest run src/test/scan-pages.test.tsx` → expect: exit 0, `7 passed`
  2. `cd frontend && npm run typecheck && npm run lint && npm run build` → expect: exit 0
- out_of_scope: `App.tsx`, `AppShell.tsx` and the pages of the product scan.

### T15: Switch the dashboard to the new pages
- depends_on: [T14]
- executor: worker
- files: `frontend/src/App.tsx`, `frontend/src/components/AppShell.tsx`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/test/shell.test.tsx`, `frontend/src/pages/InitiativePage.*`, `frontend/src/pages/LibraryPage.*`, `frontend/src/pages/OverviewPage.*`, `frontend/src/pages/ReviewPage.*`, `frontend/src/pages/review/*`, `frontend/src/test/initiative.test.tsx`, `frontend/src/test/library.test.tsx`, `frontend/src/test/overview.test.tsx`, `frontend/src/test/review.test.tsx`
- context:
  - T13 and T14 provide the default exports `WeeklyListPage`, `TechnologiesPage`, `TechnologyPage` and `SourcesPage` in `frontend/src/pages/`, and `weeklyList(o?)`, `technologyRow(o?)`, `technologyDetail(o?)` and `source(o?)`, which make API answers, in `frontend/src/test/scan-fixtures.ts`.
  - Routes are in `frontend/src/App.tsx:16-36`, the navigation in `frontend/src/components/AppShell.tsx:9-52`.
  - Deleting the four old pages, `pages/review/` and their four test files is part of this task, and not a loosening of tests.
- steps:
  1. In `App.tsx`, replace the four old routes: `/` shows `WeeklyListPage`, `/technologies` `TechnologiesPage`, `/technologies/:id` `TechnologyPage`, `/sources` `SourcesPage`.
  2. In `AppShell.tsx`, remove the queue query and `api`. Both navigations have `Weekly list` (`/`), `Technologies` (`/technologies`, active on every path that starts with it) and `Sources` (`/sources`). Keep the user menu, the skip link, and the markup of both navigations.
  3. In `LoginPage.tsx`, the line under the title reads `Weekly scan of emerging technologies`.
  4. `git rm` the four old pages with their CSS, `frontend/src/pages/review/` and the four old test files.
  5. Update `shell.test.tsx` as below. Keep its other tests, with `/technologies` in place of `/library`, the new API routes mocked, and a wait for the link `Sources` where they waited for `Review (3)`.
- test_cases:
  - "shows navigation and the user": two links each named `Weekly list`, `Technologies` and `Sources`; no link named `Review`, `Library` or `Overview`.
  - "bottom navigation marks the current page": on `/technologies/3`, `Technologies` has `aria-current="page"` and `Weekly list` has not.
  - "signs in and returns to the requested page": `/login?next=%2Ftechnologies` leads to the heading `Technologies`.
  - "opens each page at its address": `/`, `/technologies`, `/technologies/3` and `/sources` show the headings `Weekly list`, `Technologies`, the technology's name and `Sources`. An old address, `/library`, leads to `Weekly list`.
- verify:
  1. `cd frontend && npx vitest run src/test/shell.test.tsx` → expect: exit 0, `8 passed`
  2. `cd frontend && npm run typecheck && npm run lint && npm test && npm run build` → expect: exit 0, no failed tests
- out_of_scope: unused code in `api/`, `components/`, `styles.css` and `test/utils.tsx`.

### T16: Remove unused dashboard components
- depends_on: [T15]
- executor: worker
- files: `frontend/src/components/common.tsx`, `frontend/src/components/ui.tsx`, `frontend/src/styles.css`, `frontend/src/test/ui.test.tsx`, `frontend/src/test/shell.test.tsx`
- context:
  - The dashboard has the pages `LoginPage`, `WeeklyListPage`, `TechnologiesPage`, `TechnologyPage` and `SourcesPage`. Components and styles that only served the product scan go. Deleting tests of deleted code is part of this task. Almost every change is a deletion.
- steps:
  1. In `components/common.tsx`, keep `countryName`, `formatDate`, `LoadingState` and `ErrorState`, and delete the rest with the imports it used.
  2. In `components/ui.tsx`, keep `ButtonVariant`, `buttonClass`, `ButtonProps`, `Button` and `PageHeader`, and delete the rest with the imports it used.
  3. In `styles.css`, delete the rules for `ts-` classes that no `.tsx` file under `frontend/src` uses. Check each with `grep -rn --include=*.tsx`. `ts-btn--primary`, `ts-btn--outline` and `ts-btn--ghost` are built by `buttonClass`, so they stay. Expect at least `ts-kpi*`, `ts-idea*`, `ts-score*`, `ts-kbd` and `ts-textarea` to go.
  4. In `test/ui.test.tsx`, keep the tests of `Button`, `buttonClass`, `PageHeader` and `LoadingState`, and delete the rest. In the `PageHeader` test, the sample text `All initiatives` becomes `All technologies`. In `test/shell.test.tsx`, delete the `formatPercent` line and import.
- test_cases: none: only unused code is removed; the tests kept must still pass.
- verify:
  1. `cd frontend && npx vitest run src/test/ui.test.tsx src/test/shell.test.tsx` → expect: exit 0, `12 passed`
  2. `cd frontend && npm run typecheck && npm run lint && npm test && npm run build` → expect: exit 0, no failed tests
  3. `cd frontend && ! grep -rnE "ScoreBar|KpiCard|LabelBadge|RiskBadge|AnswerBadge|UseIdea|useMeta|formatPercent|ts-kpi|ts-idea|ts-score|ts-kbd" src` → expect: exit 0, no output
- out_of_scope: changing how any page looks; `api/`, `auth.tsx` and `test/utils.tsx`.

### T17: Remove unused dashboard API code
- depends_on: [T16]
- executor: worker
- files: `frontend/src/api/client.ts`, `frontend/src/api/types.ts`, `frontend/src/auth.tsx`, `frontend/src/test/utils.tsx`, `frontend/src/test/client.test.tsx`
- context:
  - The backend answers only `/api/auth/*`, `/api/list`, `/api/technologies`, `/api/technologies/:id` and `/api/sources`. Client code for other addresses goes. Almost every change is a deletion.
  - `api.weeklyList(week: string | null)` and `api.technology(id: number)` are in `frontend/src/api/client.ts`.
- steps:
  1. In `api/types.ts`, keep `Me` and the types for the weekly list, technologies and sources. Delete the rest: `CodeLabel`, `Meta`, `Scores`, and every type about initiatives, evidence, labels, the overview and the queue.
  2. In `api/client.ts`, delete `LibraryParams`, `queryString`, `meta`, `overview`, `initiatives`, `initiative`, `queue`, `label` and `undoLabel`, with their types.
  3. In `auth.tsx`, delete `isReviewer`.
  4. In `test/utils.tsx`, delete the code lists, `meta`, `technology`, `summary`, `detail` and `queue`. `fixtures` keeps `me` and `viewer`.
  5. In `test/client.test.tsx`, rewrite the two tests that used deleted functions, as below.
- test_cases:
  - "asks for one week or the latest", in place of "builds query strings without empty params": `api.weeklyList("2026-12-28")` requests `/api/list?week=2026-12-28`, and `api.weeklyList(null)` requests `/api/list`.
  - "throws ApiError with the detail": `api.technology(99)` answered with 404 `Technology not found` rejects with an `ApiError` with that status and message.
- verify:
  1. `cd frontend && npx vitest run src/test/client.test.tsx` → expect: exit 0, `5 passed`
  2. `cd frontend && npm run typecheck && npm run lint && npm test && npm run build` → expect: exit 0, no failed tests
  3. `cd frontend && ! grep -rniE "initiative|shortlist|tech_area|readiness|isReviewer|reason_code" src` → expect: exit 0, no output

### T18: Remove the product scan's code
- depends_on: [T11, T12]
- executor: worker
- review: opus
- files: `backend/src/embed.ts`, `backend/src/resolve.ts`, `backend/src/score.ts`, `backend/src/prompts.ts`, `backend/src/queue.ts`, `backend/src/discover/feeds.ts`, `backend/src/discover/search.ts`, `backend/src/extract/*`, `backend/src/fetch/documents.ts`, `backend/src/fetch/text.ts`, `backend/src/seed/loader.ts`, `backend/src/seed/sources.yaml`, `backend/src/seed/queries.yaml`, `backend/src/seed/known_tools.yaml`, `backend/src/prompts/*_v2.md`, `backend/src/api/*.ts`, `backend/src/config.ts`, `backend/src/taxonomy.ts`, `backend/package.json`, `backend/package-lock.json`, `backend/test/*.test.ts`
- context:
  - The scan runs through `collect.ts`, `fetch/pages.ts`, `sort.ts`, `select.ts`, `check.ts`, `original.ts`, `weekly.ts` and `label.ts`. The modules below no longer run. Deleting them and their tests is the task, and not a loosening of tests.
  - The tables stay in `backend/src/db/schema.ts` for now, and so do `backend/test/models.test.ts` and `backend/test/migrations.test.ts`.
- steps:
  1. `git rm` these files in `backend/src`: `embed.ts`, `resolve.ts`, `score.ts`, `prompts.ts`, `queue.ts`, `discover/feeds.ts`, `discover/search.ts`, all of `extract/`, `fetch/documents.ts`, `seed/loader.ts`, `seed/sources.yaml`, `seed/queries.yaml`, `seed/known_tools.yaml`, `prompts/assess_v2.md`, `prompts/extract_v2.md`, `prompts/merge_v2.md`, `api/routes-read.ts` and `api/routes-review.ts`.
  2. `git rm` their tests in `backend/test`: `api-read`, `api-review`, `discover-feeds`, `embed`, `extract-rules`, `extractor`, `fetch-documents`, `queue`, `resolve`, `schemas`, `score`, `search`, `seed` and `technology`, each `.test.ts`.
  3. In `backend/test/foundation.test.ts`, add the tests below, so that what was covered by the deleted `queue`, `extract-rules` and `schemas` tests, and is still used, stays covered.
  4. In `backend/src/api/app.ts`, remove `registerReadRoutes` and `registerReviewRoutes`. In `api/schemas.ts`, keep only `LoginRequestSchema`, `Me` and `iso`. In `api/deps.ts`, delete `requireReviewer`, and in `backend/test/api-auth.test.ts` its test, "requires a reviewer".
  5. In `backend/src/fetch/text.ts`, delete `contentHash`, and its test in `backend/test/fetch-text.test.ts`. In `backend/src/config.ts`, delete `snapshotDir`, and its two lines in `backend/test/config-db.test.ts`.
  6. In `backend/src/taxonomy.ts`, keep `ROLES`, `Role`, `codes`, `codeNamed`, `FIELDS`, `STAGES`, `MSF_LINKS`, `PUBLISHER_TYPES`, `Field` and `Stage`. Delete the rest. In `backend/test/models.test.ts`, change "lists codes in order" to check that `codes(STAGES)` is `["lab", "prototype", "trial", "early_use", "standard"]`, in place of its present assertions, and fix the import.
  7. Run `npm uninstall @huggingface/transformers` in `backend`. In `backend/package.json`, the description is `Weekly scan of emerging technologies`.
- test_cases:
  - In `foundation.test.ts`:
    - "starts the week on Monday in Singapore": `weekStartFor(new Date("2026-12-20T17:00:00Z"), "Asia/Singapore")` is `"2026-12-21"`, for `15:00:00Z` it is `"2026-12-14"`, and `weekStartUtc("2026-12-21", "Asia/Singapore")` is 2026-12-20T16:00:00Z.
    - "finds quotes despite small differences": with `quoteFound` from `backend/src/quotes.ts`, a quote with curly quotation marks, one with extra spaces, and a 12-word quote with one letter changed are found; an unrelated sentence and a quote under 4 characters are not.
    - "formats times without milliseconds": `iso(new Date(Date.UTC(2026, 11, 21, 3, 0, 0, 123)))` is `"2026-12-21T03:00:00Z"`, and `iso(null)` is null.
- verify:
  1. `cd backend && npm run typecheck && npm run lint && npm test` → expect: exit 0, no failed tests
  2. `cd backend && ! grep -rnE "huggingface|openalex|embedder|PROBLEMS|TECH_AREAS|READINESS|buildQueue|requireReviewer|snapshotDir|contentHash" src test package.json` → expect: exit 0, no output
  3. `cd backend && d=$(mktemp -d) && node test/demo-db.ts "$d"` → expect: exit 0, a line ending `: 5 publications`
- out_of_scope: `backend/src/db/`.

### T19: Delete the product scan's tables
- depends_on: [T18]
- executor: worker
- review: opus
- files: `backend/src/db/schema.ts`, `backend/src/db/migrations/0004_remove_product_scan.sql` (new), `backend/src/db/migrations/meta/0004_snapshot.json` (new), `backend/src/db/migrations/meta/_journal.json`, `docs/emerging-tech-scan/assets/0004_remove_product_scan.sql`, `docs/emerging-tech-scan/assets/migrations.test.ts`, `backend/test/migrations.test.ts`, `backend/test/models.test.ts`, `docs/design.md`, `docs/emerging-tech-scan/assets/design.md`, `deploy/techscan.example.env`, `deploy/deploy.sh`
- context:
  - The SQL that drizzle-kit writes fails on a database with data. It drops `documents` while other tables still point at it, and its `PRAGMA foreign_keys=OFF` has no effect inside the migration's transaction. `docs/emerging-tech-scan/assets/0004_remove_product_scan.sql` has the right order and also clears `runs`. It was tried on a database with data.
  - Clearing `runs` makes the scheduler start the first scan one minute after the server starts (`backend/src/scheduler.ts:7-10` and the delay at `:39`).
  - `docs/emerging-tech-scan/assets/migrations.test.ts` replaces the present test, which fills tables that no longer exist.
- steps:
  1. In `backend/src/db/schema.ts`, delete the tables `sources`, `queries`, `documents`, `initiatives`, `extractions`, `initiativeEvents`, `labels` and `queueItems`, their row types and `NewInitiative`, `CheckItem`, the helper `list`, and the imports no longer used. In `llmCalls`, delete `document_id` and `initiative_id`, and make the comment on `purpose` `// sort | check | original | label`.
  2. Run `npx drizzle-kit generate --name remove_product_scan` in `backend`. It asks nothing. Then replace the SQL file it wrote with the one in the assets folder: `git mv -f docs/emerging-tech-scan/assets/0004_remove_product_scan.sql backend/src/db/migrations/0004_remove_product_scan.sql`. Keep the snapshot and the journal entry it wrote.
  3. `git mv -f docs/emerging-tech-scan/assets/migrations.test.ts backend/test/migrations.test.ts`.
  4. In `backend/test/models.test.ts`, keep "is safe to migrate twice" and "lists codes in order", make the table list of "creates every table" `feeds`, `list_entries`, `llm_calls`, `publications`, `publishers`, `runs`, `sessions`, `technologies`, `users`, and delete the tests of deleted tables and the imports no longer used.
  5. `git mv -f docs/emerging-tech-scan/assets/design.md docs/design.md`. It is written for the finished scan and replaces the present file.
  6. In `deploy/techscan.example.env`, delete the two OpenAlex lines, and replace the `TECHSCAN_QUEUE_SIZE` example with `# TECHSCAN_MAX_FETCH_PER_RUN=1000`. In `deploy/deploy.sh`, change only the comment above the seed step, to `# Create or migrate the tables, load the publishers and technologies, and switch off those no longer listed.`
- test_cases:
  - "removes the product scan and keeps users, sessions, model calls and the new scan": in the moved file.
  - "creates every table": the nine names.
- verify:
  1. `cd backend && npx vitest run test/migrations.test.ts test/models.test.ts` → expect: exit 0, `4 passed`
  2. `cd backend && npx drizzle-kit generate` → expect: exit 0, `No schema changes, nothing to migrate`
  3. `cd backend && ! grep -n "foreign_keys" src/db/migrations/0004_remove_product_scan.sql` → expect: exit 0, no output
  4. `cd backend && npm run typecheck && npm run lint && npm test` → expect: exit 0, no failed tests
  5. `bash -n deploy/deploy.sh && ! grep -rniE "openalex|queue_size|initiative|shortlist" docs/design.md deploy backend/src --include=*.md --include=*.env --include=*.sh --include=*.ts` → expect: exit 0, no output
- out_of_scope: migrations 0000 to 0003, and any other line of `deploy/deploy.sh`.

## End-to-end verification

Run in the integration worktree on `feature/emerging-tech-scan` once every task is merged. Every check must pass and every journey be proven before the feature is reported done.

Branch-wide checks, besides Install, Build, Typecheck, Lint and the whole suite from Shared context, which always run:
1. `ls docs/emerging-tech-scan/assets 2>/dev/null | wc -l` → expect: `0`, every prepared file has been moved into place
2. `grep -rlE "MSF|[Mm]inistry" backend/src/prompts` → expect: `backend/src/prompts/label_v1.md` only

User journeys:

### J1: Read this week's list
- proves: the weekly list of checked publications, each linked to its technology, with the MSF label last
- start: `d=$(mktemp -d); (cd frontend && npm ci && npm run build); cd backend && npm ci && node test/demo-db.ts "$d" && TECHSCAN_DATA_DIR="$d" node src/cli.ts serve --no-scheduler --port 8791`, leave it running, open <http://127.0.0.1:8791/> and sign in as `demo` with the password `demo-password`
- do: read the list; follow the link on "Found through"; choose the earlier week in the `Week` select; go back to the newest; make the window 375 px wide
- see: the heading `Weekly list` and `5 publications`. In order: `Robot arm learns to help people dress from ten demonstrations` (Score 72 of 100, Northfield University, United Kingdom), `National plan for moving to post-quantum encryption` (70, Cyber Agency, `Found through Harbour Times`), `Agent sandbox blocks tool misuse in company test` (57, `Company announcement`), `Tactile display lets blind readers feel moving graphics` (54, Science robotics, Japan, `Only the abstract or summary could be read`), `City opens robot guide service at metro stations` (53, `State media. Performance claims need a second source`, a `New` technology). `Quantum memory stores light for one hour` is not there, because its quotes are not on its page. The status line says `6 feeds read, 1 failed`. The earlier week shows 2 publications, `Quantum link holds for 30 days across 40 km of city fibre` first. The made-up links lead to `.example` addresses that do not open; only the address counts. At 375 px nothing scrolls sideways, and the navigation is at the bottom
- evidence: screenshots of both weeks, and one at 375 px

### J2: Look up a technology and the state of the sources
- proves: a page for each technology with its publications, and failed sources on the dashboard
- start: as J1, signed in
- do: open `Technologies`; choose `Robotics` in `Field`; open `Robot guides for blind travellers`; follow `On the list of`; open `Sources`
- see: `8 followed`; with `Robotics`, 2: `Assistive robots` and `Robot guides for blind travellers` with a `New` chip. The technology page says `Field: Robotics · Stage: Early use · Link to MSF: Direct` and `Publications (1)`, and its link opens the newest list. `Sources` says `7 sources · 1 failed`; the first row is `Closed Agency`, `Failed`, with `HTTP 403 for https://closed.example/rss.xml`. There is no Review page, and `/review` leads to the weekly list
- evidence: screenshots of the three pages

## After merge

1. Show the user the first real list, `/tmp/techscan-live/list.txt` from T11's gate, and wait until they accept it.
2. Push `main` to `origin`, then deploy from sovrin with `deploy/deploy.sh`. It backs up the database on as1, then deletes the product scan's entries, labels and lists for good; the old data stays only in that backup, which is removed after ten more deployments. Check: the command ends with `deployed <commit>; tech-scan.service is up`, and the dashboard shows the sign-in page with `Weekly scan of emerging technologies`.
3. The first scan starts one minute later and takes an hour or more. Check: the weekly list shows `Last scan` with today's date, and `Sources` shows about 5 failed.
4. Optional, and only with the user's separate approval, because these are not in the database backups: delete `~/apps/techscan-data/snapshots` and `~/apps/techscan-data/models` on as1. Nothing reads them any more.

## Execution notes

- T11's gate reads about 180 live feeds and 950 pages, so it takes an hour or more and about 2 million DeepSeek tokens (under US$2). Run its second command in the background. It needs `DEEPSEEK_API_KEY` in the environment; never print it. Keep `/tmp/techscan-live`, because the user looks at that list after the merge.
- T11's gate is the only step that uses the live network. Run it once. If it is interrupted, its row in `runs` stays `running` and blocks a new run for 6 hours. Set that row's `status` to `failed` in `/tmp/techscan-live/techscan.db`, then run the same command again. What was saved stays, feeds read in the last 20 hours are not read again, and the run number is higher.
- T15 to T19 delete files and tests on purpose. Compare each deletion with the task's list.
