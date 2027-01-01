# Tech Scan: design improvement PRD

- Status: A1 to A7 done and live since 2 Jan 2027; the ideas are still proposed
- Checked: commit `b462aa0`, light mode, at 320, 375, 768 and 1440 px wide, in Chromium driven by Playwright, with made-up data. To repeat it, see [walkthrough](walkthrough/README.md).

## Problem

The weekly list holds what the reviewer needs, but it takes a long read to find it, and copying an entry into an email
loses its link. A technology's page buries the few checked publications among unchecked ones. The Sources page says that
something failed, but not for how long or whether it matters. When a page is slow or the session has ended, the
reviewer gets a blank page or a dead end.

## Goals and success measures

| Id | Goal | Measure | Today | Target |
|---|---|---|---|---|
| G1 | The reviewer sees the whole week at once, and passes on picks with their links | Entries visible when the list opens at 1440 × 900; copies needed to pass on three picks (T1) | 2 of 10; 6 copies | 10 of 10; 3 copies |
| G2 | The reviewer can quickly say where a technology stands | Step at which the two latest checked developments and their limits are known; guesses on the way (T2) | Step 5, for one of the two; 4 guesses | Step 3, for both; at most 1 guess |
| G3 | The reviewer knows whether the list can be trusted this week | Steps that bring them no closer (T3) | 3 of 4 | 0 |
| G4 | Nobody meets a blank page, a dead end or hidden focus | Of five situations (slow page, server error, ended session, unknown week, "Skip to content" by keyboard), how many show what is happening and a way on | 0 of 5 | 5 of 5 |

## Non-goals

- Marking, approving, sharing or tracking entries in the app. You decided that sharing is settled outside it.
- Any change to how publications are found, scored, checked or ordered.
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
| T1. Choose what to pass on | With difficulty | Partly | 7 | No overview, scores not explained, and copying loses the link |
| T2. See where a technology stands | With difficulty | Partly | 6 | No search, and 2 checked publications among 48 |
| T3. Check the sources | With difficulty | No | 4 | Two different failure counts, raw error text, and no way to look at one country |

## Design direction

Dense, calm and read in order: the title and how far to trust it first, then what is new, then the scores. Space and
weight do the work of boxes. One typeface, at most 6 text sizes. Motion only where it explains a change, 150 to 250 ms.

- **Linear:** a compact list that can be scanned in one look, for the weekly list and technologies.
- **Stripe:** status in words beside each name, with the detail one step away, for sources.
- **GOV.UK:** plain words that say what happened and what to do, for errors and explanations.

Colours, replacing the app's current ones: teal `#00607A` leads, with `#2B7B91` and `#00415A` in support; orange `#F78B1F` for rules and chart highlights; `#B34505` for accent text; `#EAF3F5` for tiles and callouts. Suggested additions: `#595959` for secondary text, `#7A8C93` for field borders, `#D5E0E4` for dividers, `#B0123B` for errors and failed sources (7.01:1 on white), `#1E7A4F` for working ones (5.31:1).

Must not change: one list a week in score order; the publisher's own title as the link to the original; "What is new", "Application" and "Main limit"; English under a foreign title; "Found through"; the MSF link kept apart from the ranking; failed sources first; an address for each week that can be reloaded; the Singapore Government Design System as the base.

## Requirements

| Id | Area | Goal | Impact | Size | Needs first | Status |
|---|---|---|---|---|---|---|
| A1 | One visual system | G1, G3 | Medium | L | - | Done |
| A2 | Reading the weekly list | G1 | High | S | A1 | Done |
| A3 | Passing a publication on | G1 | High | S | - | Done |
| A4 | Finding where a technology stands | G2 | High | M | A1 | Done |
| A5 | Knowing whether the sources work | G3 | High | S | A1 | Done |
| A6 | Phone and keyboard | G3, G4 | High | M | A1 | Done |
| A7 | Waiting, errors and moving around | G4 | High | M | - | Done |

### A1. One visual system

