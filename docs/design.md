# Tech Scan: design of a self-improving horizon scanner for social and family tech

Status: draft v0.4 · 2026-12-25

## 0. Decisions so far

| Question | Decision | Consequence in this design |
|---|---|---|
| Review capacity | 1–2 hours a week | small, ranked review queue; system pre-labels; active learning picks what to ask (§6.3) |
| Focus areas | three pillars: help families and society directly; help social service professionals; build the ecosystem that supports both | pillar is the top-level classification (§2.1); ecosystem pillar gets its own sources and fields |
| LLM | DeepSeek Flash (current version) | cheap enough to read most candidates; JSON mode + validation; separate local embedding model (§5.6) |
| Interface | a professional web dashboard to run the whole system; review on desktop, checking on mobile | dashboard is the only surface (§6) |
| Use and LLM policy | personal use first; agency policy on DeepSeek revisited later | hosted DeepSeek API used as is for now (§5.6) |
| Hosting | runs on the user's own machine | no cloud deployment or SSO for now; simple local accounts (§6.1, §9) |
| Audience and data | the user and their team; public data sources only | two roles (Reviewer, Viewer); no email, in-app only (§6.6) |
| Design system | Singapore Government Design System (SGDS) | §6.5, §9 |
| Paid data sources | none | free sources and APIs only (§4.1, §9) |
| New technologies | scanned beside programmes, from a working prototype onwards, matched to a fixed list of problems | second kind of entry with its own sources, prompts and scoring (§2.4) |
| Weekly split | 35 items: 25 initiatives, 10 new technologies | `TECHSCAN_QUEUE_TECH_SIZE` (§6.3) |

## 1. Purpose

Find, every week, the technologies and approaches that governments, NGOs, funders and companies around the
world are using to support families and society, judge which could work in Singapore, and hand the team a
short list worth a closer look or a trial. The system should get better at this over time from the team's
own judgements.

What it is not: a news feed, or a decision maker. It shortlists; officers decide.

### Questions it must answer

1. What is new? Initiatives we have not seen before, anywhere in the world.
2. What has changed? An initiative we track moved from pilot to scale, published an evaluation, raised
   funding, or was stopped.
3. What is relevant to us? Ranked by fit with the three pillars and by how well it would transfer to
   Singapore.
4. What went wrong elsewhere? Failures and harms (for example automated debt recovery or welfare fraud
   algorithms that were withdrawn) are as useful as successes.

## 2. Scope

### 2.1 Three pillars (top-level classification)

Every initiative gets one or more pillars.

| Pillar | What it covers | Sub-tags (seed list, will evolve; see §7.3) |
|---|---|---|
| **A. Families and society** — tech that directly helps people | citizen-facing services, apps, devices, proactive support | by area: marriage and parenting · early childhood · child protection and family violence · financial assistance and resilience · youth at risk and rehabilitation · disability and inclusion · seniors and caregivers · community and volunteering |
| **B. Social service professionals** — tech that helps the people doing the work | tools for social workers, caseworkers, counsellors, therapists, volunteers and their supervisors | case management · assessment and triage support · documentation and note-taking · knowledge and decision support · referral and cross-agency coordination · training and simulation · supervision and wellbeing · workforce planning |
| **C. Ecosystem** — what builds the capacity to do A and B, and attracts attention, development and investment to it | funding, markets, infrastructure, rules and partnerships | grants and innovation funds · challenge prizes · accelerators and incubators · impact and venture investment · outcomes-based contracts (social impact bonds) · innovation procurement · regulatory sandboxes · data sharing, open data, APIs and standards · public-private and philanthropic partnerships · talent and skills programmes · awareness, events and campaigns |

Pillar A's areas are kept as tags on every initiative, so a pillar B tool for child-protection caseworkers
is tagged B + child protection, and a fund for disability tech is tagged C + disability.

### 2.2 Technology types (cross-cutting tags)

GenAI / LLM assistants · AI agents · predictive analytics and risk models · automation of eligibility and
payments · data sharing and integration platforms · digital identity and consent · chatbots and
conversational services · mobile apps · IoT, sensors and wearables · robotics · AR/VR · geospatial ·
digitally delivered behavioural nudges · non-tech enabler (pillar C items such as a fund or a sandbox) ·
other.

