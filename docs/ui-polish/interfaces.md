# UI polish interfaces

Contracts that more than one task uses. T1 creates everything in this file; later tasks import from it and
never redefine it.

## ui-components

`frontend/src/components/ui.tsx` (new in T1). Class names are part of the contract: the CSS for them lives in
`frontend/src/styles.css` (T1) and tests may query them.

```tsx
import type { ButtonHTMLAttributes, JSX, ReactNode } from "react";
import { Link } from "react-router-dom";
import { SgdsBadge } from "@govtechsg/sgds-web-component/react";
import type { Scores } from "../api/types";

export type ButtonVariant = "primary" | "outline" | "ghost";

/** Class string for a native <button> or a <Link> styled as a button. */
export function buttonClass(variant: ButtonVariant = "outline"): string;
// returns `ts-btn ts-btn--${variant}`, e.g. buttonClass("primary") === "ts-btn ts-btn--primary"

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant };

/** The only button in the app. Native <button>, default type "button", default variant "outline". */
export function Button(props: ButtonProps): JSX.Element;
// <button type={type ?? "button"} className={[buttonClass(variant), className].filter(Boolean).join(" ")} {...rest} />

/** Keyboard key hint. */
export function Kbd(props: { children: ReactNode }): JSX.Element;
// <kbd className="ts-kbd">{children}</kbd>

/** Page title row: optional `before` (breadcrumb), h1, optional subtitle, optional actions on the right. */
export function PageHeader(props: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  before?: ReactNode;
}): JSX.Element;
// <header className="ts-page-header">
//   <div className="ts-page-header-text">{before}<h1 className="ts-page-title">{title}</h1>
//     {subtitle !== undefined ? <p className="ts-page-subtitle">{subtitle}</p> : null}</div>
//   {actions !== undefined ? <div className="ts-page-actions">{actions}</div> : null}
// </header>

/** KPI tile. `to` starting with "#" renders <a href>, other `to` renders <Link to>, no `to` renders a <div>. */
export function KpiCard(props: {
  title: string;
  value: ReactNode;
  meta?: ReactNode;
  to?: string;
}): JSX.Element;
// inner: <span className="ts-kpi-title">{title}</span><span className="ts-kpi-value">{value}</span>
//        {meta !== undefined ? <span className="ts-kpi-meta">{meta}</span> : null}
// wrapper element has className "ts-card ts-kpi" (plus "ts-kpi--link" when `to` is set)

export type BadgeVariant =
  | "primary" | "accent" | "success" | "danger" | "warning" | "cyan" | "purple" | "neutral" | "white" | "info";

export const LABEL_VARIANT: Record<string, BadgeVariant>;
// { not_relevant: "neutral", file: "info", known_in_sg: "cyan", shortlist: "success", trial_candidate: "primary" }

/** A label as a badge. suggested=true renders outlined with the text `Suggested: ${name}`. */
export function LabelBadge(props: { code: string; name: string; suggested?: boolean }): JSX.Element;
// <SgdsBadge variant={LABEL_VARIANT[code] ?? "neutral"} outlined={suggested === true}>
//   {suggested === true ? `Suggested: ${name}` : name}</SgdsBadge>

/** Risk level badge: low → success, medium → warning, high → danger, anything else → neutral. */
export function RiskBadge(props: { level: string }): JSX.Element;
// text: `Risk: ${capitalise(level)}`, e.g. "Risk: Medium"

/** Checklist answer badge: yes → success "Yes", partly → warning "Partly", no → danger "No", unknown → neutral "Unknown". */
export function AnswerBadge(props: { answer: "yes" | "partly" | "no" | "unknown" }): JSX.Element;

/** One score as a horizontal bar on a 0..max scale (max defaults to 5). */
export function ScoreBar(props: {
  label: string;
  value: number | null | undefined;
  max?: number;
  reason?: string;
}): JSX.Element;
// <div className="ts-score">
//   <span className="ts-score-label">{label}</span>
//   <span className="ts-score-track" aria-hidden="true">
//     <span className="ts-score-fill" style={{ width: `${percent}%` }} /></span>
//   <span className="ts-score-value">{text}</span>
//   {reason !== undefined && reason !== "" ? <p className="ts-score-reason">{reason}</p> : null}
// </div>
// percent = value == null ? 0 : Math.round(Math.min(100, Math.max(0, (value / max) * 100)))
// text = value == null ? "—" : Number.isInteger(value) ? String(value) : value.toFixed(1)

/** Priority line and the five score bars, in this order: Relevance, Novelty, Evidence, Maturity, Transferability. */
export function ScoreBars(props: {
  scores: Partial<Scores>;
  priority: number | null;
  reasons?: Partial<Record<keyof Scores, string>>;
}): JSX.Element;
// <div className="ts-scores">
//   <p className="ts-scores-priority">Priority <strong>{priority === null ? "—" : priority.toFixed(1)}</strong></p>
//   <ScoreBar label="Relevance" value={scores.relevance} reason={reasons?.relevance} /> ... (5 bars)
// </div>
```

