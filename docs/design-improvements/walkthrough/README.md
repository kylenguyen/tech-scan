# Walkthrough of Tech Scan

## Repeat it

1. From the repo root, with the dependencies of `backend` and `frontend` installed:

   ```sh
   d=$(mktemp -d)
   node docs/design-improvements/walkthrough/seed.ts "$d/full"
   node docs/design-improvements/walkthrough/seed.ts "$d/empty" --empty
   (cd frontend && npx vite build --outDir "$d/dist")
   cd backend
   TECHSCAN_STATIC_DIR="$d/dist" TECHSCAN_DATA_DIR="$d/full" node src/cli.ts serve --no-scheduler --port 8791 &
   TECHSCAN_STATIC_DIR="$d/dist" TECHSCAN_DATA_DIR="$d/empty" node src/cli.ts serve --no-scheduler --port 8792
   ```

2. Open <http://127.0.0.1:8791/> and sign in as `reviewer` with the password `walkthrough-demo`. `viewer` has the same password
   and sees the same pages. Set the window size again after each reconnection of the browser tool, because the layout changes
   at 1024 px.
3. Port 8791 has the typical, heavy and awkward data: six weekly lists, 52 technologies (one with 50 publications) and 134
   sources (five failed, two quiet, one never read). This week's list has a very long title, a Japanese title, a missing
   date, missing limits, a news story traced to its original, and each kind of note. Port 8792 is a new installation with
   accounts only. To see a week without a list after a failed scan, use the third copy in [e2e.md](../e2e.md). Every publisher,
   publication and address is invented, so links to `.example` addresses don't open.

## Top tasks

### T1: Read this week's list and choose what to pass on

| Question | Answer | Source |
|---|---|---|
| Journey objective | Leadership hears about the few developments that matter this week, each backed by a source they can trust | Stated: proposal, "What we agreed" |
| How they know it is met | They have chosen the publications, can say in a sentence why each matters and how solid it is, and have each title and link ready to send | Inferred: proposal (entry and sharing rules), design.md |
| What triggered it | The weekly slot of 1 to 2 hours set aside for the scan | Stated: design.md, "Decisions" |
| What they know and have to hand | An IT background, and what leadership cares about. They have not seen this week's list, and don't know how the score is made | Inferred: design.md, project notes |
| What worries them | Passing on something overstated, unproven or already known, and missing something important | Inferred: proposal ("claims need a second source"), design.md ("Check") |
| What they do next, outside the app | Send the chosen links with a line on each, by email or chat | Stated: design.md, "the reader decides, outside the system, what to share" |

| Step | Objective | Did, and what happened | Needed, and where I got it | Closer? |
|---|---|---|---|---|
| T1.1 | Get to this week's list | Signed in. The list opened at once | Username and password, from memory | Yes |
| T1.2 | See what came in this week, to decide where to spend my time | All ten titles are in view with stage, field and score, and entry 1 is open beside them. Three say "Read with care", without saying why | Nothing | Yes |
| T1.3 | Narrow ten down to the two or three worth passing on | Opened the other nine, one click each. Publisher, type of source, date and main limit are only in the open entry, so I went back to some to compare. Nothing shows which I have opened | Who published each one, and my favourites (1, 4 and 5), from memory | Partly |
| T1.4 | Know why an entry scored 76 and another 58, in case I am asked | Opened "What the score and stages mean" under the entry. It explains the scale. The three bars (4, 3, 4) don't add up to 76, because the 10 points for the source are only in the explanation | The weights 8, 6 and 4, worked out from "40, 30 and 20 points" | Partly |
| T1.5 | Make sure I am not repeating last week | Chose 21 Dec 2026 under Week. Eight entries, no repeats | The titles on this week's list, from memory | Yes |
| T1.6 | Check how far the fall sensor has come before I recommend it | The entry gives both stages: Trial in this publication, Prototype for the technology. Followed the technology. Its page repeats Prototype, above a checked trial in 40 flats, and doesn't say when or on what the stage was set | Which of the two to quote: a guess | Partly |
| T1.7 | Get the title, link and a sentence for each of my three picks into an email | Pressed "Copy for email" on each and pasted it. Title, publisher, date, address, what is new, limit and any warning came along. "Copied" goes away after a few seconds, and the list doesn't show what I have copied | Which of the three I had done, from the draft | Yes |

