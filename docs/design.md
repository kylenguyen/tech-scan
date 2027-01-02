# Tech Scan: design

Tech Scan reads public sources every day, and once a week lists up to 10 publications about emerging technologies for
the technology team at the Ministry of Social and Family Development (MSF). It checks each one against its own page. The
reader decides, outside the system, what to share.

It gives no advice on whether MSF should adopt a technology.

## Decisions

| Question | Decision |
|---|---|
| Scope | emerging technologies at every stage, from research to first real use. Standard products are out |
| Review time | 1–2 hours a week, so at most 10 publications a week |
| Sources | reputable, free and public only, covering the leading technology countries |
| LLM | DeepSeek Flash through its hosted API; only public web text is sent. Check agency policy before any official use |
| Users | reviewer and viewer, with local accounts. Both see the same pages |
| Interface | web dashboard built with the Singapore Government Design System; read only, no email |

**Emerging** means that the technology, or this use of it, is still changing quickly or unproven, and that no mature
version is on sale from several established vendors. Judge the use, not the name: AI that summarises case notes is out,
AI that estimates distress from speech is in. Also out: funding, share prices, appointments, events, opinion, military
uses, and drugs or pure science with no stated route to a technology.

## How a scan works

The server runs one scan a day (`TECHSCAN_RUN_INTERVAL_HOURS`). Code is in `backend/src`.

1. **Collect** (`collect.ts`): read feeds, news pages without a feed, and a PubMed search of 22 journals by author
   country. Items older than 7 days are skipped.
2. **Open pages** (`fetch/pages.ts`): when a source gives only a title or no date, read the page first. robots.txt is
   respected, and refusals are not worked around.
3. **Sort** (`sort.ts`): decide whether an item is emerging, link it to a technology, and score it.
4. **List** (`weekly.ts`, `select.ts`, `check.ts`): the first scan of each week chooses a balanced list, and replaces any
   pick that fails its check. The list then stays as it is.
5. **Label** (`label.ts`): describe technologies the scan found, and add their link to MSF.

## Score and balance

| Part | Question, scored 0 to 5 | Weight |
|---|---|---|
| Advance | How much does it change what is possible? | 8 |
| Movement | How far has it come towards real use? | 6 |
| Reach | How widely could it spread across sectors? | 4 |
| Source | 10 points, or 5 for company research and state media | |

A publication needs 50 of 100 points. The best one in each field comes first, then the next highest, with at most two in
a field and one for a technology. Each list covers the 7 days before its scan (`SCAN_DAYS` in `week.ts`). Nothing is
listed twice, and a short list is not filled with weak items.

The link to MSF is a label for a later discussion. The sort and check prompts do not mention MSF, and the ranking never
reads the label.

## Check

A pick is listed only when its page shows the title, the model confirms it is the same publication and emerging, and what
is new and the stage each have a quote that is found on the page. The application and the main limit are left out without
a quote. When the page cannot be read, the abstract or summary is used, and the entry says so.

A news story that reports one publication by a reputable publisher is replaced by that publication, if it can be read and
passes the same check.

## Dashboard

- **Weekly list**: this week's publications, with a choice of earlier weeks.
- **Technologies**: every technology followed, with a filter by field. Each has a page with all its publications, which
  says which ones were not checked.
- **Sources**: every source, with those that failed or had nothing new for 60 days first.

## Changing what is scanned

Edit the files in `backend/src/seed`, then deploy.

- `publishers.yaml`: sources, and how each is read. Run `node src/cli.ts sources-check` in `backend` after a change.
- `journals.yaml`: the journals, countries and words of the PubMed search.
- `technologies.yaml`: technologies followed. One named under `not_followed` is switched off, and not added again.

Each quarter, review all sources, take out wrong technologies, and compare the lists with published foresight reports and
a separate web search.

## Running it

- Deploy with `deploy/deploy.sh`. It tests, stops the service, backs up and migrates the database, and restores both
  the old version and the backup if something fails.
- Without `DEEPSEEK_API_KEY` the dashboard works but every scan fails.

## Known limits

- Some good sources refuse automated reading.
- Most feeds show only their latest 10 to 50 items.
- Conference papers on AI and security are not covered.
- The model can misjudge a score.