### 2.3 Geography

All countries, with weighted attention to jurisdictions whose context transfers well to Singapore: small,
highly digital states (Estonia, Denmark, Finland, Netherlands, New Zealand, Israel), Asian peers with similar
family policy concerns (Japan, South Korea, Taiwan, Hong Kong, China), and large innovators (UK, Australia,
Canada, US states, EU).

### 2.4 New technologies

An **initiative** is a programme running somewhere. A **new technology** is something built, often for another
sector, that could help with one of our problems. Both go through the same pipeline and dashboard; the lane
of the source or query (`lane` in the seed files) decides which way a page is read.

| | Initiative | New technology |
|---|---|---|
| Kept when | it is a named programme, fund or deployment | it works at least as a prototype, and a quote on the page shows it |
| Matched to | the three pillars | the 12 problems in `taxonomy.ts` (`PROBLEMS`) |
| How far along | stage | readiness: working prototype, tested with users, on the market, in use elsewhere |
| Scored on (weights) | relevance .35, novelty .2, transferability .2, evidence .15, maturity .1 | problem fit .4, transferability .25, novelty .15, evidence .1, readiness .1 |
| Extra | | an AI-written idea of how it could help here, always marked as a suggestion |

- **Technology areas**: AI assistants and agents · speech and translation · healthtech and mental health · smart
  homes, sensors and care robots · assistive technology · child development and learning · money and fintech ·
  safety · virtual reality and simulation · data sharing and privacy.
- **Problems**: eight come from MSF's 2026 Committee of Supply speech and July 2026 announcement; family violence,
  isolated seniors, scams and language barriers were added. Names and descriptions live in `taxonomy.ts` and are
  filled into the prompts, so changing the list there is enough.
- **Already in Singapore**: `seed/known_tools.yaml` lists tools in use here. The model is shown the nearest ones and
  names a match. A Singapore lab's prototype is not treated as already in use.
- **Shares**: at least 30% of each run's pages and model calls (`TECHSCAN_TECH_SHARE`) and 10 of the 35 weekly
  items go to technologies; places one kind cannot fill go to the other.

## 3. Overall architecture

```mermaid
flowchart LR
    subgraph Discover
        S[Source registry] --> F[Feed & sitemap pollers]
        Q[Query bank] --> SR[Search / news / academic APIs]
    end
    F --> FE[Fetch & snapshot]
    SR --> FE
    FE --> EX[Clean & extract text]
    EX --> T[Rule filter + embedding pre-screen]
    T -->|candidate| LLM[DeepSeek structured extraction]
    T -->|rejected| AR[(Archive)]
    LLM --> V[Quote check + validation]
    V --> ER[Entity resolution<br/>merge into Initiatives]
    ER --> SC[Scoring + suggested label]
    SC --> DB[(PostgreSQL + pgvector)]
    DB --> UI[Dashboard<br/>review · library · shortlist · radar · admin]
    UI -->|labels, edits, approvals| L[(Feedback store)]
    L --> SI[Self-improvement loops]
    SI -.-> S
    SI -.-> Q
    SI -.-> T
    SI -.-> LLM
    SI -.-> SC
```

The design has three parts:

- **The pipeline** (§4–§5): discover → fetch → extract → resolve → score.
- **The dashboard** (§6): where the team reviews, browses, tracks shortlisted items and approves the
  system's own proposals.
- **The learning loops** (§7): every decision in the dashboard is recorded and used to tune sources, queries,
  filters, prompts, taxonomy and scoring, behind evaluation gates and human approval.

## 4. Discovery: where to look

### 4.1 Source tiers

Each source is a row in a **source registry** with: URL, type (RSS, sitemap, API, HTML listing, search
query), country, language, tier, pillars it mainly feeds, polling frequency, and running yield statistics
(§7.1).