- Task finished? Yes. Three picks were in a draft after three copies, with no retyping.
- Objective met? Partly. Each pick has a source, a sentence and a limit. I could not say whether the fall sensor is at trial or prototype stage, and comparing ten entries relied on my memory.

The four questions: nothing can be lost, but after choosing entries the browser's Back button leaves the list for the page before it. I had to remember who published what, and my picks. There is no faster way to step through the entries: arrow keys do nothing, and by keyboard "Copy for email" for entry 2 is 10 Tab presses away. Help on scores and stages is under each entry; "Read with care" is explained only once the entry is open.

### T2: Find out where one technology stands before a discussion

| Question | Answer | Source |
|---|---|---|
| Journey objective | Go into a planning discussion able to say how far a technology has come and what has moved lately | Inferred: proposal ("choose trials, inform long-term plans"), navigation |
| How they know it is met | They can name its stage, the two or three latest developments, and which of these were checked | Inferred: proposal ("What each entry shows"), design.md |
| What triggered it | A colleague asks about post-quantum cryptography, or wants to know which technologies could suit MSF | Inferred: proposal ("Purpose"), the MSF label |
| What they know and have to hand | The everyday name of the technology, such as "post-quantum encryption". Not the exact name the app uses, nor its field | Not confident: an assumption about how colleagues speak |
| What worries them | Quoting something out of date, or something the scan never checked | Inferred: design.md ("says which ones were not checked"), proposal |
| What they do next, outside the app | Speak in the meeting, or write a paragraph in a plan | Inferred: proposal ("Purpose"), design.md |

| Step | Objective | Did, and what happened | Needed, and where I got it | Closer? |
|---|---|---|---|---|
| T2.1 | Find post-quantum encryption | Opened Technologies: 52 rows, latest publication first, with a search box | Nothing | Yes |
| T2.2 | Get to it without knowing the app's name for it | Typed "post-quantum encryption". One row: Post-quantum cryptography | Nothing | Yes |
| T2.3 | Know how far it has come and the latest developments I can rely on | Opened it. The stage and both checked publications, each with its main limit, are in view without scrolling. 46 unchecked ones follow under their own heading | Nothing | Yes |
| T2.4 | Say what has moved lately | The page gives "Standard or rule" but not since when, what it rests on, or whether it has changed. The 46 unchecked publications run over 7,317 px with no filter and no grouping by date | Whether the stage is recent: a guess | No |
| T2.5 | Take the sentence, limit and link of one development into my notes | There is no copy action here. Followed "On the list of 28 Dec 2026", which opened the right entry, and copied it there | That the weekly list has a copy action, from memory | Partly |
| T2.6 | Look at the next technology in the same field | Chose Security and privacy, opened one, and followed "Back to technologies". The ten rows were still there | Nothing | Yes |

- Task finished? Yes. I found the technology, its stage and two checked developments in three steps.
- Objective met? Partly. I can name the stage, two developments and their limits. I can't say when it reached that stage or why.

The four questions: I could step back at any point. Nothing had to be typed again. Search is the faster way. The stages are explained on the page. Coming from the weekly list, the only link back is "Back to technologies", a page I had not been on.

### T3: Check that the scan is still reading its sources

| Question | Answer | Source |
|---|---|---|
| Journey objective | Trust that this week's list did not miss something because a source stopped working | Inferred: design.md ("those that failed first"), proposal ("What could still be missed") |
| How they know it is met | They know which sources are down, for how long, whether they matter, and what to do about them | Not confident: the docs say failures show on the dashboard, not what the reader does with them |
| What triggered it | The weekly list says that some feeds failed | Inferred: the plan's journey J2, design.md |
| What they know and have to hand | That the register is approved and reviewed each quarter. Not what an HTTP error means for the list | Inferred: design.md ("Each quarter, review all sources"), proposal |
| What worries them | A whole country or field dropping out without anyone noticing | Inferred: proposal ("covering the leading technology countries"), design.md |
| What they do next, outside the app | Have a source fixed or replaced in the register, or decide it can wait | Stated: design.md, "Changing what is scanned" |

