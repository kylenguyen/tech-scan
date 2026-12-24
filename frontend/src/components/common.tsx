import type { JSX } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { SgdsAlert, SgdsBadge, SgdsSkeleton } from "@govtechsg/sgds-web-component/react";
import { api } from "../api/client";
import type { CodeLabel, InitiativeSummary, Meta } from "../api/types";

export const PILLAR_VARIANT: { A: "primary"; B: "cyan"; C: "purple" } = {
  A: "primary",
  B: "cyan",
  C: "purple",
};

const PILLAR_NAMES: Record<string, string> = {
  A: "Families",
  B: "Professionals",
  C: "Ecosystem",
};

/** Full pillar names, as in the taxonomy. */
export const PILLAR_FULL_NAMES: Record<string, string> = {
  A: "Families and society",
  B: "Social service professionals",
  C: "Ecosystem",
};

export function pillarOptionLabel(code: string, name: string): string {
  return `${code} · ${name}`;
}

/** Evidence quote field names. */
export const QUOTE_FIELD_NAMES: Record<string, string> = {
  initiative_name: "Name",
  country: "Country",
  implementing_org: "Organisation",
  stage: "Stage",
  start_date: "Started",
  scale: "Scale",
  funding: "Funding",
  outcomes_claimed: "Outcomes claimed",
  evidence_level: "Evidence level",
};

export function quoteFieldName(key: string): string {
  return QUOTE_FIELD_NAMES[key] ?? key;
}

/** First letter upper-cased: capitalise("medium") === "Medium"; capitalise("") === "". */
export function capitalise(value: string): string {
  if (value === "") return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function PillarBadge(props: { code: string }): JSX.Element {
  const variant = PILLAR_VARIANT[props.code as keyof typeof PILLAR_VARIANT] ?? "neutral";
  const name = PILLAR_NAMES[props.code];
  const fullName = PILLAR_FULL_NAMES[props.code];
  const title = fullName === undefined ? `Pillar ${props.code}` : `Pillar ${props.code}: ${fullName}`;
  return (
    <SgdsBadge
      variant={variant}
      title={title}
      className="ts-pillar-badge"
      ref={(element) => {
        if (element === null) return;
        const badge = element as HTMLElement & { variant: typeof variant };
        badge.variant = variant;
        badge.title = title;
        badge.className = "ts-pillar-badge";
      }}
    >
      {name === undefined ? props.code : `${props.code} · ${name}`}
    </SgdsBadge>
  );
}

export function PillarBadges(props: { codes: string[] }): JSX.Element {
  return (
    <span className="ts-badges">
      {props.codes.map((code) => (
        <PillarBadge key={code} code={code} />
      ))}
    </span>
  );
}

export function countryName(code: string | null): string {
  if (code === null) return "Unknown country";
  if (code === "INT") return "International";
  if (code === "EU") return "European Union";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function formatDate(iso: string | null): string {
  if (iso === null) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Singapore",
  });
}

export function formatPercent(fraction: number | null): string {
  if (fraction === null) return "—";
  return `${Math.round(fraction * 100)}%`;
}

export function useMeta(): UseQueryResult<Meta> {
  return useQuery({ queryKey: ["meta"], queryFn: api.meta, staleTime: Infinity });
}

export function nameFor(list: CodeLabel[] | undefined, code: string | null): string {
  if (code === null) return "—";
  return list?.find((item) => item.code === code)?.name ?? code;
}

function formatNumber(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : String(value);
}

export function ScoreSummary(props: { item: InitiativeSummary }): JSX.Element {
  const { item } = props;
  const text = [
    `Priority ${formatNumber(item.priority)}`,
    `Relevance ${formatNumber(item.scores.relevance)}`,
    `Novelty ${formatNumber(item.scores.novelty)}`,
    `Evidence ${formatNumber(item.scores.evidence)}`,
    `Maturity ${formatNumber(item.scores.maturity)}`,
    `Transfer ${formatNumber(item.scores.transferability)}`,
  ].join(" · ");
  return <span>{text}</span>;
}

export function LoadingState(): JSX.Element {
  return (
    <div className="ts-loading" aria-busy="true">
      <span className="visually-hidden">Loading</span>
      <SgdsSkeleton rows={3} sheen />
    </div>
  );
}

export function ErrorState(props: { error: unknown }): JSX.Element {
  const message = props.error instanceof Error ? props.error.message : "Something went wrong";
  return (
    <SgdsAlert variant="danger" show>
      {message}
    </SgdsAlert>
  );
}
