# UI polish design

The dashboard keeps its pages, routes, API calls and data. This plan changes how they look and how the Review
actions behave. The findings behind it are in [../ui-review/README.md](../ui-review/README.md).

## Visual rules

These apply to every page.

| Rule | How |
|---|---|
| One font and size for controls | `button, input, select, textarea { font: inherit; }` in `styles.css`, so controls use the 16 px body text |
| One control height | `.ts-input`, `.ts-select` and `.ts-btn` are `var(--ts-control-height)` (44 px) tall with `box-sizing: border-box` |
| One button | `Button` / `buttonClass` from `components/ui.tsx`. No `SgdsButton`, `.ts-button-primary` or hand-styled `<button>` in page code |
| Colours | Only `--sgds-*` and `--ts-*` custom properties, never hex values |
| Hover and focus | Every clickable thing has a hover style; focus uses the global `:focus-visible` outline in `styles.css` |
| Numbers | Priority and counts use `.ts-num` (right-aligned, tabular figures, no wrap) |
| Dates | Table date cells use `.ts-nowrap` |
| Pillars | Always `PillarBadge` (`A · Families`, full name in the tooltip). Select options use `pillarOptionLabel(code, name)` with names from `/api/meta` |
| Labels | `LabelBadge`; a suggested label is the outlined badge `Suggested: <name>` |
| Loading | `LoadingState` (skeleton), never a bare spinner inside a page |
| Page titles | `PageHeader`; h1 is 1.75rem |

SGDS tokens used (all exist in `themes/day.css` or `themes/root.css` of `@govtechsg/sgds-web-component` 3.34.0):

- Surfaces: `--sgds-bg-default` (page), `--sgds-surface-default` (cards, inputs), `--sgds-surface-raised` (action bar, toast, overlay), `--sgds-neutral-surface-muted` (score track)
- Text: `--sgds-color-default`, `--sgds-color-subtle`, `--sgds-color-muted`, `--sgds-color-fixed-light` (text on primary)
- Primary: `--sgds-primary-color-default`, `--sgds-primary-surface-default`, `--sgds-primary-surface-emphasis` (primary hover), `--sgds-primary-surface-translucent` (outline and ghost hover, pressed), `--sgds-primary-border-color-default`
- Status: `--sgds-success-color-default`, `--sgds-warning-color-default`, `--sgds-danger-color-default`
- Borders: `--sgds-border-color-default`, `--sgds-border-color-muted`; radii `--sgds-border-radius-sm`, `--sgds-border-radius-md`
- Spacing: `--sgds-gap-xs`, `--sgds-gap-sm`, `--sgds-gap-md`, `--sgds-gap-lg`, `--sgds-gap-xl`
- Fonts: `--sgds-font-family-body`, `--sgds-font-family-heading`, `--sgds-font-family-mono`

Breakpoints: phone `max-width: 767px`, tablet `max-width: 1023px`.

## Shell

- Header (SGDS main nav): the brand, then Overview, Review (n) and Library. On the right, the user name over the role, in two small lines, then a ghost `Sign out` button at the same size as the nav links.
- Phones: a fixed bottom navigation, `nav[aria-label="Quick navigation"]`, with the same three links, each at least 44 px tall. `--ts-bottom-nav-height` is 64 px there, and `main` adds it to its bottom padding so nothing is hidden behind the bar.
- Login: a centred card, 400 px at most, holding the title, the two fields and a full-width primary `Sign in` button.

## Review page

