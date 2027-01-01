# Tech Scan: design improvement PRD

- Status: Approved
- Checked: commit `48fb8c6`, light mode, at 320, 375, 768, 1024, 1280, 1366 and 1440 px wide, in Chromium driven by Playwright, with made-up data. To repeat it, see [walkthrough](walkthrough/README.md).

## Problem

All three top tasks can now be finished, and slow pages, errors and ended sessions are handled well. What is left costs
the reviewer confidence: a search can say that a working source doesn't exist, the list doesn't show what kind of source
stands behind each entry, and a technology's page doesn't say what has moved lately.

## Goals and success measures

| Id | Goal | Measure | Today | Target |
|---|---|---|---|---|
| G1 | The reviewer can compare the week's entries without holding them in memory | Entries to open to learn the type of source of all ten and the reason for each warning (T1); titles in full view at 1366 × 768 | 10 entries; 8 of 10 titles | 0 entries; 10 of 10 titles |
| G2 | The reviewer leaves a technology's page with what they need for a discussion | Step at which a checked development, its limit and its link are in their notes (T2) | Step 5, by way of the weekly list | Step 3, on the technology's page |
| G3 | The reviewer can trust what the app says about its sources | Steps that bring them no closer (T3) | 2 of 5 | 1, or 0 with idea I1 |
| G5 | Every screen looks and works like the others at every width | Sideways scroll of Sources at 768 px; text sizes on the weekly list; one-tap ways from an entry back to the titles on a phone | 17 px; 8; none | 0 px; at most 6; 1 |

## Non-goals

- Marking, approving, sharing or tracking entries in the app. You decided that sharing is settled outside it.
- Any change to how publications are found, scored, checked or ordered.
- A new look. The sidebar, reading pane and palette stay.
- Dark mode, email and new accounts or roles.

## Users and top tasks

- Main user: the reviewer on the MSF technology team, with an IT background, for 1 to 2 hours a week. Assumed to be mostly at a desk.

| Id | Top task | What the user wants from it |
|---|---|---|
| T1 | Read this week's list and choose what to pass on | Leadership hears about the few developments that matter, each backed by a source they can trust |
| T2 | Find out where one technology stands before a discussion | To say how far it has come and what has moved lately |
| T3 | Check that the scan is still reading its sources | To trust that the list did not miss something because a source stopped working |

## Current experience

| Task | Finished? | Objective met? | Steps | Where it goes wrong |
|---|---|---|---|---|
| T1. Choose what to pass on | Yes | Partly | 7 | Comparing ten entries relies on memory, and the score's parts don't add up on screen |
| T2. See where a technology stands | Yes | Partly | 6 | No word on what moved lately, and nothing can be copied from the page |
| T3. Check the sources | Yes | Partly | 5 | A search from the failed list hides working sources, and nothing says how long a source has been down |

## Design direction

Keep the present look: a dark teal sidebar, a dense list beside one calm reading pane, and white everywhere else. This
round removes doubt. Every row says enough to decide whether to open it, and every dead end says why. No new motion.

- **Linear:** a compact row that carries the deciding facts, for the weekly list.
- **Stripe:** choices in force are visible and can be cleared in one action, for Technologies and Sources.
- **GOV.UK:** an empty result says why it is empty and what to do next.

Colours stay as they are: teal `#00607A` leads, with `#2B7B91` and `#00415A` in support; orange `#F78B1F` for rules and chart highlights; `#B34505` for accent text; `#EAF3F5` for tiles and callouts. The app's own near-black `#1A1A1A` stays for body text, as do its greys and its red, green and orange for status.

Must not change: all ten titles in view at 1440 × 900 beside the open entry; an address for each entry and week that survives a reload; "Copy for email" and what it copies; warnings before "What is new"; "None found on its page"; checked publications first; plain reasons for failed sources; the messages for slow pages, errors, an ended session and a week without a list; one list a week in score order, with the MSF link kept apart from it.

## Requirements

| Id | Area | Goal | Impact | Size | Needs first | Status |
|---|---|---|---|---|---|---|
| A8 | Searches that find nothing | G3 | High | S | - | Approved |
| A9 | Comparing the week's entries | G1 | Medium | M | - | Approved |
| A10 | Using what a technology's page says | G2 | Medium | S | - | Approved |
| A11 | Reading on a phone or tablet | G5 | Medium | M | - | Proposed |
| A12 | Loose ends in the visual system | G5 | Low | S | A9, A11 | Proposed |
| A13 | Sources working in each country | G3 | Medium | S | - | Approved |

### A8. Searches that find nothing

**Problem:** following "5 sources failed" and then searching for Northfield University, which published this week's first entry, gives "0 of 134 sources. No source matches." The source is there and working, but the Status choice from the link still applies (Seen twice, from a fresh sign-in: [screenshot](walkthrough/T3.5-stale-filter-1440.png); differs from Nielsen 9). Technologies does the same: "post-quantum" with the field Quantum finds nothing, because the app files it under Security and privacy (Seen: [screenshot](walkthrough/T2.2-field-and-search-1440.png)).