**Problem:** titles are black links on the weekly list and bright blue links on a technology's page, while the menu and buttons are purple, so there are three link colours and none belongs to the product (Measured: `#1A1A1A`, `#0000EE` and `#6B4FEB`; [list](walkthrough/T1.2-list-1440.png), [technology](walkthrough/T2.4-publications-1440.png)). "Failed" and "Working" look the same apart from the word (Seen: [sources](walkthrough/T3.2-sources-1440.png)).

| Id | Requirement | Priority |
|---|---|---|
| A1.1 | Every screen uses the colours above, each for one purpose | Must |
| A1.2 | Links look the same on every screen and can be told from plain text without colour | Must |
| A1.3 | A source's status can be told at a glance by an icon and colour as well as the word | Should |
| A1.4 | The header lines up with the page content, and the account shows its name and role without repeating a word | Could |

**Acceptance criteria**

- A1.1: no purple or `#0000EE` blue is left on any of the five screens, and no text is below 4.5:1, or 3:1 when large.
- A1.2: a publication title, a technology name and a source name have the same link colour and an underline.
- A1.3: on a grey-scale screenshot of Sources, failed, quiet and working rows can still be told apart without reading the word.
- A1.4: at 1440 px the product name and the page heading start at the same left edge, and an account named "reviewer" does not read "reviewer reviewer".

### A2. Reading the weekly list

**Problem:** two of ten entries fit on the first screen, and the list runs to 3.9 screens of entries that look alike (Measured: 3,468 px; [screenshot](walkthrough/T1.2-list-1440.png)). Warnings such as "Company announcement" come last, a missing limit or date is left out without a word, and the scores are explained only by a line under the last entry that doesn't say what they mean (Seen: [screenshot](walkthrough/T1.4-list-end-1440.png); differs from Nielsen 10). When this week's list has not been made, last week's opens with only "The last scan failed. Check the server log." (Seen: [screenshot](walkthrough/list-nothisweek-1440.png)).

| Id | Requirement | Priority |
|---|---|---|
| A2.1 | The reviewer sees every title of the week at once, with its stage and score, and can go from there to any entry | Must |
| A2.2 | Warnings about a source or a partly read page stand beside the publisher, before the summary | Must |
| A2.3 | The meaning of the score, its three parts and the stages can be read from any entry, without leaving it | Must |
| A2.4 | An entry with no application, main limit or date says that none was found | Should |
| A2.5 | When this week has no list yet, the page says so, says why, and says which week is shown instead | Should |

**Acceptance criteria**

- A2.1: with ten entries at 1440 × 900, all ten titles are visible without scrolling, and each leads to its full entry.
- A2.2: reading from the top of an entry, "State media. Performance claims need a second source" comes before "What is new".
- A2.3: from entry 1, a first-time reader finds what "Movement 3" means in one action and is still at entry 1.
- A2.4: an entry without a main limit shows a line saying that none was found on its page.
- A2.5: with last week's list as the newest, the page names both weeks and doesn't mention a server log.

### A3. Passing a publication on

**Problem:** copying an entry gives its text without its address, and a title can't be selected on its own because it is a link, so each pick takes two copies and some retyping (Seen: [screenshot](walkthrough/T1.7-copy-1440.png); Measured: 6 copies for three picks).

| Id | Requirement | Priority |
|---|---|---|
| A3.1 | When the reviewer copies an entry, its web address comes with it | Must |
| A3.2 | One action on an entry copies its title, publisher, date, address, what is new, main limit and any warning, and says that it worked (Suggested, T1.7) | Should |

**Acceptance criteria**

- A3.1: an entry copied and pasted into a plain-text email includes the address of the original publication.
- A3.2: three picks reach an email in three copies with no retyping, on a desktop and on a phone, and nothing about them is kept in the app.

### A4. Finding where a technology stands