| Tier | What | Examples (seed list, to be validated) | Mainly feeds |
|---|---|---|---|
| 1. Curated case libraries | Databases of public-sector and social innovations, already structured | OECD Observatory of Public Sector Innovation case studies; ISSA good-practice database; EU Interoperable Europe / Joinup; UNICEF Office of Innovation; UNDP Accelerator Labs; World Bank social protection and digital public infrastructure notes | A, B |
| 2. Government sources | Social, family and digital agencies' news, blogs, annual reports, budget papers | UK DWP, DfE, GDS blogs; Australia DSS, Services Australia, Digital Transformation Agency; NZ MSD, Oranga Tamariki; Canada ESDC; e-Estonia; Denmark Agency for Digital Government; Finland Kela; Japan Children and Families Agency, Digital Agency; Korea Ministry of Health and Welfare, Ministry of Gender Equality and Family; Hong Kong SWD; US HHS ACF and state human services agencies | A, B, C |
| 3. Practice and professional bodies | What practitioners are adopting and discussing | national social work associations and regulators; social care workforce bodies; children's and family services sector networks; social work journals and practice tool reviews | B |
| 4. Research and evidence | Evaluations, trials and reviews | Nesta; Foundations (formerly What Works for Children's Social Care); Ada Lovelace Institute; Chapin Hall; Urban Institute; Code for America; J-PAL; OpenAlex, Semantic Scholar, arXiv | A, B |
| 5. Ecosystem and investment | Funds, prizes, accelerators, impact investment, outcomes contracts, market reports | Government Outcomes Lab (Oxford) impact bond database; GIIN; Better Society Capital; Social Finance; AVPN; Nesta Challenges; UNICEF Venture Fund; innovation agencies' calls (Innovate UK, EU EIC); corporate and philanthropic tech-for-good programmes; free startup and funding news (accelerator cohort announcements, funders' grant lists) | C |
| 6. GovTech and sector media | Faster but noisier | GovInsider, Apolitical, GovTech.com, StateScoop, Route Fifty, PublicTechnology, The Mandarin; care-tech, age-tech and family-tech trade press | A, B, C |
| 7. Procurement signals | Early signal of what is being bought | UK Find a Tender / Contracts Finder, EU TED, AusTender, NZ GETS, US SAM.gov | A, B |
| 8. Broad news | Catch-all, multilingual | GDELT, Google News RSS queries | all |
| 0. Singapore baseline | What already exists here, to mark items "already in SG" | MSF, GovTech, NCSS, ECDA, SG Enable, AIC, Tote Board, raiSE, Smart Nation, Parliament replies | all |

Tier 0 matters: an item that looks novel abroad is far less interesting if Singapore already runs it.

All sources are free and public. No paid databases or APIs are used.

### 4.2 Query bank

Search and news APIs are driven by a **query bank**, generated from templates per pillar and then evolved
(§7.2):

```
A: {technology} × {area}                   "proactive benefits" automatic enrolment families
B: {technology} × {professional task}      "AI note-taking" social workers case notes
C: {mechanism} × {area}                    "challenge prize" caregiving technology
                                           "social impact bond" early childhood
   + optional country / language           "育児" AI 自治体 支援   (Japanese: childcare AI municipal support)
```

Each query carries its own yield statistics, like a source.

### 4.3 Languages

Non-English sources are fetched in the original language, translated by DeepSeek during extraction, and
the original quote is kept. Start with English, Chinese, Japanese, Korean; add Nordic languages, Dutch and
German once yield justifies it.

## 5. Processing pipeline

### 5.1 Fetch and snapshot

- Poll feeds and sitemaps on each source's schedule; run queries daily or weekly.
- Respect robots.txt and terms of use, rate-limit per domain, identify the crawler honestly.
- Detect change by ETag / Last-Modified / content hash so unchanged pages cost nothing.
- Store a raw snapshot (HTML or PDF) and cleaned text, keyed by canonical URL and fetch time, so every claim
  can be traced back to the page as it was when read.
- Use a headless browser only for sources that need it; parse PDFs (annual reports, evaluations, fund
  prospectuses) properly, as much of the best evidence lives in them.

### 5.2 Pre-screen (cheap, high recall)

1. Rules: language, length, obvious exclusions (job ads, event listings without substance).
2. Embedding similarity to known-relevant examples, later a small classifier trained on labels (§7.4).
   Tuned to miss little, not to be precise.

Because DeepSeek Flash is cheap, the bar here can stay low: it removes the obviously irrelevant, and the LLM
judges the rest.

### 5.3 LLM structured extraction

DeepSeek reads the cleaned text and fills an **Evidence** record. It must quote the passage that supports
each field and leave a field empty rather than guess.