| Id | Requirement | Priority |
|---|---|---|
| A8.1 | When a search finds nothing only because of another choice, the page says so, says how many match without it, and shows them in one action | Must |
| A8.2 | All choices on Technologies and Sources can be cleared in one action | Should |
| A8.3 | Before the first scan, Technologies and Sources say that there is nothing yet, not that nothing matches | Could |

**Acceptance criteria**

- A8.1: follow the failed count and type "Northfield University": the page says that one source with another status matches, and one click shows it as Working. "Post-quantum" with the field Quantum leads to Post-quantum cryptography in the same way.
- A8.2: with a search, a status and a country chosen, one action brings back all 134 sources.
- A8.3: on a new installation, neither page says "No technology matches" or "No source matches".

### A9. Comparing the week's entries

**Problem:** the list marks three entries "Read with care" without saying why, and doesn't show the type of source, so a journal and state media look alike until each is opened (Seen: [screenshot](walkthrough/T1.3-entry7-1440.png)). The bars under a score show 3, 4 and 4 beside a total of 74, and leave out the 10 points for the source, so the score can't be explained from them (Seen: [screenshot](walkthrough/T1.4-help-1440.png)). On a laptop the last titles are out of view, and two scroll bars sit side by side (Measured: 8 of 10 titles at 1366 × 768, 7 at 1280 × 720; [screenshot](walkthrough/list-typical-1280.png)). By keyboard, "Copy for email" is 10 Tab presses from entry 2 in the list (Measured).

| Id | Requirement | Priority |
|---|---|---|
| A9.1 | Each row of the list shows the type of source, and a row with a warning gives the reason in place of "Read with care" | Must |
| A9.2 | The points for advance, movement, reach and the source are shown and add up to the score | Should |
| A9.3 | On a laptop, all ten titles are in view, and the list and the open entry can't be mistaken for one scrolling area | Should |
| A9.4 | By keyboard, the reviewer can go to the next or previous entry, and from a chosen row to its entry, in one key press each | Could |

**Acceptance criteria**

- A9.1: without opening an entry, a first-time reader can say which of the ten come from state media, a company or a peer-reviewed journal, and for which one only the abstract was read. All ten rows still fit at 1440 × 900.
- A9.2: for entry 1, the four numbers shown add up to 76 with no multiplying.
- A9.3: at 1366 × 768 with ten entries, all ten titles are in view, and no two scroll bars are side by side.
- A9.4: starting on entry 1 and using only the keyboard, entry 2 is open after one key press and its text has focus after one more.

### A10. Using what a technology's page says

**Problem:** the page shows the checked developments well, but none can be copied there. The way to take one into notes is to follow "On the list of 28 Dec 2026" and use the button on another page (Seen at T2.5: [screenshot](walkthrough/T2.3-technology-1440.png)). Below them, 46 unchecked publications run on with no grouping, so what has moved lately can't be told (Measured: 7,317 px, 8 screens). Someone who came from the weekly list is offered only "Back to technologies", a page they had not been on (Seen: [screenshot](walkthrough/T1.6-technology-1440.png)).

| Id | Requirement | Priority |
|---|---|---|
| A10.1 | A checked publication can be copied on the technology's page, with the same text as on the weekly list (Suggested, T2.5) | Should |
| A10.2 | Unchecked publications are grouped by month with a count for each, and older months stay closed until asked for (Suggested, T2.4) | Should |
| A10.3 | The link back at the top leads to where the reviewer came from: the weekly list at the same entry, or Technologies with the same choices | Should |

**Acceptance criteria**

- A10.1: copying the national plan from either page gives the same text, address included.
- A10.2: on opening Post-quantum cryptography, the number of publications this month and last can be read without counting, and the page is at most 3 screens at 1440 × 900.
- A10.3: open the fall sensor's technology from the weekly list and follow the link back: the fall sensor entry is open.

### A11. Reading on a phone or tablet

**Problem:** at 375 px the ten entries run on for 12,089 px, 15 screens, and nothing in an entry leads back to the titles or on to the next one (Measured: [screenshot](walkthrough/list-entry8-375.png)). The names to tap in Technologies and Sources are 19 px high (Measured; the target here is 44 px). At 768 px, Sources scrolls 17 px sideways, and its top bar ends short of the edge (Measured: [screenshot](walkthrough/sources-scrolled-768.png); WCAG 1.4.10 allows this only for a table in its own box).

| Id | Requirement | Priority |
|---|---|---|
| A11.1 | From any entry on a phone, the titles are one tap away | Must |
| A11.2 | At every width from 320 px up, no page scrolls sideways | Must |
| A11.3 | On a touch screen, each technology and source can be tapped in an area at least 44 px high | Should |

**Acceptance criteria**

