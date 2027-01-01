import { useQuery } from "@tanstack/react-query";
import { SgdsAlert } from "@govtechsg/sgds-web-component/react";
import type { JSX } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { LastScan, ListEntryView } from "../api/types";
import { countryName, ErrorState, formatDate, LoadingState } from "../components/common";
import { PageHeader } from "../components/ui";
import "./WeeklyListPage.css";

function statusLine(scan: LastScan | null): JSX.Element {
  if (scan === null) {
    return <p className="weekly-status">No scans yet</p>;
  }
  if (scan.status === "running") {
    return <p className="weekly-status">{`Scan running since ${formatDate(scan.started_at)}`}</p>;
  }
  return (
    <p className="weekly-status">
      {`Last scan ${formatDate(scan.finished_at ?? scan.started_at)} · ${scan.feeds_read} feeds read`}
      {scan.feeds_failed > 0 ? (
        <>
          {", "}
          <Link to="/sources">{`${scan.feeds_failed} failed`}</Link>
        </>
      ) : null}
      {` · ${scan.new_publications} new publications`}
    </p>
  );
}

function Entry(props: { entry: ListEntryView }): JSX.Element {
  const entry = props.entry;
  const dateText =
    entry.published_at === null
      ? null
      : entry.date_kind === "found"
        ? `found ${formatDate(entry.published_at)}`
        : formatDate(entry.published_at);
  const metaParts = [entry.publisher, entry.publisher_type];
  if (entry.country !== null) metaParts.push(countryName(entry.country));
  if (dateText !== null) metaParts.push(dateText);
  const facts: { term: string; value: string | null }[] = [
    { term: "What is new", value: entry.whats_new },
    { term: "Application", value: entry.application },
    { term: "Main limit", value: entry.main_limit },
  ];
  return (
    <article className="ts-card weekly-entry">
      <div className="weekly-head">
        <span className="weekly-position">{entry.position}</span>
        <h2 className="weekly-title">
          <a href={entry.url} target="_blank" rel="noreferrer">
            {entry.title}
          </a>
        </h2>
      </div>
      {entry.title_english !== null ? (
        <p className="weekly-english">{`In English: ${entry.title_english}`}</p>
      ) : null}
      <p className="weekly-meta">{metaParts.join(" · ")}</p>
      {entry.via !== null ? (
        <p className="weekly-via">
          {"Found through "}
          <a href={entry.via.url} target="_blank" rel="noreferrer">
            {entry.via.publisher}
          </a>
        </p>
      ) : null}
      <p className="weekly-tech">
        <Link to={`/technologies/${entry.technology.id}`}>{entry.technology.name}</Link>
        {entry.technology.is_new ? <span className="ts-chip">New</span> : null}
        <span className="ts-chip">{entry.stage}</span>
        <span className="ts-chip">{entry.field}</span>
      </p>
      <dl className="weekly-facts">
        {facts.map((fact) =>
          fact.value !== null && fact.value !== "" ? (
            <div key={fact.term} className="weekly-fact">
              <dt>{fact.term}</dt>
              <dd>{fact.value}</dd>
            </div>
          ) : null,
        )}
      </dl>
      <p className="weekly-scores">
        {`Score ${entry.score} of 100 · Advance ${entry.advance} · Movement ${entry.movement} · ` +
          `Reach ${entry.reach}`}
      </p>
      <p className="weekly-msf">{`Link to MSF: ${entry.technology.msf_link ?? "Not labelled yet"}`}</p>
      {entry.notes.length > 0 ? (
        <ul className="weekly-notes">
          {entry.notes.map((note, index) => (
            <li key={index}>{note}</li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

export default function WeeklyListPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const week = searchParams.get("week");
  const list = useQuery({
    queryKey: ["list", week],
    queryFn: () => api.weeklyList(week),
  });

  const data = list.data;
  const subtitle =
    data !== undefined && data.week_start !== null
      ? `Week of ${formatDate(data.week_start)} · ${data.entries.length} ${
          data.entries.length === 1 ? "publication" : "publications"
        }`
      : undefined;
  const weeks = data !== undefined ? [...data.weeks].sort((a, b) => b.localeCompare(a)) : [];
  const selectedWeek = week ?? data?.week_start ?? "";

  function chooseWeek(value: string): void {
    const next = new URLSearchParams(searchParams);
    next.set("week", value);
    setSearchParams(next);
  }

  return (
    <div className="weekly-page">
      <PageHeader
        title="Weekly list"
        subtitle={subtitle}
        actions={
          weeks.length > 1 ? (
            <div className="ts-field weekly-week">
              <label htmlFor="weekly-week">Week</label>
              <select
                id="weekly-week"
                className="ts-select"
                value={selectedWeek}
                onChange={(event) => chooseWeek(event.target.value)}
              >
                {weeks.map((item) => (
                  <option key={item} value={item}>
                    {formatDate(item)}
                  </option>
                ))}
              </select>
            </div>
          ) : undefined
        }
      />

      {data !== undefined ? statusLine(data.last_scan) : null}

      {list.isPending ? (
        <LoadingState />
      ) : list.error ? (
        <ErrorState error={list.error} />
      ) : data !== undefined ? (
        <>
          {data.last_scan?.status === "failed" ? (
            <SgdsAlert variant="warning" show>
              The last scan failed. Check the server log.
            </SgdsAlert>
          ) : null}
          {data.entries.length === 0 ? (
            <p className="ts-muted">No list yet. The first scan makes one.</p>
          ) : (
            <>
              <ol className="weekly-list">
                {data.entries.map((entry) => (
                  <li key={entry.id}>
                    <Entry entry={entry} />
                  </li>
                ))}
              </ol>
              <p className="ts-muted weekly-footnote">
                {"Advance, movement and reach are scored from 0 to 5. The link to MSF does not affect the order."}
              </p>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
