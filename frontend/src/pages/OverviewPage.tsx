import { useQuery } from "@tanstack/react-query";
import { SgdsAlert } from "@govtechsg/sgds-web-component/react";
import type { ChangeEvent, JSX } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import {
  countryName,
  ErrorState,
  formatDate,
  LoadingState,
  nameFor,
  PillarBadges,
  pillarOptionLabel,
  useMeta,
} from "../components/common";
import { PillarTrend } from "../components/PillarTrend";
import { buttonClass, KpiCard, PageHeader } from "../components/ui";
import "./OverviewPage.css";

export default function OverviewPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const pillar = searchParams.get("pillar") ?? undefined;
  const meta = useMeta();
  const overview = useQuery({
    queryKey: ["overview", pillar ?? "all"],
    queryFn: () => api.overview(pillar),
  });

  function handlePillarChange(event: ChangeEvent<HTMLSelectElement>): void {
    const value = event.target.value;
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value === "") next.delete("pillar");
      else next.set("pillar", value);
      return next;
    });
  }

  const data = overview.data;
  const stages = meta.data?.stages;
  const loading = overview.isPending || meta.isPending;
  const pillarNames: Record<string, string> = Object.fromEntries(
    (meta.data?.pillars ?? []).map((item): [string, string] => [
      item.code,
      item.name,
    ]),
  );
  const statusText =
    data === undefined
      ? null
      : data.last_run === null
        ? "No scans yet"
        : data.last_run.status === "running"
          ? `Scan running since ${formatDate(data.last_run.started_at)}`
          : `Last scan ${formatDate(data.last_run.finished_at ?? data.last_run.started_at)} · ${data.last_run.new_documents} new documents · ${data.last_run.initiatives_new} new initiatives`;

  return (
    <div className="overview-page">
      <PageHeader
        title="Overview"
        subtitle={data ? `Week of ${formatDate(data.week_start)}` : undefined}
        actions={
          <>
            <div className="ts-field">
              <label htmlFor="overview-pillar">Pillar</label>
              <select
                id="overview-pillar"
                className="ts-select"
                value={pillar ?? ""}
                onChange={handlePillarChange}
              >
                <option value="">All pillars</option>
                {(meta.data?.pillars ?? []).map((item) => (
                  <option key={item.code} value={item.code}>
                    {pillarOptionLabel(item.code, item.name)}
                  </option>
                ))}
              </select>
            </div>
            {data !== undefined && data.kpis.to_review > 0 ? (
              <Link to="/review" className={buttonClass("primary")}>
                {`Start review · ${data.kpis.to_review} items · ~${data.kpis.review_minutes_left} min`}
              </Link>
            ) : null}
          </>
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
              title="New this week"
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
              <h2>Top picks this week</h2>
              {data.top_picks.length === 0 ? (
                <p className="ts-muted">No new initiatives this week yet.</p>
              ) : (
                <table className="ts-table overview-picks">
                  <caption className="visually-hidden">
                    Top picks this week
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Initiative</th>
                      <th scope="col">Country</th>
                      <th scope="col">Pillars</th>
                      <th scope="col">Stage</th>
                      <th scope="col" className="ts-num">
                        Priority
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.top_picks.map((pick, index) => (
                      <tr key={pick.id}>
                        <td>{index + 1}</td>
                        <td>
                          <Link to={`/initiatives/${pick.id}`}>
                            {pick.name}
                          </Link>
                        </td>
                        <td>{countryName(pick.country)}</td>
                        <td>
                          <PillarBadges codes={pick.pillars} />
                        </td>
                        <td>{nameFor(stages, pick.stage)}</td>
                        <td className="ts-num">
                          {pick.priority === null
                            ? "—"
                            : pick.priority.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section id="updates" className="ts-section">
              <h2>Updates on tracked items</h2>
              {data.updates.length === 0 ? (
                <p className="ts-muted">
                  No stage changes on tracked initiatives this week.
                </p>
              ) : (
                <ul className="overview-updates">
                  {data.updates.map((update) => (
                    <li key={`${update.initiative_id}-${update.occurred_at}`}>
                      <Link
                        to={`/initiatives/${update.initiative_id}`}
                        className="overview-update"
                      >
                        {update.name}: {nameFor(stages, update.from_stage)} →{" "}
                        {nameFor(stages, update.to_stage)}{" "}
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

          <section className="ts-section overview-trend-section">
            <h2>New by pillar (12 weeks)</h2>
            <PillarTrend
              weeks={data.new_by_pillar}
              pillarNames={pillarNames}
            />
          </section>
        </>
      ) : null}
    </div>
  );
}
