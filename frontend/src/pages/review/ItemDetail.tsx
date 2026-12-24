import type { JSX } from "react";
import type { InitiativeDetail, Meta } from "../../api/types";
import {
  PillarBadges,
  ScoreSummary,
  countryName,
  formatDate,
  formatPercent,
  nameFor,
} from "../../components/common";

function capitalise(value: string): string {
  if (value.length === 0) return value;
  return value[0].toUpperCase() + value.slice(1);
}

export function ItemDetail(props: {
  detail: InitiativeDetail;
  meta: Meta | undefined;
}): JSX.Element {
  const { detail, meta } = props;
  const metaLine = [
    countryName(detail.country),
    detail.implementing_org ?? "—",
    nameFor(meta?.stages, detail.stage),
  ].join(" · ");

  const firstSeen = detail.timeline.find((event) => event.kind === "first_seen");
  const timelineText = [
    `First seen ${formatDate(firstSeen?.occurred_at ?? detail.first_seen_at)}`,
    ...detail.timeline
      .filter((event) => event.kind === "stage_change")
      .map(
        (event) =>
          `${nameFor(meta?.stages, event.from_stage)} → ${nameFor(meta?.stages, event.to_stage)} ${formatDate(event.occurred_at)}`,
      ),
  ].join(" · ");

  const quotes = detail.evidence
    .flatMap((evidence) =>
      Object.entries(evidence.quotes).map(([field, quote]) => ({
        documentId: evidence.document_id,
        url: evidence.url,
        field,
        quote,
      })),
    )
    .slice(0, 3);

  return (
    <article className="review-detail">
      <h2 className="review-detail-name">{detail.name}</h2>
      <p className="review-meta-line">{metaLine}</p>
      <div className="review-badges">
        <PillarBadges codes={detail.pillars} />
        {detail.tech_types.map((code) => (
          <span key={code} className="review-chip">
            {nameFor(meta?.tech_types, code)}
          </span>
        ))}
      </div>
      <p className="review-scores">
        <ScoreSummary item={detail} />
      </p>
      {detail.risk_level !== null ? (
        <p className="review-risk">Risk: {capitalise(detail.risk_level)}</p>
      ) : null}
      {detail.summary !== null ? <p className="review-summary">{detail.summary}</p> : null}
      <section className="review-evidence">
        <h3>Evidence ({detail.evidence.length})</h3>
        {quotes.map((item, index) => (
          <div key={`${item.documentId}-${item.field}-${index}`} className="review-quote">
            <strong>{item.field}</strong>
            <blockquote>{item.quote}</blockquote>
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              {item.url}
            </a>
          </div>
        ))}
      </section>
      <p className="review-timeline">{timelineText}</p>
      <p className="review-suggested">
        {`Suggested: ${nameFor(meta?.labels, detail.suggested_label)} (${formatPercent(detail.suggested_confidence)}) — ${detail.suggested_reason ?? "—"}`}
      </p>
    </article>
  );
}