```yaml
evidence:
  source_url, fetched_at, source_tier, language
  is_initiative: true | false          # a concrete deployment, fund, programme or policy; not opinion or vendor marketing
  initiative_name
  country, region, implementing_org, partners, vendors, funders
  pillars: [A, B, C]
  areas: [child_protection, ...]       # pillar A areas
  professional_tasks: [documentation]  # pillar B, when relevant
  ecosystem_mechanism: [challenge_prize]  # pillar C, when relevant
  tech_types: [genai, ...]
  target_population                    # people served, or professionals supported
  problem_addressed
  what_it_does                         # 2–3 sentences
  stage: idea | announced | pilot | scaled | evaluated | discontinued
  start_date, scale                    # users, sites, staff, budget where stated
  funding                              # amount, currency, type (grant, investment, outcomes payment), funder
  outcomes_claimed
  evidence_level: none | anecdote | descriptive | quasi-experimental | RCT | systematic review
  risks_noted: [privacy, bias, exclusion, over-automation, deskilling, ...]
  supporting_quotes: {field: "quoted text"}
  extraction_confidence: 0–1
```

### 5.4 Validation and faithfulness

- Parse the JSON against a schema (Pydantic). On failure, retry once with the validation error; then send to
  a "needs attention" list.
- **Quote check (deterministic)**: every supporting quote must appear in the source text (fuzzy match to
  allow whitespace and translation differences in the original-language quote). Fields whose quote is not
  found are dropped. This catches most invented details without a second model call.
- For summary fields (`what_it_does`, `problem_addressed`) a short second DeepSeek call checks they are
  supported by the quotes.

### 5.5 Entity resolution: from articles to initiatives

Ten articles about one programme should become **one Initiative** with ten pieces of evidence and a timeline.

- Candidate matches by embedding similarity on name + description + country, plus exact matches on name and
  organisation.
- DeepSeek decides merge / no-merge for close candidates; uncertain cases go to the review queue as a
  "possible duplicate" item.
- The Initiative keeps a **timeline of stage changes**. Pilot to scaled, a published evaluation, new funding
  or a discontinuation becomes an "update" item, not just new initiatives.

### 5.6 DeepSeek usage notes

- **Adapter**: all LLM calls go through one module with the model name, prompt version and settings stored
  on every record it produces. Swapping or upgrading the model is a config change, tested against the gold
  set (§7.5) first.
- **Structured output**: JSON output mode, low temperature, schema in the prompt, validation as in §5.4.
- **Embeddings**: DeepSeek's API is used for generation; embeddings come from a multilingual open model run
  locally (for example BGE-M3), which also keeps embedding cost at zero.
- **Cost control**: pre-screen before the LLM, cache by content hash so an unchanged page is never
  re-extracted, and record tokens per call so cost per source shows in the yield metric.
- **Policy (deferred)**: this starts as a personal tool on public data, using DeepSeek's hosted API. Agency
  IT and security policy on DeepSeek is to be checked before any wider or official use. Only public web
  content is sent; reviewer notes and outcomes stay in the local database. If the hosted API is later not
  allowed, the same open-weights model can run on approved hosting behind the same adapter.

### 5.7 Scoring

Each Initiative gets component scores (1–5), each with a one-line reason the dashboard shows:

| Component | Question |
|---|---|
| Relevance | Does it fit one of the three pillars and an MSF priority population or workforce? |
| Novelty | Is it new to us, and not already done in Singapore (checked against Tier 0)? |
| Evidence | How strong is the evidence that it works? (evidence_level, independent evaluation, for C: track record of the fund or mechanism) |
| Maturity | Idea, pilot, scaled? Has it lasted? |
| Transferability | Would it work in Singapore? See checklist below |
| Risk | Ethical, privacy, exclusion, deskilling, public-trust risks, including known failures |

**Transferability checklist** (LLM answers, reviewer confirms on shortlisted items):

- *All pillars*: population and scale fit (city-state, ~6 million residents); legal and data-governance fit
  (PDPA, public-sector data rules, consent); cultural and language fit (multilingual, multi-generational
  households); cost and vendor availability in the region.
