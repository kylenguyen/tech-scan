import type { ButtonHTMLAttributes, JSX, ReactNode } from "react";
import { Link } from "react-router-dom";
import { SgdsBadge } from "@govtechsg/sgds-web-component/react";
import type { Kind, Scores } from "../api/types";
import { capitalise } from "./common";

export type ButtonVariant = "primary" | "outline" | "ghost";

/** Class string for a native <button> or a <Link> styled as a button. */
export function buttonClass(variant: ButtonVariant = "outline"): string {
  return `ts-btn ts-btn--${variant}`;
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant };

/** The only button in the app. Native <button>, default type "button", default variant "outline". */
export function Button(props: ButtonProps): JSX.Element {
  const { variant = "outline", type = "button", className, ...rest } = props;
  return (
    <button
      type={type}
      className={[buttonClass(variant), className].filter(Boolean).join(" ")}
      {...rest}
    />
  );
}

/** Keyboard key hint. */
export function Kbd(props: { children: ReactNode }): JSX.Element {
  return <kbd className="ts-kbd">{props.children}</kbd>;
}

/** Page title row: optional `before` (breadcrumb), h1, optional subtitle, optional actions on the right. */
export function PageHeader(props: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  before?: ReactNode;
}): JSX.Element {
  return (
    <header className="ts-page-header">
      <div className="ts-page-header-text">
        {props.before}
        <h1 className="ts-page-title">{props.title}</h1>
        {props.subtitle !== undefined ? (
          <p className="ts-page-subtitle">{props.subtitle}</p>
        ) : null}
      </div>
      {props.actions !== undefined ? (
        <div className="ts-page-actions">{props.actions}</div>
      ) : null}
    </header>
  );
}

/** KPI tile. `to` starting with "#" renders <a href>, other `to` renders <Link to>, no `to` renders a <div>. */
export function KpiCard(props: {
  title: string;
  value: ReactNode;
  meta?: ReactNode;
  to?: string;
}): JSX.Element {
  const inner = (
    <>
      <span className="ts-kpi-title">{props.title}</span>
      <span className="ts-kpi-value">{props.value}</span>
      {props.meta !== undefined ? <span className="ts-kpi-meta">{props.meta}</span> : null}
    </>
  );
  const className = ["ts-card ts-kpi", props.to !== undefined ? "ts-kpi--link" : ""]
    .filter(Boolean)
    .join(" ");
  if (props.to === undefined) {
    return <div className={className}>{inner}</div>;
  }
  if (props.to.startsWith("#")) {
    return (
      <a href={props.to} className={className}>
        {inner}
      </a>
    );
  }
  return (
    <Link to={props.to} className={className}>
      {inner}
    </Link>
  );
}

export type BadgeVariant =
  | "primary"
  | "accent"
  | "success"
  | "danger"
  | "warning"
  | "cyan"
  | "purple"
  | "neutral"
  | "white"
  | "info";

export const LABEL_VARIANT: Record<string, BadgeVariant> = {
  not_relevant: "neutral",
  file: "info",
  known_in_sg: "cyan",
  shortlist: "success",
  trial_candidate: "primary",
};

function setBadgeProps(
  element: HTMLElement | null,
  variant: BadgeVariant,
  outlined: boolean,
): void {
  if (element === null) return;
  const badge = element as HTMLElement & { variant: BadgeVariant; outlined: boolean };
  badge.variant = variant;
  badge.outlined = outlined;
}

/** A label as a badge. suggested=true renders outlined with the text `Suggested: ${name}`. */
export function LabelBadge(props: { code: string; name: string; suggested?: boolean }): JSX.Element {
  const variant = LABEL_VARIANT[props.code] ?? "neutral";
  const outlined = props.suggested === true;
  return (
    <SgdsBadge
      variant={variant}
      outlined={outlined}
      ref={(element) => setBadgeProps(element, variant, outlined)}
    >
      {outlined ? `Suggested: ${props.name}` : props.name}
    </SgdsBadge>
  );
}

const RISK_VARIANT: Record<string, BadgeVariant> = {
  low: "success",
  medium: "warning",
  high: "danger",
};

/** Risk level badge: low → success, medium → warning, high → danger, anything else → neutral. */
export function RiskBadge(props: { level: string }): JSX.Element {
  const variant = RISK_VARIANT[props.level] ?? "neutral";
  return (
    <SgdsBadge
      variant={variant}
      ref={(element) => setBadgeProps(element, variant, false)}
    >
      {`Risk: ${capitalise(props.level)}`}
    </SgdsBadge>
  );
}

const ANSWER_VARIANT: Record<
  "yes" | "partly" | "no" | "unknown",
  { variant: BadgeVariant; text: string }
> = {
  yes: { variant: "success", text: "Yes" },
  partly: { variant: "warning", text: "Partly" },
  no: { variant: "danger", text: "No" },
  unknown: { variant: "neutral", text: "Unknown" },
};

/** Checklist answer badge: yes → success "Yes", partly → warning "Partly", no → danger "No", unknown → neutral "Unknown". */
export function AnswerBadge(props: { answer: "yes" | "partly" | "no" | "unknown" }): JSX.Element {
  const item = ANSWER_VARIANT[props.answer];
  return (
    <SgdsBadge
      variant={item.variant}
      ref={(element) => setBadgeProps(element, item.variant, false)}
    >
      {item.text}
    </SgdsBadge>
  );
}

/** One score as a horizontal bar on a 0..max scale (max defaults to 5). */
export function ScoreBar(props: {
  label: string;
  value: number | null | undefined;
  max?: number;
  reason?: string;
}): JSX.Element {
  const max = props.max ?? 5;
  const value = props.value;
  const percent =
    value == null ? 0 : Math.round(Math.min(100, Math.max(0, (value / max) * 100)));
  const text =
    value == null ? "—" : Number.isInteger(value) ? String(value) : value.toFixed(1);
  return (
    <div className="ts-score">
      <span className="ts-score-label">{props.label}</span>
      <span className="ts-score-track" aria-hidden="true">
        <span className="ts-score-fill" style={{ width: `${percent}%` }} />
      </span>
      <span className="ts-score-value">{text}</span>
      {props.reason !== undefined && props.reason !== "" ? (
        <p className="ts-score-reason">{props.reason}</p>
      ) : null}
    </div>
  );
}

/** Priority line and the five score bars, in this order: Relevance, Novelty, Evidence, Maturity, Transferability.
 *  A technology's relevance is its fit with a problem and its maturity is its readiness. */
export function ScoreBars(props: {
  scores: Partial<Scores>;
  priority: number | null;
  reasons?: Partial<Record<keyof Scores, string>>;
  kind?: Kind;
}): JSX.Element {
  const { scores, priority, reasons } = props;
  const technology = props.kind === "technology";
  return (
    <div className="ts-scores">
      <p className="ts-scores-priority">
        Priority <strong>{priority === null ? "—" : priority.toFixed(1)}</strong>
      </p>
      <ScoreBar label={technology ? "Problem fit" : "Relevance"} value={scores.relevance} reason={reasons?.relevance} />
      <ScoreBar label="Novelty" value={scores.novelty} reason={reasons?.novelty} />
      <ScoreBar label="Evidence" value={scores.evidence} reason={reasons?.evidence} />
      <ScoreBar label={technology ? "Readiness" : "Maturity"} value={scores.maturity} reason={reasons?.maturity} />
      <ScoreBar
        label="Transferability"
        value={scores.transferability}
        reason={reasons?.transferability}
      />
    </div>
  );
}
