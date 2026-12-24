# Scanner MVP design

The product design is [../design.md](../design.md). This file is the technical design of the first version:
phases 0 and 1 of its roadmap, with review labels stored.

## Components

```mermaid
flowchart LR
    subgraph backend [backend: Python package techscan]
        SEED[seed/loader] --> DB[(SQLite file)]
        DF[discover/feeds] --> DB
        DQ[discover/search<br/>GDELT · OpenAlex] --> DB
        FP[fetch/documents<br/>Fetcher + text] --> DB
        EX[extract/extractor<br/>prescreen · DeepSeek · quote check] --> DB
        RS[resolve<br/>embeddings · DeepSeek merge] --> DB
        SC[score<br/>DeepSeek assess · rules] --> DB
        QU[queue] --> DB
        PL[pipeline.run_pipeline] --> DF & DQ & FP & EX & RS & SC & QU
        SCH[scheduler thread] --> PL
        API[FastAPI /api] --> DB
    end
    CLI[techscan CLI] --> PL & SEED & API
    UI[React + SGDS dashboard<br/>frontend/dist] -->|fetch /api, cookie| API
    API -->|serves| UI
```

One process (`techscan serve`) runs the API, serves the built dashboard and runs the scheduler thread.
`techscan run` runs the pipeline once from the shell.

## Where state lives

- `~/.local/share/techscan/` (`TECHSCAN_DATA_DIR`): `techscan.db` (SQLite, WAL mode), `snapshots/` (raw HTML
  and PDF as fetched, named by SHA-256 of the bytes), `models/` (embedding model cache).
- `DEEPSEEK_API_KEY` comes from the environment or `.env` in the working directory. Nothing else is secret.
- No state in the browser beyond the session cookie.

## Pipeline run

`run_pipeline` runs these stages in order. Each stage commits its own work, so a crash loses at most the item
in progress and the next run carries on.

| # | Stage | Reads | Writes |
|---|---|---|---|
| 1 | `discover_feeds` | enabled RSS sources not polled in the last 20 h | new `Document`s (`status="new"`), source `etag`, `last_modified`, `last_polled_at` |
| 2 | `discover_queries` | enabled queries not run in the last 20 h | new `Document`s; OpenAlex hits carry their abstract as `text` |
| 3 | `fetch_pending` | `Document.status == "new"`, up to `max_fetch_per_run` | snapshot file, `text`, `content_hash`; status `fetched`, `failed`, `blocked_robots` or `duplicate` |
| 4 | `extract_pending` | `status == "fetched"`, up to `max_llm_docs_per_run` | status `rejected` (prescreen), `extracted`, `not_initiative` or `extract_failed`; `Extraction` rows; `LlmCall` rows |
| 5 | `resolve_pending` | `Extraction.initiative_id is None` | new or updated `Initiative`, `InitiativeEvent`s, `Extraction.initiative_id` |
| 6 | `score_initiatives` | `Initiative.needs_scoring` | scores, reasons, checklist, risk, priority, suggested label |
| 7 | `build_queue` | this week's queue | `QueueItem`s, only if the week has none yet |

Only one run at a time: `run_pipeline` returns status `skipped` when a `Run` row with status `running` started
less than 6 hours ago. A run older than that is treated as crashed and ignored.

Document status flow:

```mermaid
stateDiagram-v2
    [*] --> new
    new --> fetched
    new --> failed
    new --> blocked_robots
    new --> duplicate: same content_hash as an earlier document
    fetched --> rejected: prescreen
    fetched --> extracted: ≥1 initiative kept
    fetched --> not_initiative: no initiative, or all dropped by quote check
    fetched --> extract_failed: invalid JSON twice, or LLM error
```

## Fetching

- One `httpx.Client` with `User-Agent: TechScan/0.1 (personal research crawler)`, redirects followed, 30 s
  timeout. Pages over 15 MB are refused.
- `robots.txt` is read once per host per `Fetcher`; a missing or unreadable `robots.txt` allows everything.
  Search APIs (GDELT, OpenAlex) are called with `check_robots=False`.