- *A*: does it rely on infrastructure Singapore has (Singpass, Myinfo, national data exchange) or lacks?
  Is the delivery model compatible (government-run, social service agencies, community)?
- *B*: does it fit how our social service professionals work (case management systems in use, practice
  frameworks, workforce size, training routes)?
- *C*: does Singapore have the players to make it work (funders, investors, startups, intermediaries,
  legal vehicles), and would it attract new ones?

The **priority score** is a weighted sum of components. Weights start hand-set and are later fitted to
review decisions (§7.4). Risk does not lower the priority score; it is shown alongside, because a risky idea
can still be worth knowing about.

Each initiative also gets a **suggested label** (§6.3) with a confidence, so review is mostly confirming.

## 6. The dashboard

The dashboard is the system's single place of work: reviewing, browsing, tracking the shortlist, and
running the system itself. Reviewing is done on a desktop browser; checking in happens on a phone.

### 6.1 Users and roles

| Role | Who | Can |
|---|---|---|
| Reviewer (and admin) | the user, giving 1–2 hours a week | label, edit, shortlist, approve system proposals; manage sources, queries, prompts, model, users |
| Viewer | the user's team | browse, comment, follow initiatives, read the digest |

Simple local accounts with username and password; no SSO while the system is personal and runs locally.

### 6.2 Information architecture

| Section | Purpose | Desktop | Mobile |
|---|---|---|---|
| **Overview** | what happened this week | KPI row, pillar breakdown, top picks, updates on tracked items, queue status | yes: same content, stacked |
| **Review** | the weekly queue | split view with keyboard shortcuts | yes: one card at a time, tap to label |
| **Library** | every initiative, searchable | data table, filters, saved views | yes: list + filters sheet |
| **Initiative** (detail page) | one initiative in full | evidence, timeline, scores and reasons, transferability, related items, notes | yes |
| **Shortlist** | track what the team is pursuing | board: Shortlisted → Under study → Proposed for trial → Trialling → Adopted / Not pursued | yes: grouped list |
| **Insights** | the big picture | tech radar, country × pillar coverage map, trends over time | read-only, simplified |
| **Digest** | weekly summary to share | generated each week, editable, archive, link to share with the team | yes: read |
| **System** | run and improve the scanner | sources and queries with yield, proposals inbox, eval results, run health, LLM cost | proposals inbox only |

### 6.3 Working within 1–2 hours a week

With about 90 minutes a week, the queue must be small and every minute must count.

- **Weekly budget** (shown on the Review page as a progress bar with estimated time left):

  | Task | Items | Minutes |
  |---|---|---|
  | Quick labels, mostly confirming a suggestion | 30–40 | 30–40 |
  | Closer look at the top 3–5 candidates | 3–5 | 20–30 |
  | Approve or reject system proposals (sources, queries, categories) | 5–10 | 10 |
  | Skim Overview and edit the digest | — | 10 |

- **What gets into the queue** (about 35 items a week, 10 of them new technologies; the mix below applies to each kind):
  - ~60% top-scored new and updated initiatives;
  - ~25% items the model is least sure about (active learning: the labels that teach it most);
  - ~15% random sample of items it scored low (exploration, and a check that nothing good is being lost).
- Everything else is filed automatically with its suggested label and stays searchable in the Library;
  nothing is deleted.
- **Suggested labels**: each item arrives with a pre-selected label and reason; agreeing is one key press.
  Disagreeing is two (label + reason code).
- Learning is slower with fewer labels (about 150 a month), so §7.4 leans on few-shot memory, which works
  from the first label, before trained models.

### 6.4 Key screens