## common-helpers

`frontend/src/components/common.tsx`, changed in T1. Existing exports keep their names and signatures
(`PILLAR_VARIANT`, `PillarBadge`, `PillarBadges`, `countryName`, `formatDate`, `formatPercent`, `useMeta`,
`nameFor`, `LoadingState`, `ErrorState`). T4 deletes `ScoreSummary`.

```tsx
/** Full pillar names, as in the taxonomy. */
export const PILLAR_FULL_NAMES: Record<string, string>;
// { A: "Families and society", B: "Social service professionals", C: "Ecosystem" }

/** PillarBadge keeps its text (`A · Families`) and gains title={`Pillar ${code}: ${PILLAR_FULL_NAMES[code]}`}
 *  and className="ts-pillar-badge". PillarBadges wraps its badges in <span className="ts-badges">. */

/** Select option text for a pillar: pillarOptionLabel("A", "Families and society") === "A · Families and society". */
export function pillarOptionLabel(code: string, name: string): string;

/** Evidence quote field names. */
export const QUOTE_FIELD_NAMES: Record<string, string>;
// { initiative_name: "Name", country: "Country", implementing_org: "Organisation", stage: "Stage",
//   start_date: "Started", scale: "Scale", funding: "Funding", outcomes_claimed: "Outcomes claimed",
//   evidence_level: "Evidence level" }
export function quoteFieldName(key: string): string; // QUOTE_FIELD_NAMES[key] ?? key

/** First letter upper-cased: capitalise("medium") === "Medium"; capitalise("") === "". */
export function capitalise(value: string): string;

/** LoadingState: skeleton block with a hidden "Loading" text. No role="status" (the Review toast uses it). */
// <div className="ts-loading" aria-busy="true"><span className="visually-hidden">Loading</span>
//   <SgdsSkeleton rows={3} sheen /></div>
```

## css-tokens

Defined in `frontend/src/styles.css` by T1 and used by T2, T3 and T4:

```css
:root {
  --ts-control-height: 44px;     /* every button, input and select */
  --ts-bottom-nav-height: 0px;   /* 64px below 768px, where the bottom navigation shows */
}
@media (max-width: 767px) {
  :root { --ts-bottom-nav-height: 64px; }
}
```

Breakpoints, used the same way in every CSS file: phone `max-width: 767px`, tablet `max-width: 1023px`.

## review-keys

`frontend/src/pages/review/useReviewKeys.ts` after T3. The hook listens on `document` `keydown`.

```ts
export type ReviewKeyHandlers = {
  isReviewer: boolean;
  meta: Meta | undefined;
  reasonLabel: string | null;   // non-null while the action bar shows the reason step
  helpOpen: boolean;            // the shortcut overlay is open
  onNavigate(delta: number): void;
  onAcceptSuggested(): void;
  onChooseLabel(labelCode: string): void;
  onChooseReason(reasonCode: string | null): void; // null = save without reason
  onCancelReason(): void;
  onUndo(): void;
  onOpenSource(): void;
  onToggleNote(): void;
  onToggleHelp(): void;
  onCloseHelp(): void;
};
export function useReviewKeys(handlers: ReviewKeyHandlers): void;
```

Key table, checked in this order (first match wins):

| # | Condition | Key | Action |
|---|---|---|---|
| 1 | target is a TEXTAREA | Escape | `target.blur()`, preventDefault |
| 2 | target is INPUT, SELECT or TEXTAREA | any | ignored |
| 3 | `event.altKey` | any | ignored |
| 4 | Ctrl or Meta held | z | `onUndo()` (reviewer only) |
| 5 | Ctrl or Meta held | any other | ignored |
| 6 | `helpOpen` | Escape | `onCloseHelp()` |
| 7 | any | `?` | `onToggleHelp()` |
| 8 | `helpOpen` | any other | ignored |
| 9 | any | j / k | `onNavigate(1)` / `onNavigate(-1)` |
| 10 | any | o | `onOpenSource()` |
| 11 | not reviewer | any other | ignored |
| 12 | `reasonLabel !== null` | Enter | `onChooseReason(null)` |
| 13 | `reasonLabel !== null` | Escape | `onCancelReason()` |
| 14 | `reasonLabel !== null` | 1–7 | `onChooseReason(meta.reason_codes[n - 1].code)` |
| 15 | `reasonLabel !== null` | any other | ignored |
| 16 | normal | Enter | `onAcceptSuggested()` |
| 17 | normal | u | `onUndo()` |
| 18 | normal | n | `onToggleNote()` |
| 19 | normal | 1–5 | `onChooseLabel(label whose key matches)` |

Every handled key calls `event.preventDefault()`. Letter keys compare `event.key.toLowerCase()`.
