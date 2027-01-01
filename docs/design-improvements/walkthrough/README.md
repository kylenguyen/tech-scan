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

2. Open <http://127.0.0.1:8791/> and sign in as `reviewer` with the password `walkthrough-demo`. `viewer` has the same password.
3. Port 8791 has the typical, heavy and awkward data: six weekly lists, 52 technologies (one with 50 publications) and 134
   sources (five failed, two quiet, one never read). This week's list has a very long title, a Japanese title, a missing
   date, missing limits, a news story traced to its original, and each kind of note. Port 8792 is a new installation with
   accounts only. Every publisher, publication and address is invented, so links to `.example` addresses don't open.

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
| T1.2 | See what came in this week, to decide where to spend my time | The newest week was already chosen. Two of ten entries fitted on the screen, so there was no overview | Nothing | Partly |
| T1.3 | Narrow ten down to the two or three worth passing on | Read all ten over 3,468 px, 3.9 screens. Every entry looks the same. Warnings such as "State media" and "Only the abstract or summary could be read" come last, after the score. Two entries have no main limit and nothing says why. Nothing holds the ones I liked | The numbers of my favourites (1, 4 and 5), from memory | Partly |
| T1.4 | Know why an entry scored 76 and another 58, in case I am asked | Looked for the meaning of "Movement 3". The only help is one line under the last entry, which gives the scale but not the meaning | What advance, movement and reach measure: a guess | No |
| T1.5 | Make sure I am not repeating last week | Chose 21 Dec 2026 under Week. Eight entries, no repeats | The titles on this week's list, from memory | Yes |
| T1.6 | Check how far the fall sensor has come before I recommend it | Followed "Contactless sensing by radio waves", marked Trial on the list. Its page says "Stage: Prototype" | Which of the two stages is right: a guess | No |
| T1.7 | Get the title, link and a sentence for each of my three picks into an email | Dragged over entry 4 and copied it. The text came out without the link. Dragging over the title alone selects nothing, because it is a link. Did it in two copies for each pick: the text, then the address from the link's right-click menu | The address, from the browser's menu, three times | No |

- Task finished? With difficulty. I read the list, chose three and had them in a draft, after six copies and rebuilding the text by hand.
- Objective met? Partly. Each pick has a source and a sentence, but I could not say what its score means, and the app gave two answers on how far one of them has come.

The four questions: I could step back at any point, and the browser's Back button returned to the same place. I had to remember my picks and copy each in parts. There is no faster way for someone who does this weekly. Help on the scores was at the end of the page, not where I looked.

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
| T2.1 | Find post-quantum encryption | Opened Technologies: 52 rows in order of latest publication, with no search and no sorting. My browser's own search for "post-quantum encryption" found nothing. The row is 29th, on the second screen | That the app calls it "Post-quantum cryptography": a guess | Partly |
| T2.2 | Shorten the list | Chose "Security and privacy" under Field. Ten rows, and the count still said "52 followed" | Which field it belongs to: a guess between that and Quantum | Yes |
| T2.3 | See how far it has come | Opened it. The page gives "Stage: Standard or rule" and a one-line description, but not when the stage was set or what it rests on | What "Standard or rule" means for us: a guess | Partly |
| T2.4 | Find the two or three latest developments I can rely on | 48 publications over 9,877 px, 11 screens. 46 say "Not checked against its page" in grey, the two checked ones have no mark of their own, and both kinds look the same | That a link to a weekly list means "checked": a guess | Partly |
| T2.5 | Read the limit of one of the checked ones | Followed "On the list of 21 Dec 2026". The list opened partway down, at entry 4. The one I wanted was entry 3, above the screen | The title, from memory | Partly |
| T2.6 | Look at the next technology in the same field | Went back and followed "All technologies". The Field choice was gone | The field again, from memory | No |

- Task finished? With difficulty. I found the technology, its stage and two checked developments in six steps, one of them a repeat.
- Objective met? Partly. I can name the stage and two developments, but finding them took a long scroll, and I can't say how the stage was decided.