**Overview (desktop)**

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ Tech Scan   Overview  Review(34)  Library  Shortlist  Insights  Digest  System │
├───────────────────────────────────────────────────────────────────────────────┤
│ Week of 21 Dec 2026                                     [ Pillar: All ▾ ]       │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐              │
│ │ New      │ │ Updates  │ │ To review│ │Shortlist │ │ In trial │              │
│ │ 46  ↑12% │ │ 9        │ │ 34 ~55m  │ │ 7        │ │ 1        │              │
│ └──────────┘ └──────────┘ └──────────┘ └──────────┘ └──────────┘              │
│ Top picks this week                         │ New by pillar (12 weeks)         │
│ 1 ▸ AI case-note assistant · UK · B · pilot │  ▁▂▃▃▄▅▅▆  A  ▁▂▂▃▃▃▄▄  B        │
│ 2 ▸ Proactive childcare subsidy · KR · A    │  ▁▁▂▂▂▃▃▃  C                     │
│ 3 ▸ Care-tech challenge fund · NL · C       │──────────────────────────────────│
│ …                                           │ Updates on tracked items          │
│                                             │ • FamilyLink (NZ) pilot → scaled │
└─────────────────────────────────────────────┴──────────────────────────────────┘
```

Every number is a link to the items behind it.

**Review (desktop, split view)**

```
┌─────────────────────────────┬─────────────────────────────────────────────────┐
│ Queue  22 / 34  ███████░░░  │ AI case-note assistant for social workers       │
│ ~20 min left                │ UK · Local authority children's services · Pilot │
│                             │ Pillar B · Documentation · GenAI                 │
│ ● AI case-note assistant  B │ Priority 4.3  Relevance 5 · Novelty 4 · Evid. 3  │
│ ○ Proactive subsidy KR    A │ Transfer 4 · Maturity 3 · Risk: privacy, bias    │
│ ○ Care-tech fund NL       C │                                                 │
│ ○ Possible duplicate      ? │ What it does … (2–3 sentences)                  │
│ …                           │ Evidence (3 sources)  “quoted passage …” ↗       │
│                             │ Timeline  Mar 2026 announced → Sep 2026 pilot    │
│                             │                                                 │
│                             │ Suggested: Shortlist — high fit with pillar B…  │
│                             │ [1 Not relevant] [2 File] [3 Known/in SG]        │
│                             │ [4 Shortlist ✓]  [5 Trial candidate]  Undo ⌘Z   │
└─────────────────────────────┴─────────────────────────────────────────────────┘
  j/k next/prev · Enter accept suggestion · 1–5 label · e edit fields · o open source
```

**Review (mobile)**: one card per screen with the summary, scores and suggested label; a large "Accept"
button and a row of label buttons; swipe for next. Editing fields is desktop-only.

### 6.5 UX principles

- **Clarity first**: one primary action per screen; progressive disclosure (summary → evidence → raw
  snapshot); plain-language labels, no internal jargon.
- **Explain every score**: each score shows its reason and the quotes behind it; nothing is a black box.
- **Fast**: pages load in under a second; keyboard shortcuts for every review action; undo instead of
  confirmation dialogs.
- **Consistent visual language**: one colour per pillar, used everywhere; status colours used only for
  status; tabular figures in tables and KPIs.
- **Responsive, not separate**: one app, layouts adapt at tablet and phone widths; bottom navigation on
  mobile with Overview, Review, Library, Shortlist; touch targets at least 44 px.
- **Accessible**: WCAG 2.2 AA (contrast, focus states, screen-reader labels, no colour-only meaning);
  light and dark themes.
- **Shareable state**: filters and views live in the URL, so a link to "Pillar C, Asia, scaled, last 90
  days" opens exactly that.
- **Trustworthy**: every claim links to its source and snapshot date; machine-written text is marked as such
  until a reviewer confirms it.
- **Helpful empty and error states**: say what is happening and what to do next ("No items this week in
  Pillar C — 3 new sources are waiting for approval").
- **Look and feel**: built on the Singapore Government Design System (SGDS): its components, typography,
  colour tokens and layout grid, extended only where SGDS has no component (charts, review split view,
  board). While this is a personal tool, leave out the official government masthead, which is for official
  government sites.

### 6.6 Notifications

In-app only; no email for now.

- Weekly digest generated on Monday and shown on Overview until read.
- In-app alert for a high-priority item or a stage change on a shortlisted initiative.
- Badge counts on Review and System (proposals waiting).

## 7. Self-improvement

The system improves through several narrow loops, each with a measurable target, an automatic proposal step,
an evaluation gate, and (for structural changes) human approval in the dashboard's System section. Nothing
changes itself silently.

```mermaid
flowchart LR
    A[Review decisions<br/>and corrections] --> M[Metrics per source,<br/>query, field, score]
    M --> P[Proposals<br/>new sources, queries,<br/>categories, prompts, weights]
    P --> E{Eval gate<br/>vs. gold set}
    E -->|better| H{Human approval<br/>if structural}
    E -->|worse| X[Rejected, logged]
    H --> D[Deploy, versioned]
    D --> A