```
┌ Queue (sticky, own scroll) ┐ ┌ Item panel ─────────────────────────────────┐
│ Queue 3 / 20  ▓▓░░░        │ │ Name                    Open initiative page │
│ ~26 min left               │ │ Country · Org · Stage                        │
│ [All 20][Pending 17][Done 3]│ │ [A · Families] [chip] [chip]   [Risk: Medium]│
│ 1 Name        A  Shortlist │ │ Priority 4.6  ▓▓▓▓ Relevance 5 …              │
│   4.6                      │ │ Summary                                      │
│ 2 Name …            ✓ Done │ │ Evidence: one source link per document,       │
│                            │ │   its quotes under readable field names       │
│                            │ ├ Action bar (sticky at the bottom) ──────────┤
│                            │ │ AI suggestion: Shortlist · 82% · reason       │
│                            │ │ [Accept Shortlist ⏎]  [1 Not relevant][2 File]│
│                            │ │ [3 Known / in SG][5 Trial candidate] [Add note n]│
│                            │ │ Enter accept · 1–5 label · n note · j/k move …│
└────────────────────────────┘ └──────────────────────────────────────────────┘
```

Action bar states. The bar swaps its content in place; nothing above it moves.

```mermaid
stateDiagram-v2
  [*] --> Choose
  Choose --> Saving: Enter / Accept, or the suggested label's key
  Choose --> Saving: any label when there is no suggestion
  Choose --> Reason: a label other than the suggestion
  Reason --> Saving: 1–7 reason, or Enter / Save without reason
  Reason --> Choose: Esc / Back
  Saving --> Choose: saved, next pending item selected, toast "Saved as X · Undo"
  Saving --> Choose: error shown in the bar
```

- Notes are kept per item (`Record<initiativeId, string>`) until that item is saved, so j/k no longer erase them. `n` or the `Add note` button opens the box. Esc in the box leaves it, so the keys work again.
- While a save is in flight, the bar's buttons are disabled.
- Toast: `role="status"`, `Saved as <label> · Undo (u)`, at the bottom of the panel, and gone after 6000 ms or at the next save or undo.
- `?` opens the shortcut list (`role="dialog"`, title "Keyboard shortcuts"), and Esc closes it.
- Phones: one column, with the queue above the item and the queue list at most 40vh tall. The action bar sits above the bottom navigation.

## Overview

```
Overview                                   [Pillar ▾] [Start review · 20 items · ~30 min]
Week of 21 Dec 2026
Last scan 21 Dec 2026 · 120 new documents · 14 new initiatives
[New this week 14] [Updates 3] [To review 20 ~30 min] [Shortlisted 7]
┌ Top picks (table) ───────────────────┐ ┌ Updates on tracked items ┐
│ # Initiative Country Pillars Stage Pr │ │ Name: Pilot → Scaled date │
└───────────────────────────────────────┘ └───────────────────────────┘
┌ New by pillar, 12 weeks: stacked bars, y axis, week labels, legend ┐
```

The KPI grid has 4 columns, 2 on tablets and 1 below 480 px. "Updates" links to `#updates`, the updates
section on the same page.

## Library

```
Library
[Search ............................................................]
[Pillar ▾] [Country ▾] [Stage ▾] [Technology ▾] [Label ▾]
(Pillar: B · Social service professionals ×) (Stage: Pilot ×)  Clear all
60 initiatives                                                 Sort by [Priority ▾]
Name ↕ | Country | Pillars | Stage | Priority ↕ | Label | First seen ↕
…rows: hover, the whole row opens the initiative…
Showing 1–25 of 60                          [Previous] [1] [2] [3] [Next]
```

On phones the filters sit inside a `<details>` element labelled "Filters (n)", closed by default.

## Initiative page

```
Library › Name
Name
Country · Org · Stage
[badges] [chips]
┌ Main (summary, risk, checklist, evidence) ┐ ┌ Side (320 px) ─────────┐
│                                            │ │ Label: status, buttons │
│                                            │ │ Scores (bars + reasons)│
│                                            │ │ Details                │
│                                            │ │ Timeline               │
└────────────────────────────────────────────┘ └────────────────────────┘
```

Below 1024 px it becomes one column, with the side column after the main one. Reviewers label from the side
column: one button per label, with the current label pressed. A save posts `{ label, reason_code: null,
note: null }`. `Undo last label` appears when the label history is not empty.
