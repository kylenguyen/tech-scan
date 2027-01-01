import type { JSX } from "react";
import { Link } from "react-router-dom";
import type { InitiativeDetail, Meta } from "../../api/types";
import {
  UseIdea,
  countryName,
  formatDate,
  nameFor,
  quoteFieldName,
} from "../../components/common";
import { RiskBadge, ScoreBars } from "../../components/ui";

export function ItemDetail(props: {
  detail: InitiativeDetail;
  meta: Meta | undefined;
}): JSX.Element {
  const { detail, meta } = props;
  const metaLine = [
    countryName(detail.country),
    detail.implementing_org,
    nameFor(meta?.readiness, detail.readiness),
  ]
    .filter((part) => part !== null)
    .join(" · ");

  const firstSeen = detail.timeline.find((event) => event.kind === "first_seen");
  const timelineText = [
    `First seen ${formatDate(firstSeen?.occurred_at ?? detail.first_seen_at)}`,
    ...detail.timeline
      .filter((event) => event.kind === "readiness_change")
      .map(
        (event) =>
          `${nameFor(meta?.readiness, event.from_readiness)} → ${nameFor(meta?.readiness, event.to_readiness)} ${formatDate(event.occurred_at)}`,
      ),
  ].join(" · ");

  const documents = detail.evidence.slice(0, 3);

  return (
    <article className="review-detail">
      <div className="review-detail-head">
        <h2 className="review-detail-name">{detail.name}</h2>
        <Link className="review-detail-open" to={`/initiatives/${detail.id}`}>
          Open full page
        </Link>
      </div>
      <p className="review-meta-line">{metaLine}</p>
      <div className="review-badges">
        {detail.tech_areas.map((code) => (
          <span key={code} className="review-chip">
            {nameFor(meta?.tech_areas, code)}
          </span>
        ))}
        {detail.risk_level !== null ? <RiskBadge level={detail.risk_level} /> : null}
      </div>
      <ScoreBars scores={detail.scores} priority={detail.priority} />
      {detail.summary !== null ? <p className="review-summary">{detail.summary}</p> : null}
      <UseIdea item={detail} meta={meta} />
      <section className="review-evidence">
        <h3>Evidence ({detail.evidence.length})</h3>
        {documents.map((document) => {
          const quotes = Object.entries(document.quotes)
            .filter(([, quote]) => quote !== "")
            .slice(0, 3);
          return (
            <div key={document.document_id} className="review-source">
              <a
                href={document.url}
                target="_blank"
                rel="noopener noreferrer"
                className="review-source-link"
              >
                {document.title ?? document.url}
              </a>
              {document.source_name !== null ? (
                <span className="review-source-name">{document.source_name}</span>
              ) : null}
              {quotes.map(([field, quote]) => (
                <figure key={field} className="review-quote">
                  <blockquote>{quote}</blockquote>
                  <figcaption>{quoteFieldName(field)}</figcaption>
                </figure>
              ))}
            </div>
          );
        })}
        {detail.evidence.length > 3 ? (
          <p className="review-more">{detail.evidence.length - 3} more on the full page</p>
        ) : null}
      </section>
      <p className="review-timeline">{timelineText}</p>
    </article>
  );
}
