import { useQuery } from "@tanstack/react-query";
import { SgdsAlert, SgdsCard } from "@govtechsg/sgds-web-component/react";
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
  useMeta,
} from "../components/common";
import { PillarTrend } from "../components/PillarTrend";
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

  return (
    <div className="overview-page">
      <div className="overview-header">
        <div>
          <h1 className="ts-page-title">Overview</h1>
          {data !== undefined ? (
            <p className="overview-week">Week of {formatDate(data.week_start)}</p>
          ) : null}
        </div>
        <div className="overview-filter ts-field">
          <label htmlFor="overview-pillar">Pillar</label>
          <select
            id="overview-pillar"
            className="ts-select"
            value={pillar ?? ""}
            onChange={handlePillarChange}
          >
            <option value="">All pillars</option>
            <option value="A">A · Families and society</option>
            <option value="B">B · Social service professionals</option>
            <option value="C">C · Ecosystem</option>
          </select>
        </div>
      </div>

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

          <div className="ts-cards ts-section">
            <Link to="/library?sort=recent" className="overview-kpi">
              <SgdsCard>
                <span className="overview-kpi-title">New this week</span>
                <span className="overview-kpi-value">{data.kpis.new_this_week}</span>
              </SgdsCard>
            </Link>
            <Link to="/library?sort=recent" className="overview-kpi">
              <SgdsCard>
                <span className="overview-kpi-title">Updates</span>
                <span className="overview-kpi-value">{data.kpis.updates_this_week}</span>
              </SgdsCard>
            </Link>
            <Link to="/review" className="overview-kpi">
              <SgdsCard>
                <span className="overview-kpi-title">To review</span>
                <span className="overview-kpi-value">{data.kpis.to_review}</span>
                <span className="overview-kpi-meta">
                  ~{data.kpis.review_minutes_left} min
                </span>
              </SgdsCard>
            </Link>
            <Link to="/library?label=shortlist" className="overview-kpi">
              <SgdsCard>
                <span className="overview-kpi-title">Shortlisted</span>
                <span className="overview-kpi-value">{data.kpis.shortlisted}</span>
              </SgdsCard>
            </Link>
            <SgdsCard>
              <span className="overview-kpi-title">Last scan</span>
              <span className="overview-kpi-value">
                {data.last_run === null
                  ? "No scans yet"
                  : data.last_run.status === "running"
                    ? "Running"
                    : formatDate(data.last_run.finished_at)}
              </span>
            </SgdsCard>
          </div>

          <div className="overview-sections">
            <section className="ts-section">
              <h2>Top picks this week</h2>
              {data.top_picks.length === 0 ? (
                <p className="ts-muted">No new initiatives this week yet.</p>
              ) : (
                <ol className="overview-picks">
                  {data.top_picks.map((pick) => (
                    <li key={pick.id}>
                      <Link to={`/initiatives/${pick.id}`} className="overview-pick">
                        <span>{pick.name}</span>
                        {" · "}
                        <span>{countryName(pick.country)}</span>
                        {" · "}
                        <PillarBadges codes={pick.pillars} />
                        {" · "}
                        <span>{nameFor(stages, pick.stage)}</span>
                        {" · "}
                        <span>
                          {pick.priority === null
                            ? "Priority —"
                            : `Priority ${pick.priority.toFixed(1)}`}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="ts-section">
              <h2>Updates on tracked items</h2>
              {data.updates.length === 0 ? (
                <p className="ts-muted">No stage changes on tracked initiatives this week.</p>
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

            <section className="ts-section">
              <h2>New by pillar (12 weeks)</h2>
              <PillarTrend weeks={data.new_by_pillar} />
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