- A11.1: at 375 px, open entry 8, go back to the titles in one tap, and open entry 9.
- A11.2: between 320 and 1440 px, Sources, Technologies, a technology and the weekly list don't move sideways.
- A11.3: at 375 px, tapping 20 px above or below the middle of a technology's name opens that technology.

### A12. Loose ends in the visual system

**Problem:** links are underlined in the reading pane and on a technology's page, but technology and source names in the tables are only bold and teal (Seen: [screenshot](walkthrough/T2.1-technologies-1440.png)). The weekly list uses 8 text sizes at 1440 px, five of them from 14 to 18 px, while the other pages use 4 (Measured). A dash stands for "nothing new yet" and for "no note" on Sources (Seen: [screenshot](walkthrough/T3.3-failed-1440.png)).

| Id | Requirement | Priority |
|---|---|---|
| A12.1 | Every link to a page can be told from plain text without colour or hovering, in tables as elsewhere | Should |
| A12.2 | The weekly list uses at most 6 text sizes, the same ones as the other pages where the role is the same | Could |
| A12.3 | A source that has never given a new item says so in words, and an empty note is left blank | Could |

**Acceptance criteria**

- A12.1: on a grey-scale screenshot of Technologies and Sources, a first-time reader can point to the links.
- A12.2: a count of text sizes on the weekly list at 1440 px gives 6 or fewer.
- A12.3: no cell on Sources holds only a dash, and Ashdown Polytechnic says that nothing has been read from it yet.

### A13. Sources working in each country

**Problem:** the reviewer's worry is that a whole country drops out of the scan unnoticed, but Sources shows one country at a time. Choosing South Korea gave 12 sources, 11 working and 1 failed; the other 12 countries each had to be chosen in turn and their numbers remembered (Seen at T3.4). The weekly list gives only the total that failed.

| Id | Requirement | Priority |
|---|---|---|
| A13.1 | Sources shows, for every country at once, how many of its sources work out of how many it has, with the weakest country first | Must |
| A13.2 | The weekly list names any country with no working source, and says nothing about countries when there is none | Should |
| A13.3 | From a country's numbers, the reviewer can reach that country's sources in one action | Should |

**Acceptance criteria**

- A13.1: on opening Sources, without choosing a country, the reviewer can read that South Korea has 11 of 12 sources working, and all 13 countries are listed with the lowest share working first.
- A13.2: with every source of one country failed, the weekly list names that country; with at least one working in each, no such message shows.
- A13.3: one action on South Korea's numbers shows its 12 sources, whatever status or search was chosen before.

## Ideas to consider

New capabilities that would have helped in the walkthrough. The need was seen at the step named; the remedy is untested.

| Id | Idea | Step | Objective it serves | What the app would need | Status |
|---|---|---|---|---|---|
| I1 | Each failed source says since when it has failed, how much it usually brings in, and what to do next, such as "Needs replacing in the register" | T3.3 | Trust that the list did not miss something because a source stopped working | A record of each scan's result for each source, which it doesn't keep today | Proposed |
| I2 | Sources shows how many sources work in each country, weakest first, and the weekly list says whether any country has dropped out | T3.4 | Trust that the list did not miss something because a source stopped working | The country and status of each source, which it has. Written up as A13 | Approved |
| I3 | A technology's page says since when it has been at its stage and on what evidence, and points out a checked publication that is further along, such as "A trial was published on 31 Dec 2026" | T2.4 | To say how far a technology has come and what has moved lately | The stage of each checked publication, which it has, and the date and basis of the technology's stage, which would have to be recorded from now on | Proposed |

## Release order

A8 first, because it is small and removes the one place where the app misleads. Then A9 and A10, which save time every
week. A11 and A12 last; A12 follows the areas that change the same rows. A13 (from idea I2) needs no new data and changes the
same page as A8, so it can go with it.

## Assumptions, risks and open questions

- T2's objective is inferred from the proposal's purposes (choosing trials, long-term plans). T3's is inferred from the design notes.
- Not confident: what the reader should do about a failed source. The docs say only that failures are shown. I1 depends on it.
- Not confident: how often the app is opened on a phone or tablet. Nothing states it. The rank of A11 depends on it.
- Not confident: that a laptop is a usual screen for the reviewer. A9.3 depends on it.
- A9.1 and A9.3 pull against each other: more on each row, and every row in view. If both can't be met at 1366 × 768, A9.1 comes first.
- Choosing entries on a wide screen leaves nothing for the browser's Back button to return to, so Back leaves the list. It looks deliberate and blocked no task, so it is not a requirement.
- Marking picks in the app would have helped at T1.3, but it was left out because you decided against marking.
- The data is made up. The share of unchecked publications and failed sources will differ in real use, so the length of a technology's page is an estimate.
- These checks find some accessibility faults, not all. They don't show that the app meets WCAG.
- Areas start at A8 because the finished plan in this folder uses A1 to A7.

## Not checked

- None.