**Problem:** 52 technologies have no search or sorting, and looking for "post-quantum encryption" finds nothing because the app says "cryptography" (Seen: [screenshot](walkthrough/T2.1-technologies-1440.png)). On its page 46 of 48 publications are unchecked, over 11 screens, and the two checked ones have no mark of their own (Measured: 9,877 px; [screenshot](walkthrough/T2.4-publications-1440.png)). The fall sensor is "Trial" on the list and "Prototype" on its technology's page, with no word on why (Seen: [screenshot](walkthrough/T1.6-technology-1440.png)).

| Id | Requirement | Priority |
|---|---|---|
| A4.1 | The reviewer finds a technology by typing part of its name or of its description | Must |
| A4.2 | Checked publications come first on a technology's page, marked as checked, with their main limit. Unchecked ones follow under their own heading, which says what that means | Must |
| A4.3 | A publication's stage and the technology's overall stage are named so that they can't be mistaken for each other | Must |
| A4.4 | The field or search chosen is still there on return from a technology, and the count matches what is shown | Should |

**Acceptance criteria**

- A4.1: typing "post-quantum encryption" shows Post-quantum cryptography.
- A4.2: at 1440 × 900, both checked publications about post-quantum cryptography and their limits are visible without scrolling.
- A4.3: a first-time reader can say, from the list and from the technology's page, which stage is the fall sensor study's and which is the technology's.
- A4.4: choose Security and privacy, open a technology, and follow the link back: ten rows, and a count of ten.

### A5. Knowing whether the sources work

**Problem:** the weekly list says "7 failed" and the page it leads to says "5 failed", because one counts feeds and the other sources (Seen: [screenshot](walkthrough/T3.2-sources-1440.png)). Reasons read "HTTP 403 for https://…" or "fetch failed". To check one country the reviewer scrolls through 134 rows, and "Failed" and "Quiet" are explained below the last one (Measured: 8,755 px).

| Id | Requirement | Priority |
|---|---|---|
| A5.1 | The weekly list and Sources give the same number of failed sources | Must |
| A5.2 | Each failed source says in plain words what happened and whether waiting is likely to help. The technical text is still there for whoever fixes it | Must |
| A5.3 | The reviewer can show only the sources of one status or one country, or find one by name | Must |
| A5.4 | What each status means can be read before the first row | Should |

**Acceptance criteria**

- A5.1: following the failed count on the weekly list leads to exactly that many failed sources.
- A5.2: someone without an IT background can say, for each of the five failed sources, whether the site refused, didn't answer or forbids automated reading.
- A5.3: choosing South Korea shows its 12 sources and how many are working.
- A5.4: at 1440 × 900, the meanings of Failed and Quiet are visible when Sources opens.

### A6. Phone and keyboard

**Problem:** on a phone, Sources opens without its Status column and Technologies without its Stage column, and nothing hints at more to the right (Measured: Status starts at 412 px on a 375 px screen; [sources](walkthrough/sources-typical-375.png), [technologies](walkthrough/techs-typical-375.png)). By keyboard, "Skip to content" appears behind the top bar at every width, and the phone menu hides the focused title (Seen: [desktop](walkthrough/kb-skip-1440.png), [phone](walkthrough/kb-covered-375.png); WCAG 2.4.11). The menu stays open on Escape (Seen: [screenshot](walkthrough/menu-escape-375.png)).

| Id | Requirement | Priority |
|---|---|---|
| A6.1 | On a phone, each source shows its status and each technology its stage beside the name, without scrolling sideways | Must |
| A6.2 | The focused item is always fully in view, "Skip to content" included | Must |
| A6.3 | Escape closes the phone menu and returns to its button | Should |
| A6.4 | Each page has its own title in the browser tab; today all say "Tech Scan" (Seen; WCAG 2.4.2) | Should |

**Acceptance criteria**

- A6.1: at 375 and 320 px, the five failed sources can be told from the working ones without a sideways swipe.
- A6.2: Tab to the end of a long technology page and Shift+Tab back at 375 and 1440 px: the focused item is never covered.
- A6.3: open the menu by keyboard and press Escape: the menu closes, and focus is on its button.
- A6.4: with the weekly list, a technology and Sources open in three tabs, each can be found by its tab title.