```

### 7.1 Source yield and discovery

- **Yield** per source = items labelled File or better ÷ items fetched (also per unit of LLM cost). Because
  most items are auto-filed, yield uses reviewer labels where they exist and confirmed-correct suggested
  labels (from the audited random sample) elsewhere.
- **Crawl budget** is allocated with a multi-armed bandit (for example Thompson sampling): high-yield sources
  are polled more often, low-yield ones less, never to zero.
- **New sources** are proposed automatically from the outbound links and citations of accepted items: domains
  that keep being cited by good evidence but are not in the registry. The reviewer approves each one.
- Sources whose yield stays near zero for a quarter are proposed for retirement.

### 7.2 Query evolution

- From accepted items, extract new terms: programme names, technology terms, agencies, funders, mechanisms
  ("family hub", "AI note-taker for social workers", "outcomes fund").
- DeepSeek proposes new and rephrased queries, including translations, around these terms, per pillar.
- New queries run on probation; the bandit keeps the ones that yield and retires those that do not.

### 7.3 Taxonomy evolution

- Items tagged "other", or with low-confidence tags, are clustered monthly (embeddings + HDBSCAN).
- DeepSeek names each sizeable cluster and proposes a new sub-tag (for example "agentic AI for benefits
  applications" or "caregiver micro-grants").
- The reviewer approves; past items are re-tagged.

### 7.4 Relevance and scoring learning

In order of when they become useful with ~150 labels a month:

1. **Few-shot memory (from week 1)**: when DeepSeek scores an item, it is shown the 5–10 most similar past
   items with the reviewer's decision and reason. This adapts behaviour immediately, without retraining.
2. **Pre-screen classifier (after ~300 labels)**: embeddings + logistic regression. Accept a new model only
   if recall on the gold set does not drop.
3. **Score weights (after ~500 labels)**: fitted to predict Shortlist / Trial-candidate decisions from
   component scores. Weight changes are shown in the System section for approval before they take effect.

### 7.5 Extraction quality

- Maintain a **gold set** of 200+ pages with checked extractions, grown from reviewer corrections (every
  edited field becomes a gold example).
- Any prompt or model change (including a new DeepSeek version) is run against the gold set; field-level
  accuracy, quote-check pass rate and cost are compared with the current version. Only improvements are
  deployed.
- Prompt variants can be proposed automatically (by DeepSeek, from the most common correction types) but
  always pass through this gate.

### 7.6 Coverage gaps

- A monthly country × pillar coverage map (in Insights) shows blind spots (for example nothing from Korea on
  pillar B).
- For each gap, the system proposes targeted queries and candidate sources in the relevant language.

### 7.7 Outcome feedback

- The Shortlist board records what happened to each pursued item (studied, proposed, trialled, adopted, not
  pursued and why).
- Over time this is the strongest signal of all: it shows which scored features predicted real usefulness,
  and feeds back into weights (§7.4).

### 7.8 Guardrails on self-improvement

- **Exploration quota**: 15% of the review queue and 10–15% of crawl budget go to low-scored items and
  sources, so the system does not narrow into what the team already likes.
- **Versioning**: sources, queries, taxonomy, prompts, model and weights are all versioned; every record
  stores which versions produced it; any change can be rolled back from the System section.
- **Drift monitoring**: alert if the share of items passing pre-screen, average scores, or agreement between
  suggested and actual labels shifts sharply.
- **Human approval** for anything structural: new sources, new sub-tags, score weights, prompt and model
  changes.

## 8. Metrics (shown in the System section)

| Metric | Target (initial) |
|---|---|
| Suggestion agreement: share of suggested labels the reviewer accepts | > 70%, rising |
| Top-picks precision: share of top picks rated File or better | > 60%, rising |
| New relevant initiatives found per week, per pillar | tracked; all three pillars non-zero |
| Time to detect: first public mention to appearing in the dashboard | < 14 days |
| Coverage: countries × pillars with at least one item per quarter | rising |
| Reviewer time per week | ≤ 2 hours |
| Items progressing to study or trial per year | the measure that ultimately matters |
| Extraction field accuracy on gold set | > 90% |
| LLM cost per week | tracked against budget |

## 9. Technology choices (indicative)

| Concern | Suggested | Notes |
|---|---|---|
| Language | TypeScript on Node.js (pipeline, API and dashboard) | one language and toolchain across the repo |
| Orchestration | a scheduler inside the server process to start; a workflow engine if runs grow | |
| Storage | PostgreSQL + pgvector; object storage for snapshots | one database for records, embeddings, labels, versions |
| Fetching | Node fetch, rss-parser, Mozilla Readability; Playwright when needed | |
| PDFs | Docling or similar | |
| Search | GDELT, Google News RSS, OpenAlex, Semantic Scholar | free only |
| LLM | DeepSeek Flash via one adapter module | JSON mode; model and prompt version stored per record |
| Embeddings | multilingual open model run locally (e.g. BGE-M3) | |
| Clustering | HDBSCAN on embeddings | |
| Dashboard API | Fastify with zod validation | typed endpoints in the same language as the frontend |
| Dashboard UI | React with SGDS components; TanStack Table; a charting library such as ECharts styled with SGDS tokens | responsive, light/dark, accessible |
| Auth | local accounts (hashed passwords, session cookies) | roles from §6.1 |
| Hosting | the user's own machine; PostgreSQL, pipeline and dashboard run locally (e.g. Docker Compose) | phone access over the same network or a private VPN |

The scanner handles only publicly available information and no personal data. Agency IT policy (IM8,
Government on Commercial Cloud, approved LLMs) applies if it later moves beyond personal use; see §5.6.

## 10. Risks and mitigations

| Risk | Mitigation |
|---|---|
| LLM invents details | quote-backed fields, deterministic quote check, links to snapshots |
| Hosted LLM not approved when use widens | adapter allows the same open model on approved hosting, or another model, after gold-set testing |
| Local machine is off or offline | scheduled runs catch up on next start; content-hash cache avoids rework; regular database backups |
| Hype: announcements mistaken for results | separate `stage` and `evidence_level`; flag vendor-sourced claims |
| English and Western bias | multilingual sources and queries; coverage-gap loop |
| Echo chamber from self-learning | exploration quota; audited random sample in every queue |
| Too little review time to learn from | suggested labels, active learning, few-shot memory before trained models |
| Pillar C is harder to find (funding news is scattered and often paywalled) | dedicated free ecosystem sources and queries; coverage-gap loop watches pillar C yield |
| Copyright and terms of use | snapshots internal only; dashboard shows short excerpts with links |
| Collecting personal data by accident | scan only organisational sources; no social-media profiles; strip names of private individuals |
| Cost creep | pre-screen and content-hash cache before LLM; cost per source in the yield metric |

## 11. Roadmap

| Phase | Weeks | Pipeline | Dashboard |
|---|---|---|---|
| 0. Foundations | 1–3 | pillar taxonomy agreed; 60–100 free seed sources across all three pillars; 30 seed queries; schema; 50 hand-labelled examples | SGDS set up; wireframes for Overview, Review, Library, Initiative |
| 1. MVP | 4–8 | fetch → extract (DeepSeek) → quote check → resolve → score; gold set started; runs locally | Overview, Review (desktop), Library, Initiative detail; local accounts |
| 2. Review loop | 9–12 | suggested labels; few-shot memory; active-learning queue; source and query yield | Review on mobile; Shortlist board; Digest page |
| 3. Self-improvement | 13–20 | bandit crawl budget; source and query proposals; pre-screen classifier; eval gate for prompts and model | System section: proposals inbox, sources and queries, eval results, cost |
| 4. Mature | 21+ | taxonomy evolution; weight fitting; coverage gaps; deep-dive briefs; outcome tracking | Insights: radar, coverage map, trends |

Start small: a good weekly queue from 100 well-chosen sources is worth more than a crawler of 10,000 sites.
The learning loops only work once there are labels to learn from.

## 12. To revisit later

1. Agency policy on DeepSeek before any wider or official use (§5.6).
2. Hosting and SSO if the team's use grows beyond the local machine.
3. Email digest and alerts.
4. Paid data sources, if pillar C coverage stays thin on free sources.