- At most one request per host every 2 s; GDELT every 6 s (its limit is one per 5 s).
- Feeds use `If-None-Match` / `If-Modified-Since`; a 304 costs nothing.
- Each article URL is fetched once. `content_hash` (SHA-256 of whitespace-normalised text) marks reposts of
  the same text as `duplicate`, so they are never sent to the LLM twice.
- HTML goes through trafilatura (main text, title, date); PDFs through pypdf. Pages that need JavaScript are
  out of scope for this version.

## Extraction

- Prescreen (no LLM): drop unsupported languages (supported: en, zh, ja, ko), text shorter than 400
  characters (150 for zh, ja, ko), and titles matching job, vacancy, webinar or event-listing patterns.
- One DeepSeek call per document, prompt `extract_v1` (`prompts.md`), page text cut to 30,000 characters,
  up to 3 initiatives per page. `temperature=0`, JSON mode, `reasoning_effort="low"`.
- Invalid JSON or a schema error is retried once with the error appended; a second failure marks the document
  `extract_failed`.
- Quote check: every filled field in `QUOTED_FIELDS` needs a supporting quote found in the page text (exact
  after normalising, else rapidfuzz `partial_ratio` ≥ 90). A field whose quote fails is set to `None` and
  listed in `Extraction.dropped_fields`. If `initiative_name` fails, that initiative is dropped.
- Calls run in a thread pool (`llm_concurrency`, default 8); all database writes happen on the calling thread.

## Entity resolution

Embedding text: `"{name}. {what_it_does} ({country or 'unknown country'})"`, embedded with
`paraphrase-multilingual-mpnet-base-v2` (fastembed, 768 dimensions, runs on CPU). The initiative keeps the
embedding of the evidence that created it.

For each unresolved `Extraction`, in id order:
1. Same `name_key` (lower-case, only letters and digits) and the same country, or either country `None`:
   merge.
2. Best cosine match ≥ 0.92 with a compatible country (same, or either `None`): merge.
3. Each of the top 3 matches with cosine ≥ 0.80, best first: ask DeepSeek (`merge_v1`); merge on the first
   `"same": true`.
4. Otherwise create a new initiative.

Merging fills empty scalar fields, unions list fields (keeping order), keeps the higher evidence level, and
records a `stage_change` event when the new stage is later in `idea < announced < pilot < scaled = evaluated
< discontinued`. Every merge records an `evidence_added` event and sets `needs_scoring`. Creating records
`first_seen`.

## Scoring

| Component | How | Score |
|---|---|---|
| Relevance | DeepSeek `assess_v1` | 1–5 with reason |
| Transferability | DeepSeek `assess_v1`, plus the 5-item checklist | 1–5 with reason |
| Novelty | rules | `SG` initiative → 1; similar to a Singapore initiative (cosine ≥ 0.80) → 1; first seen ≤ 14 days ago → 5; else 3 |
| Evidence | `evidence_level` | none or unknown 1, anecdote 2, descriptive 3, quasi-experimental 4, RCT 5, systematic review 5 |
| Maturity | `stage` | unknown 1, idea 1, announced 2, pilot 3, evaluated 4, scaled 5, discontinued 2 |
| Risk | DeepSeek `assess_v1` | low / medium / high with reasons; not part of priority |

Priority = 0.35 × relevance + 0.20 × novelty + 0.15 × evidence + 0.10 × maturity + 0.20 × transferability,
rounded to 2 decimals.

Suggested label, first rule that matches:
1. country `SG`, or novelty 1 → `known_in_sg`, confidence 0.9, reason = the novelty reason.
2. relevance ≤ 2 → `not_relevant`, confidence 0.85, reason `"Low relevance: <relevance reason>"`.
3. priority ≥ 4.0 → `shortlist`, reason `"Priority <p> is at or above 4.0"`.
4. otherwise → `file`, reason `"Priority <p> is below 4.0"`.

For rules 3 and 4, confidence = `round(min(0.95, 0.5 + abs(priority - 4.0) / 2), 2)`.

Singapore initiatives (`country == "SG"`) skip the LLM call: relevance and transferability are 3 with reason
`"Singapore baseline, not assessed"`, risk level `None`.

## Weekly review queue

`build_queue` runs at the end of every pipeline run and only fills a week that has no queue items yet. Week =
Monday 00:00 in `Asia/Singapore`.