| Step | Objective | Did, and what happened | Needed, and where I got it | Closer? |
|---|---|---|---|---|
| T3.1 | Know whether the scan worked | The sidebar says "Last scan 1 Jan 2027, 84 new publications, 5 sources failed" on every page. Followed the failed count | Nothing | Yes |
| T3.2 | See which failed, and why | Exactly five rows, each with its reason in plain words and whether waiting will help | Nothing | Yes |
| T3.3 | Know how long each has been down, and whether I need to act | Three of the five show a dash under "Last new item", and nothing says since when they have failed. For three, waiting won't help, but nothing says what will | Since when, and whom to tell: not available | No |
| T3.4 | Check that a whole country has not dropped out | Chose South Korea under Country: 12 sources, 1 failed, 11 working. For the other 12 countries I would have to choose each in turn | The number for each country, from memory | Partly |
| T3.5 | Check that one source I rely on is still read | From the failed list, typed "Northfield University", which published entry 1 this week. "0 of 134 sources. No source matches." Status was still set to Failed. Without it, the source is there and working | That an earlier choice still applied: a guess | No |

- Task finished? Yes. I know which five failed and why.
- Objective met? Partly. I can't tell how long they have been down or what the list lost, and a search told me that a working source doesn't exist.

The four questions: nothing here can be lost. I had to remember the count for each country. There is no view of all countries at once. The meaning of each status is above the first row.

## Coverage

| Check | Result | What happened, in one line |
|---|---|---|
| Task 1: Read this week's list and choose what to pass on, start to finish | Done | Finished in 7 steps |
| Task 2: Find out where one technology stands before a discussion, start to finish | Done | Finished in 6 steps, with the two checked developments known at step 3 |
| Task 3: Check that the scan is still reading its sources, start to finish | Done | Finished in 5 steps, 2 of which brought the user no closer |
| Objective met, checked apart from task finished | Done | Partly for all three |
| Fresh review of what would have helped | Done | A new agent saw only the cards, logs and screenshots, and wrote 8 ideas; 7 were used, and marking picks was dropped because marking was decided against |
| The four questions, answered for each task | Done | Under each log |
| Mistakes: empty form, bad value, Back, reload, double press | Done | Empty sign-in names each field; a wrong password keeps the username; reload and a double press cause no harm; Back from a chosen entry leaves the list at 1440 px, and returns to the titles at 375 px |
| Wording of every error seen | Done | "Something went wrong in Tech Scan. It was not caused by anything you did.", "Tech Scan cannot be reached. Check your connection.", "Your session has ended", "There is no list for that week.", "Tech Scan does not follow that technology.", "Invalid username or password": all plain, each with a way on. "No source matches" gives none |
| Undo, or check and correct, before paying, deleting or sending | Not applicable | The app is read only |
| Sign-in: paste a password or code | Done | Pasting works, and both fields are marked for password managers |
| Dragging: same job by clicks alone | Not applicable | Nothing can be dragged |
| Empty account | Done | The list says "No list yet. The first scan makes one."; Technologies and Sources say that nothing matches, though nothing was searched for |
| Heavy data | Done | 48 publications is 7,317 px and 134 sources is 8,499 px at 1440 px wide; search and filters shorten both pages except a technology's |
| Awkward data | Done | Long and Japanese titles wrap; a missing date, application or limit is stated; the longest title is cut to two lines in the list and whole in the entry |
| Slow loading | Done | "Loading..." and grey bars within a second on every page |
| Server error or offline | Done | A plain message and "Try again" in under a second, and it recovers |
| Each size: 375, 768, 1440 px | Done | Sources scrolls 17 px sideways at 768 px; nothing else does. Also looked at 1024, 1100, 1280 and 1366 px, where two scroll bars sit side by side on the list |
| Key screens at 320 px | Done | No sideways scrolling and no action lost |
| Dark mode, if the app has it | Not applicable | The app stays light when the device asks for dark |
| One task by keyboard alone | Done | Task 2 works, in 10 Tab presses |
| Shift+Tab back up a scrolled page: focus never covered | Done | Never covered on the list, a technology or Sources at 1440, 1280 and 375 px |
| A dialog, a menu and a set of tabs by keyboard | Not applicable | The app has none; its navigation is plain links and the explanations are open-and-close sections, which work with Enter |
| Inspector on each key screen and every form | Done | Five screens at up to four widths: no text below AA contrast, no weak outlines, no unnamed controls; 8 text sizes on the weekly list at 1440 px, 4 on the others; names in the phone lists are 19 px high |
| Layout shift after a fresh load, normal and slow | Done | 0.009 or less on every screen |
| Text at 200% on one key screen | Done | The weekly list at the width that 200% gives on a 1440 px screen: nothing cut off or overlapping |
| Every screenshot opened and looked at | Done | Singly or side by side |
