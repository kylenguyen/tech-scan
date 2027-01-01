# Tech Scan: design

Tech Scan looks every day for new technologies that could help Singapore's families and the social service
professionals who support them, and gives the reviewer a short list each week. It finds and ranks; people decide.

It is not a news feed. Programmes, policies, funding and events are out of scope.

## Decisions

| Question | Decision |
|---|---|
| Scope | technologies only, from a working prototype onwards |
| Review time | 1–2 hours a week, so at most 25 technologies a week (`TECHSCAN_QUEUE_SIZE`) |
| Sources | free and public only |
| LLM | DeepSeek Flash through its hosted API; only public web text is sent. Check agency policy before any official use |
| Users | reviewer (labels) and viewer (reads), with local accounts |
| Interface | web dashboard built with the Singapore Government Design System; no email |

## How a scan works

The server runs one scan a day (`TECHSCAN_RUN_INTERVAL_HOURS`).

1. **Discover**: read the feeds in `seed/sources.yaml`, and search research papers on OpenAlex with the queries in
   `seed/queries.yaml`. Pages older than a year are skipped.
2. **Fetch**: respect robots.txt, wait between requests to a site, and keep a snapshot of each page.
3. **Extract**: drop pages that are clearly unsuitable, then ask the model which technologies the page describes. Every
   fact needs a quote, and facts whose quote is not on the page are dropped. Ideas with no working prototype are not
   kept.
4. **Merge**: pages about the same technology become one entry. A change in readiness is recorded.
5. **Score**: see below.
6. **Queue**: top up this week's review list.

Code is in `backend/src`, one file or folder per step. `seed` loads both seed files and switches off sources and queries
that are no longer listed, so edit those files to change what is scanned.

## What is recorded

The code lists are in `backend/src/taxonomy.ts` and are filled into the prompts, so a change there is enough.

- **Problem**: which of our 13 problems the technology could help with.
- **Technology area**: for example assistive technology, or speech and translation.
- **Readiness**: working prototype, tested with users, on the market, in use elsewhere.
- **Evidence level, risks, country, developer**, and a short idea of how it could be used here. The idea is written
  by AI and marked as a suggestion.

The database, API and page addresses call an entry an "initiative", a name from the first version. It means a technology.

## Scoring

Each part is scored 1–5 and shown with its reason. Priority is the weighted sum.

| Part | Weight | Set by |
|---|---|---|
| Fit with a problem | 0.40 | model; at most 2 when no problem matches |
| Would work in Singapore | 0.25 | model, with a five-point checklist |
| New to us | 0.15 | rule: 5 for the first 14 days, then 3; 1 if Singapore has it |
| Evidence | 0.10 | rule, from the evidence level |
| Readiness | 0.10 | rule, from readiness |

Risk is shown but does not lower the priority.

**Already in Singapore**: the model compares each entry with `seed/known_tools.yaml`. Add a tool there when it comes into
use here; the scan does not find these by itself.

**Suggested label**: shortlist from 3.5, file below it, not relevant when fit is 2 or less, known when Singapore has it.

## Dashboard

- **Overview**: top technologies this week, those moving forward, and counts.
- **Review**: the weekly list, highest priority first. Only entries suggested as shortlist or file are listed, and none
  appears in two weeks.
- **Library**: every entry, with filters for problem, technology area, readiness, country and label.
- **Technology page**: summary, scores and reasons, quotes with links to their pages, and history.

## Running it

- Deploy with `deploy/deploy.sh`. It tests, stops the service, backs up and migrates the database, and restores both
  the old version and the backup if something fails.
- Without `DEEPSEEK_API_KEY` the dashboard works but every scan fails.
- After changing sources, run `node src/cli.ts sources-check` in `backend`. Some sites refuse the crawler.

## Known limits

- Mostly English sources. Asian products are found mainly through research papers.
- Product launches are harder to find than research. Add product feeds before adding general news.
- The model can misjudge fit. Reviewer labels are stored but do not yet change the scoring.