### A7. Waiting, errors and moving around

**Problem:** while a page loads, nothing shows under its heading (Seen: [screenshot](walkthrough/list-slow-1440.png)). A server error leaves that blank for 7.4 seconds, then says "Internal Server Error" with no way to try again (Measured: [screenshot](walkthrough/list-error-1440.png); differs from GOV.UK error message). When the session has ended, the page says "Not signed in" beside the user's name, with no way to sign in (Seen: [screenshot](walkthrough/session-expired-1440.png)). A page already visited opens partway down, where the last page was left (Measured: 2,000 px down; [phone](walkthrough/scroll-kept-375.png), [desktop](walkthrough/T2.5-list-from-technology-1440.png)).

| Id | Requirement | Priority |
|---|---|---|
| A7.1 | A page that is still loading looks like it is loading | Must |
| A7.2 | A page that can't be shown says what happened in plain words and offers a way on: try again, or the newest list | Must |
| A7.3 | When the session has ended, the reviewer is asked to sign in, and then returns to the page they wanted | Must |
| A7.4 | A page opens at its top, or at the entry the link was about. The browser's Back button still returns to where they were | Must |
| A7.5 | Signing in with an empty field names that field | Should |

**Acceptance criteria**

- A7.1: with every response delayed by 3 seconds, each page shows a visible sign of loading within 1 second.
- A7.2: with the server stopped, no page shows "Internal Server Error" or "Failed to fetch", and one action tries again. An unknown week offers the newest list.
- A7.3: end the session, open a technology and sign in: that technology opens.
- A7.4: following "On the list of 21 Dec 2026" shows the entry it was about, and choosing Weekly list from far down another page opens it at the top.
- A7.5: signing in with nothing filled in says "Enter your username" and "Enter your password", not "Invalid username or password".

## Ideas to consider

New capabilities that would have helped in the walkthrough. The need was seen at the step named; the remedy is untested.

| Id | Idea | Step | Objective it serves | What the app would need | Status |
|---|---|---|---|---|---|
| I1 | Each failed source says since when it has failed, how much it usually publishes, and a next step such as "find another feed" | T3.3 | Trust that the list did not miss something because a source stopped working | A record of each scan's result for each source, which it doesn't keep today | Proposed |
| I2 | A summary on Sources shows how many sources work in each country, weakest first, and the weekly list says whether any country has dropped out | T3.4 | Trust that the list did not miss something because a source stopped working | The country and status of each source, which it has | Proposed |
| I3 | A technology's page says what its stage rests on, and points out a checked publication that is further along, such as "A trial was published on 30 Dec 2026" | T1.6 | To say how far a technology has come and what has moved lately | The stage of each checked publication, which it has, and the date the technology's stage was set | Proposed |

## Release order

A1, A2, A3 and A7 first: they improve the weekly read and remove the dead ends, and A1 comes before the areas that restyle a screen. A4 and A5 follow, then A6, whose phone layouts depend on both.

## Assumptions, risks and open questions

- T2's objective is inferred from the proposal's purposes (choosing trials, long-term plans). T3's is inferred from the design notes.
- Not confident: what the reader should do about a failed source. The docs say only that failures are shown. A5 and I1 depend on it.
- Not confident: that colleagues use other names than the app does, such as "post-quantum encryption". A4.1 depends on it.
- Not confident: how often the app is opened on a phone. It has a phone menu, but nothing states the use. The rank of A6 depends on it.
- The teal and orange palette replaces the purple of the Singapore Government Design System. If the dashboard has to look like a government service, tell us before A1 starts.
- Marking picks in the app would have helped at T1.3, but it was left out because you decided against marking.
- The data is made up. The share of unchecked publications and failed sources will differ in real use, so how long A4's and A5's pages get is an estimate.
- Showing all ten titles first adds a step for anyone who reads the list from top to bottom. The full entries should stay on the same page.
- These checks find some accessibility faults, not all. They don't show that the app meets WCAG.

## Not checked

- None.
