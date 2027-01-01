import { useQuery } from "@tanstack/react-query";
import { SgdsAlert } from "@govtechsg/sgds-web-component/react";
import type { JSX } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { InitiativeSummary, Meta } from "../api/types";
import {
  countryName,
  ErrorState,
  formatDate,
  LoadingState,
  nameFor,
  useMeta,
} from "../components/common";
import { buttonClass, KpiCard, PageHeader } from "../components/ui";
import "./OverviewPage.css";

function PicksTable(props: { picks: InitiativeSummary[]; meta: Meta | undefined }): JSX.Element {
  const { picks, meta } = props;
  return (
    <div className="overview-table-wrap">
      <table className="ts-table overview-picks">
        <caption className="visually-hidden">Top technologies this week</caption>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Technology and problems it could help</th>
            <th scope="col">Country</th>
            <th scope="col">Readiness</th>
            <th scope="col" className="ts-num">
              Priority
            </th>
          </tr>
        </thead>
        <tbody>
          {picks.map((pick, index) => (
            <tr key={pick.id}>
              <td>{index + 1}</td>
              <td>
                <Link to={`/initiatives/${pick.id}`}>{pick.name}</Link>
                {pick.problems.length > 0 ? (
                  <span className="overview-pick-problems">
                    {pick.problems.map((code) => nameFor(meta?.problems, code)).join(" · ")}
                  </span>
                ) : null}
              </td>
              <td>{countryName(pick.country)}</td>
              <td>{nameFor(meta?.readiness, pick.readiness)}</td>
              <td className="ts-num">{pick.priority === null ? "—" : pick.priority.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function OverviewPage(): JSX.Element {
  const meta = useMeta();
  const overview = useQuery({ queryKey: ["overview"], queryFn: api.overview });

  const data = overview.data;
  const readiness = meta.data?.readiness;
  const loading = overview.isPending || meta.isPending;
  const statusText =
    data === undefined
      ? null
      : data.last_run === null
        ? "No scans yet"
        : data.last_run.status === "running"
          ? `Scan running since ${formatDate(data.last_run.started_at)}`
          : `Last scan ${formatDate(data.last_run.finished_at ?? data.last_run.started_at)} · ${data.last_run.new_documents} new documents · ${data.last_run.initiatives_new} new technologies`;

  return (
    <div className="overview-page">
      <PageHeader
        title="Overview"
        subtitle={data ? `Week of ${formatDate(data.week_start)}` : undefined}
        actions={
          data !== undefined && data.kpis.to_review > 0 ? (
            <Link to="/review" className={buttonClass("primary")}>
              {`Start review · ${data.kpis.to_review} items · ~${data.kpis.review_minutes_left} min`}
            </Link>
          ) : undefined
        }
      />

      {statusText !== null ? (
        <p className="overview-status">{statusText}</p>
      ) : null}

      {loading ? (
        <LoadingState />
      ) : overview.error ? (
        <ErrorState error={overview.error} />
      ) : data ? (
        <>
          {data.last_run?.status === "failed" ? (
            <SgdsAlert variant="warning" show>
              The last scan failed. Check the server log.
            </SgdsAlert>
          ) : null}

          <div className="ts-cards overview-kpis">
            <KpiCard
              title="New technologies"
              value={data.kpis.new_this_week}
              to="/library?sort=recent"
            />
            <KpiCard
              title="Updates"
              value={data.kpis.updates_this_week}
              to="#updates"
            />
            <KpiCard
              title="To review"
              value={data.kpis.to_review}
              meta={`~${data.kpis.review_minutes_left} min`}
              to="/review"
            />
            <KpiCard
              title="Shortlisted"
              value={data.kpis.shortlisted}
              to="/library?label=shortlist"
            />
          </div>

          <div className="overview-grid">
            <section className="ts-section">
              <h2>Top technologies this week</h2>
              {data.top_picks.length === 0 ? (
                <p className="ts-muted">No new technologies this week yet.</p>
              ) : (
                <PicksTable picks={data.top_picks} meta={meta.data} />
              )}
            </section>

            <section id="updates" className="ts-section">
              <h2>Technologies moving forward</h2>
              {data.updates.length === 0 ? (
                <p className="ts-muted">
                  No technology became more ready this week.
                </p>
              ) : (
                <ul className="overview-updates">
                  {data.updates.map((update) => (
                    <li key={`${update.initiative_id}-${update.occurred_at}`}>
                      <Link
                        to={`/initiatives/${update.initiative_id}`}
                        className="overview-update"
                      >
                        {update.name}: {nameFor(readiness, update.from_readiness)} →{" "}
                        {nameFor(readiness, update.to_readiness)}{" "}
                        <span className="overview-update-date">
                          {formatDate(update.occurred_at)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

        </>
      ) : null}
    </div>
  );
}