Eligible: `label is None`, `priority is not None`, `suggested_label != "known_in_sg"`, and never queued before.
With size 35 the queue gets 21 top, 9 uncertain and 5 exploration items (`round(size*0.6)`,
`round(size*0.25)`, the rest):
- top: highest priority, then newest `first_seen_at`, then highest id;
- uncertain: from the rest, lowest `suggested_confidence`, then highest priority;
- explore: from the rest with priority < 3.0, a random sample (`rng.sample`, ordered by id first).
Any group that comes up short is filled from the remaining top order (reason `top`). Positions run 1..n in the
order top, uncertain, explore.

`techscan queue-rebuild` deletes this week's pending items and fills up to `size` minus the done count with
the same rules.

## Scheduler

`techscan serve` starts `PipelineScheduler`, a daemon thread. It waits 60 s after start, then every 30 minutes
checks the newest `Run` with status `success`: when none exists, or it finished ≥ `run_interval_hours` ago, it
calls `run_pipeline`. A machine that was off catches up on the next check after start.

## API and dashboard

- FastAPI app from `create_app(settings, session_factory)`. Routers: auth, read, review, all under `/api`.
- When `settings.static_dir` exists, the app serves its files and answers any other non-`/api` GET with
  `index.html` (client-side routes). `techscan serve` sets `static_dir` to `<repo>/frontend/dist` when it is
  not configured.
- `GET /api/documents/{id}/snapshot` returns the stored file with its content type and the header
  `Content-Security-Policy: sandbox`, so a stored page cannot run scripts in the dashboard's origin.
- Sessions: random token in an `HttpOnly`, `SameSite=Lax` cookie; the database stores only its SHA-256. With
  `SameSite=Lax`, cross-site form posts carry no cookie, which covers CSRF for this local tool.
- Dashboard: React 19, React Router 7, TanStack Query 5, SGDS web components (React wrappers) for navigation,
  buttons, badges, alerts, cards, progress bar and spinner. Form controls and tables are native HTML elements
  styled with SGDS CSS tokens in `src/styles.css`, which keeps them easy to test.
- Pillar colours: A uses SGDS badge variant `primary`, B `cyan`, C `purple`, everywhere.
- Routes: `/login`, `/` (Overview), `/review`, `/library`, `/initiatives/:id`. Everything except `/login`
  requires a session; a 401 sends the user to `/login?next=<path>`.

### Review screen behaviour

| Key | Action |
|---|---|
| `j` / `k` | next / previous queue item |
| `Enter` | accept the suggested label |
| `1`–`5` | label (`1` Not relevant, `2` File, `3` Known / in SG, `4` Shortlist, `5` Trial candidate) |
| `u`, `Ctrl+Z`, `Cmd+Z` | undo the last label made on this screen |
| `o` | open the first evidence URL in a new tab |

- When the chosen label differs from the suggestion, a reason row appears with the 7 reason codes on keys
  `1`–`7`; `Enter` or `Esc` saves without a reason. The label is saved once, with or without the reason.
- After saving, selection moves to the next pending item.
- Shortcuts are ignored while focus is in an `input`, `select` or `textarea`.
- Viewers see the queue and details but no label buttons, and the text
  `View only: reviewers label items.`

## Error handling

- Stage functions never raise for one bad item; they record the cause on the row and count it.
- `run_pipeline` catches any exception from a stage, marks the `Run` `failed` with the last 2,000 characters
  of the traceback, and returns a `failed` summary.
- LLM calls: `openai` SDK with `max_retries=2`, 120 s timeout. Every call, failed or not, is an `LlmCall` row.
- GDELT replies to over-fast requests with HTTP 429 or a plain-text body starting `Please limit requests`;
  both raise `FetchError("GDELT rate limited")`, which is recorded and the run continues.

## Limits

- SQLite with brute-force similarity in NumPy is fine up to tens of thousands of initiatives.
- OpenAlex without a key shares a free budget of about 100 requests a day per IP; the seed has 9 OpenAlex
  queries a day.
- Fetching is sequential per run; a first run with all sources takes about 15–30 minutes, most of it LLM time.