The four questions: I could step back at any point, though "All technologies" drops the Field choice. I had to remember a title and a field. There is no faster way, such as search. Nothing explains the stages or the "not checked" note.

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
| T3.1 | Know whether the scan worked | The weekly list said "136 feeds read, 7 failed". Followed "7 failed" | Nothing | Yes |
| T3.2 | See which seven failed | Sources says "5 failed". The seven are feeds and the five are sources, and nothing on either page says so | The difference between a feed and a source: a guess | No |
| T3.3 | Know why each failed, for how long, and whether I need to act | Read "HTTP 403 for https://…", "fetch failed" and "robots.txt forbids …". Three of the five show a dash under "Last new item". Nothing says since when, or what to do | What HTTP 403 means, from my IT background. How long, and who fixes it: not available | No |
| T3.4 | Check that a whole country has not dropped out | Looked for South Korea. 134 rows over 8,755 px, with no filter, search or sorting. Its 12 sources are spread from row 1 to row 132. What "Failed" and "Quiet" mean is explained below the last row | The list of South Korean sources, by scrolling and counting | No |

- Task finished? With difficulty. I know which five sources failed.
- Objective met? No. I can't tell how long they have been down, whether the list lost something because of it, or what I should do.

The four questions: nothing here can be cancelled or lost. I had to remember the number 7 and count countries by hand. There is no faster way. Help is below 134 rows.

## Coverage

| Check | Result | What happened, in one line |
|---|---|---|
| Task 1: Read this week's list and choose what to pass on, start to finish | Done | Finished with difficulty in 7 steps |
| Task 2: Find out where one technology stands before a discussion, start to finish | Done | Finished with difficulty in 6 steps, one of them a repeat |
| Task 3: Check that the scan is still reading its sources, start to finish | Done | Finished with difficulty in 4 steps, 3 of which brought the user no closer |
| Objective met, checked apart from task finished | Done | T1 partly, T2 partly, T3 no |
| Fresh review of what would have helped | Done | A new agent saw only the cards, logs and screenshots, and wrote 8 ideas; 4 were kept |
| The four questions, answered for each task | Done | Under each log |
| Mistakes: empty form, bad value, Back, reload, double press | Done | Empty sign-in gives "Invalid username or password"; Back, reload and a double press on Sign in cause no harm; an unknown week is a dead end |
| Wording of every error seen | Done | "Invalid username or password", "Internal Server Error", "Failed to fetch", "Not signed in", "No list for that week", "Technology not found", "The last scan failed. Check the server log." |
| Undo, or check and correct, before paying, deleting or sending | Not applicable | The app is read only |
| Sign-in: paste a password or code | Done | Pasting works, and both fields are marked for password managers |
| Dragging: same job by clicks alone | Not applicable | Nothing can be dragged |
| Empty account | Done | The list says "No scans yet"; Technologies and Sources show a table heading with nothing under it |
| Heavy data | Done | 134 sources is 8,755 px and 48 publications is 9,877 px at 1440 px wide, with no search or paging |
| Awkward data | Done | Long and Japanese titles wrap well; a missing date, application or limit is left out without a word |
| Slow loading | Done | Pages stay blank under their heading, because the loading bars have no height |
| Server error or offline | Done | A blank page for 7.4 seconds, then a red bar with no way to try again |
| Each size: 375, 768, 1440 px | Done | No page scrolls sideways; at 375 px the status and stage columns are out of view |
| Key screens at 320 px | Done | No page scrolls sideways; the tables scroll in their own box, with the same columns out of view |
| Dark mode, if the app has it | Not applicable | The app stays light when the device asks for dark |
| One task by keyboard alone | Done | Task 2 works, with 32 Tab presses to reach Post-quantum cryptography |
| Shift+Tab back up a scrolled page: focus never covered | Done | The top bar covers "Skip to content" at every width; the phone menu covers focused titles at 375 px |
| A dialog, a menu and a set of tabs by keyboard | Done | The phone menu opens with Enter and Tab goes through it, but Escape leaves it open; there are no dialogs or tabs |
| Inspector on each key screen and every form | Done | Five screens at four widths: no text below AA contrast, no weak field outlines, 6 text sizes |
| Layout shift after a fresh load, normal and slow | Done | 0 on every screen |
| Text at 200% on one key screen | Done | The weekly list at 1440 px: nothing cut off or overlapping |
| Every screenshot opened and looked at | Done | Singly or side by side |
