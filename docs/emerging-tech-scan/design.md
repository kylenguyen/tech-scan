# Emerging tech scan: design

One scan a day reads public sources, keeps publications about emerging technologies, and once a week makes a list of up
to 10 that passed a check against their own page. The dashboard only shows; nobody marks or approves anything in it.

## Flow

```mermaid
flowchart LR
  R[seed/publishers.yaml<br/>seed/technologies.yaml] -->|techscan seed| DB[(SQLite)]
  C[collect.ts<br/>feeds, pages, PubMed] --> O[fetch/pages.ts<br/>open pages that need it]
  O --> S[sort.ts<br/>emerging? score]
  S --> W[weekly.ts<br/>once a week]
  W --> SE[select.ts<br/>balance rules]
  SE --> CH[check.ts<br/>read the page, check quotes]
  CH --> OR[original.ts<br/>follow a news story to its source]
  CH --> W
  W --> L[label.ts<br/>description and MSF link]
  L --> API[api/routes-scan.ts] --> UI[dashboard]
```

`pipeline.ts` runs collect, open pages, sort, weekly list and label in that order, and saves one row in `runs`.

## Modules (`backend/src`)

| Module | Does |
|---|---|
| `seed/register.ts` | Loads publishers, feeds and technologies, and switches off those no longer listed |
| `discover/page.ts`, `discover/pubmed.ts` | Read a news page and the PubMed journal search |
| `collect.ts` | Reads every feed that is due and saves new publications |
| `fetch/pages.ts` | `readPage`, and opening the pages that must be read before sorting |
| `ask.ts` | One model call with one retry, recorded in `llm_calls` |
| `technologies.ts` | Finds a technology by name and lists those followed |
| `sort.ts` | Decides emerging or not, links a technology, scores |
| `select.ts` | The balance rules, as a pure function, and the query for candidates |
| `check.ts`, `original.ts` | Check one pick against its page; trace a news story to the publication it reports |
| `weekly.ts` | Makes this week's list: select, check, replace |
| `label.ts` | Adds a description and an MSF link to technologies found by the scan |
| `api/routes-scan.ts`, `api/scan-views.ts` | The read-only routes |

## Rules

### Collect

- A feed is due when it was last read 20 hours ago or more.
- Items older than 7 days, counted in whole UTC days, are not saved. At most 200 items are read from one feed.
- A publication is saved once: not again for the same address, nor for the same title key of 20 characters or more.
- A date later than now becomes now.
- An item without a date gets the time it was found, but only when its feed has given new items before. On a feed's first
  reading, undated items may be old, so they stay undated.
- A feed that fails keeps its error for the Sources page. It never stops the scan.

### Open pages

A page is opened before sorting when the item has no date, a summary under 80 characters, or came from a news page. An
item still without a date afterwards is set aside (`no_date`).

### Score

`advance x 8 + movement x 6 + reach x 4 + source points`, where each part is 0 to 5. Source points are 5 for company
research and state media and 10 for every other type. The most is 100.

The sort and check prompts never mention MSF. `select.ts` and `sort.ts` never read `msf_link`.

### Select

1. Candidates are sorted publications with a field and a technology, a score of 50 or more, published in the 7 days
   before the scan, never listed, and not failed in a check. An original found through a recent story counts from the
   day it was found.
2. Order them by score, then source points, then newest date, then lowest id.
3. Take the best candidate of each field, in that order. Then take the next best.
4. Never more than 10 in all, 2 in a field or 1 for a technology.

### Check

A pick passes only when all of these hold:

- the page shows the collected title;
- the model says it is the same publication, and emerging;
- what is new and the stage each have a quote that is found on the page;
- it has a technology that is followed, or a new one.

The application and the main limit are left out when their quote is not found. When the page cannot be read, the abstract
or summary is used if it has 200 characters or more, and the entry says so. A pick that fails is replaced by the next
best, and is never listed.

A news story that mainly reports one publication is replaced by that publication, when it can be opened, its publisher is
of an accepted type, and it passes the same check. The entry then says "Found through" and the outlet.

### Weekly list

The first successful run of a week (Monday to Sunday, Asia/Singapore) makes the list. It then stays as it is. When
nothing passes, no list is saved and the next run tries again.

### Technologies

The 51 in `seed/technologies.yaml` are managed in that file. A new one is added only when a publication about it passes
the check. To stop following one, put its name under `not_followed` in the file and run `seed`; the scan does not add it
again.

## Failures

| What fails | Effect |
|---|---|
| One feed or page | Recorded, and the scan goes on |
| One model reply | Asked once more. A sort batch counts as one failed attempt for its items, and three set an item aside |
| Every sort batch, or every check | The run fails, nothing is marked, and the scheduler tries again in 30 minutes |
| Labelling | Recorded in the run's errors, and tried again in the next run |

## Data and migration

Migration 0003 adds `publishers`, `feeds`, `technologies`, `publications` and `list_entries`. Migration 0004 deletes the
tables of the product scan and clears `runs`, so that the first scan starts one minute after deployment. Users, sessions
and model call records are kept. To go back, restore the database backup that `deploy/deploy.sh` makes.

## Limits

- At most 1,000 pages opened before sorting and 40 checks in a run.
- One request at a time, 2 seconds apart for the same site. robots.txt is respected, and refusals are not worked around.
- Only public web text goes to the model. The first run uses about 2 million tokens.
