import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState, type JSX } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { Meta, TimelineEvent } from "../api/types";
import { useAuth } from "../auth";

import {
  countryName,
  ErrorState,
  formatDate,
  formatPercent,
  KindTag,
  LoadingState,
  nameFor,
  PillarBadges,
  progressName,
  quoteFieldName,
  UseIdea,
  useMeta,
} from "../components/common";
import {
  AnswerBadge,
  Button,
  LabelBadge,
  PageHeader,
  RiskBadge,
  ScoreBars,
} from "../components/ui";
import "./InitiativePage.css";

function hasText(value: string | null | undefined): value is string {
  return value !== null && value !== undefined && value !== "";
}

function timelineLabel(event: TimelineEvent, meta: Meta): string {
  if (event.kind === "first_seen") return "First seen";
  if (event.kind === "evidence_added") return "New evidence";
  return `Stage: ${nameFor(meta.stages, event.from_stage)} → ${nameFor(meta.stages, event.to_stage)}`;
}

export default function InitiativePage(): JSX.Element {
  const params = useParams();
  const id = Number(params.id);
  const queryClient = useQueryClient();
  const { isReviewer } = useAuth();
  const [busy, setBusy] = useState(false);
  const [labelError, setLabelError] = useState<unknown>(null);
  const initiative = useQuery({
    queryKey: ["initiative", id],
    queryFn: () => api.initiative(id),
  });
  const meta = useMeta();

  if (initiative.error) {
    if (initiative.error instanceof ApiError && initiative.error.status === 404) {
      return (
        <div className="initiative-page">
          <p>Initiative not found.</p>
          <Link to="/library">Back to Library</Link>
        </div>
      );
    }
    return (
      <div className="initiative-page">
        <ErrorState error={initiative.error} />
      </div>
    );
  }

  if (initiative.isPending || meta.isPending) {
    return (
      <div className="initiative-page">
        <LoadingState />
      </div>
    );
  }

  if (meta.error) {
    return (
      <div className="initiative-page">
        <ErrorState error={meta.error} />
      </div>
    );
  }

  const data = initiative.data;
  const metaData = meta.data;
  if (data === undefined || metaData === undefined) {
    return (
      <div className="initiative-page">
        <LoadingState />
      </div>
    );
  }

  async function runLabel(action: () => Promise<unknown>): Promise<void> {
    if (busy) return;
    setBusy(true);
    setLabelError(null);
    try {
      await action();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["initiative", id] }),
        queryClient.invalidateQueries({ queryKey: ["queue"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
        queryClient.invalidateQueries({ queryKey: ["initiatives"] }),
      ]);
    } catch (error) {
      setLabelError(error);
    } finally {
      setBusy(false);
    }
  }

  const country = countryName(data.country);
  const headerParts = [
    country,
    hasText(data.implementing_org) ? data.implementing_org : null,
    data.stage === null && data.readiness === null ? null : progressName(metaData, data),
  ].filter((part): part is string => part !== null);

  const chips = [
    ...data.tech_areas.map((code) => nameFor(metaData.tech_areas, code)),
    ...data.areas.map((code) => nameFor(metaData.areas, code)),
    ...data.professional_tasks.map((code) => nameFor(metaData.professional_tasks, code)),
    ...data.ecosystem_mechanisms.map((code) =>
      nameFor(metaData.ecosystem_mechanisms, code),
    ),
    ...data.tech_types.map((code) => nameFor(metaData.tech_types, code)),
  ];

  const hasSummary =
    hasText(data.summary) || hasText(data.problem_addressed) || hasText(data.target_population);

  const hasRisk =
    data.risk_level !== null || data.risks.length > 0 || data.risk_reasons.length > 0;

  const detailRows: [string, string][] = [];
  if (hasText(data.start_date)) detailRows.push(["Started", data.start_date]);
  if (hasText(data.scale)) detailRows.push(["Scale", data.scale]);
  if (hasText(data.funding)) detailRows.push(["Funding", data.funding]);
  if (hasText(data.outcomes_claimed)) {
    detailRows.push(["Outcomes claimed", data.outcomes_claimed]);
  }
  if (hasText(data.evidence_level)) {
    detailRows.push(["Evidence level", nameFor(metaData.evidence_levels, data.evidence_level)]);
  }
  if (data.partners.length > 0) detailRows.push(["Partners", data.partners.join(", ")]);
  if (data.vendors.length > 0) detailRows.push(["Vendors", data.vendors.join(", ")]);
  if (data.funders.length > 0) detailRows.push(["Funders", data.funders.join(", ")]);

  return (
    <div className="initiative-page">
      <PageHeader
        before={
          <nav aria-label="Breadcrumb" className="initiative-breadcrumb">
            <ol>
              <li>
                <Link to="/library">Library</Link>
              </li>
              <li aria-current="page">{data.name}</li>
            </ol>
          </nav>
        }
        title={data.name}
        subtitle={headerParts.join(" · ")}
      />

      {data.pillars.length > 0 ? (
        <div className="initiative-badges">
          <KindTag kind={data.kind} />
          <PillarBadges codes={data.pillars} />
        </div>
      ) : null}
      {chips.length > 0 ? (
        <div className="initiative-chips">
          {chips.map((name, index) => (
            <span key={`${name}-${index}`} className="ts-chip">
              {name}
            </span>
          ))}
        </div>
      ) : null}

      <div className="initiative-layout">
        <div className="initiative-main">
          {hasSummary ? (
            <section className="ts-section">
              <h2>Summary</h2>
              {hasText(data.summary) ? <p>{data.summary}</p> : null}
              {hasText(data.problem_addressed) ? (
                <>
                  <h3>Problem addressed</h3>
                  <p>{data.problem_addressed}</p>
                </>
              ) : null}
              {hasText(data.target_population) ? (
                <>
                  <h3>Who it serves</h3>
                  <p>{data.target_population}</p>
                </>
              ) : null}
            </section>
          ) : null}

          <UseIdea item={data} meta={metaData} />

          {hasRisk ? (
            <section className="ts-section">
              <h2>Risk</h2>
              {data.risk_level !== null ? <RiskBadge level={data.risk_level} /> : null}
              {data.risk_reasons.length > 0 ? (
                <ul>
                  {data.risk_reasons.map((reason, index) => (
                    <li key={index}>{reason}</li>
                  ))}
                </ul>
              ) : null}
              {data.risks.length > 0 ? (
                <div className="initiative-chips">
                  {data.risks.map((code) => (
                    <span key={code} className="ts-chip">
                      {nameFor(metaData.risks, code)}
                    </span>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          {data.checklist.length > 0 ? (
            <section className="ts-section">
              <h2>Transferability checklist</h2>
              <table className="ts-table">
                <thead>
                  <tr>
                    <th scope="col">Checklist item</th>
                    <th scope="col">Answer</th>
                    <th scope="col">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {data.checklist.map((entry, index) => (
                    <tr key={`${entry.item}-${index}`}>
                      <th scope="row">{nameFor(metaData.checklist_items, entry.item)}</th>
                      <td>
                        <AnswerBadge answer={entry.answer} />
                      </td>
                      <td>{entry.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          {data.evidence.length > 0 ? (
            <section className="ts-section">
              <h2>Evidence ({data.evidence.length})</h2>
              <ul className="initiative-evidence-list">
                {data.evidence.map((item) => {
                  let dateLine: string | null = null;
                  if (hasText(item.published_at)) {
                    dateLine = `Published ${formatDate(item.published_at)}`;
                  } else if (hasText(item.fetched_at)) {
                    dateLine = `Fetched ${formatDate(item.fetched_at)}`;
                  }
                  return (
                    <li key={item.document_id} className="initiative-evidence-item">
                      <h3 className="initiative-evidence-title">
                        <a href={item.url} target="_blank" rel="noopener noreferrer">
                          {hasText(item.title) ? item.title : item.url}
                        </a>
                      </h3>
                      {hasText(item.source_name) ? (
                        <p className="initiative-evidence-source">{item.source_name}</p>
                      ) : null}
                      {dateLine !== null ? (
                        <p className="initiative-evidence-date">{dateLine}</p>
                      ) : null}
                      {Object.entries(item.quotes).map(([key, quote]) => {
                        if (!hasText(quote)) return null;
                        const fieldLabel = quoteFieldName(key);
                        return (
                          <blockquote
                            key={key}
                            className="initiative-quote"
                            aria-label={fieldLabel}
                          >
                            <p>{quote}</p>
                            <footer>{fieldLabel}</footer>
                          </blockquote>
                        );
                      })}
                      {item.has_snapshot ? (
                        <a
                          href={`/api/documents/${item.document_id}/snapshot`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          View snapshot
                        </a>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="initiative-side" aria-label="Initiative facts">
          <section className="ts-card initiative-label-card" aria-labelledby="initiative-label-title">
            <h2 id="initiative-label-title">Label</h2>
            {data.label !== null ? (
              <p className="initiative-label-current">
                Current label:{" "}
                <LabelBadge code={data.label} name={nameFor(metaData.labels, data.label)} />
              </p>
            ) : (
              <>
                <p className="initiative-label-current">Not labelled yet</p>
                <p className="initiative-machine-note">
                  Machine-written summary, not yet confirmed by a reviewer.
                </p>
                {data.suggested_label !== null ? (
                  <p>
                    {`Suggested: ${nameFor(metaData.labels, data.suggested_label)} (${formatPercent(data.suggested_confidence)})`}
                    {hasText(data.suggested_reason) ? ` — ${data.suggested_reason}` : ""}
                  </p>
                ) : null}
              </>
            )}
            {isReviewer ? (
              <>
                <div
                  className="initiative-label-buttons"
                  role="group"
                  aria-label="Set label"
                >
                  {metaData.labels.map((label) => (
                    <Button
                      key={label.code}
                      variant="outline"
                      aria-pressed={data.label === label.code}
                      disabled={busy}
                      onClick={() =>
                        void runLabel(() =>
                          api.label(id, {
                            label: label.code,
                            reason_code: null,
                            note: null,
                          }),
                        )
                      }
                    >
                      {label.name}
                    </Button>
                  ))}
                  {data.labels.length > 0 ? (
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void runLabel(() => api.undoLabel(id))}
                    >
                      Undo last label
                    </Button>
                  ) : null}
                </div>
                {labelError !== null ? <ErrorState error={labelError} /> : null}
              </>
            ) : null}
            {data.labels.length > 0 ? (
              <>
                <h3>History</h3>
                <ul className="initiative-label-history">
                  {data.labels.map((entry, index) => (
                    <li key={`${entry.created_at}-${index}`}>
                      <p>
                        {nameFor(metaData.labels, entry.label)} by {entry.username} on{" "}
                        {formatDate(entry.created_at)}
                      </p>
                      {hasText(entry.reason_code) ? (
                        <p className="initiative-label-reason">
                          {nameFor(metaData.reason_codes, entry.reason_code)}
                        </p>
                      ) : null}
                      {hasText(entry.note) ? <p>{entry.note}</p> : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </section>

          <section className="ts-card">
            <h2>Scores</h2>
            <ScoreBars scores={data.scores} priority={data.priority} reasons={data.score_reasons} kind={data.kind} />
          </section>

          {detailRows.length > 0 ? (
            <section className="ts-card">
              <h2>Details</h2>
              <dl className="initiative-details">
                {detailRows.map(([label, value]) => (
                  <Fragment key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </Fragment>
                ))}
              </dl>
            </section>
          ) : null}

          {data.timeline.length > 0 ? (
            <section className="ts-card">
              <h2>Timeline</h2>
              <ul className="initiative-timeline">
                {data.timeline.map((event, index) => (
                  <li key={`${event.kind}-${event.occurred_at}-${index}`}>
                    <span>{timelineLabel(event, metaData)}</span>{" "}
                    <span className="initiative-timeline-date">
                      {formatDate(event.occurred_at)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
