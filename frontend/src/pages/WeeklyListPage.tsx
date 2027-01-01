import { useQuery } from "@tanstack/react-query";
import type { JSX } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { ListEntryView, WeeklyList } from "../api/types";
import { CopyButton } from "../components/CopyButton";
import { ScoreHelp } from "../components/ScoreHelp";
import { countryName, formatDate, QueryState, usePageTitle } from "../components/common";
import { Notice, PageHeader } from "../components/ui";
import { dateText, entryText } from "../entry-text";
import { useScrollToHash } from "../scroll";
import "./WeeklyListPage.css";

function statusLine(data: WeeklyList): JSX.Element {
  const scan = data.last_scan;
  if (scan === null) {
    return <p className="weekly-status">No scans yet</p>;
  }
  const failed =
    data.sources.failed > 0 ? (
      <>
        {", "}
        <Link to="/sources?status=failed">{`${data.sources.failed} failed`}</Link>
      </>
    ) : null;
  if (scan.status === "running") {
    return (
      <p className="weekly-status">
        {`Scan running since ${formatDate(scan.started_at)} · ${data.sources.total} sources`}
        {failed}
      </p>
    );
  }
  return (
    <p className="weekly-status">
      {`Last scan ${formatDate(scan.finished_at ?? scan.started_at)} · ${data.sources.total} sources`}
      {failed}
      {` · ${scan.new_publications} new publications`}
    </p>
  );
}

function missingListReason(
  status: "running" | "failed" | "not_scanned" | "nothing_passed",
  scanDate: string,
): string {
  switch (status) {
    case "running":
      return "The scan is running now.";
    case "failed":
      return `The last scan, on ${scanDate}, did not finish. The next one starts on its own.`;
    case "not_scanned":
      return "No scan has run yet this week.";
    case "nothing_passed":
      return `The last scan, on ${scanDate}, found nothing that passed its checks.`;
  }
}

function Entry(props: { entry: ListEntryView }): JSX.Element {
  const entry = props.entry;
  const metaParts = [entry.publisher, entry.publisher_type];
  if (entry.country !== null) metaParts.push(countryName(entry.country));
  metaParts.push(dateText(entry));
  const facts: { term: string; value: string | null }[] = [
    { term: "What is new", value: entry.whats_new },
    { term: "Application", value: entry.application },
    { term: "Main limit", value: entry.main_limit },
  ];
  return (
    <article id={`at-entry-${entry.id}`} tabIndex={-1} className="ts-card weekly-entry">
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
      <p className="weekly-address">{entry.url}</p>
      {entry.notes.length > 0 ? (
        <ul className="weekly-notes">
          {entry.notes.map((note, index) => (
            <li key={index}>{note}</li>
          ))}
        </ul>
      ) : null}
      {entry.via !== null ? (
        <p className="weekly-via">
          {"Found through "}
          <a href={entry.via.url} target="_blank" rel="noreferrer">
            {entry.via.publisher}
          </a>
        </p>
      ) : null}
      <dl className="weekly-facts">
        {facts.map((fact) => (
          <div key={fact.term} className="weekly-fact">
            <dt>{fact.term}</dt>
            {fact.value !== null && fact.value !== "" ? (
              <dd>{fact.value}</dd>
            ) : (
              <dd className="ts-muted">None found on its page</dd>
            )}
          </div>
        ))}
      </dl>
      <p className="weekly-tech">
        <Link to={`/technologies/${entry.technology.id}`}>{entry.technology.name}</Link>
        {entry.technology.is_new ? <span className="ts-chip">New</span> : null}
        <span className="ts-chip">{entry.field}</span>
      </p>
      <p className="weekly-stages">
        {`Stage in this publication: ${entry.stage} · Technology's overall stage: ${entry.technology_stage}`}
      </p>
      <p className="weekly-scores">
        {`Score ${entry.score} of 100 · Advance ${entry.advance} · Movement ${entry.movement} · ` +
          `Reach ${entry.reach}`}
      </p>
      <ScoreHelp />
      <div className="weekly-foot">
        <CopyButton
          text={entryText(entry)}
          label={`Copy for email: ${entry.title_english ?? entry.title}`}
        />
        <p className="weekly-msf">{`Link to MSF: ${entry.technology.msf_link ?? "Not labelled yet"}`}</p>
      </div>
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
  usePageTitle(
    data !== undefined && data.week_start !== null
      ? `Weekly list, ${formatDate(data.week_start)}`
      : "Weekly list",
  );
  useScrollToHash(data !== undefined);

  const subtitle =
    data !== undefined && data.week_start !== null
      ? `Week of ${formatDate(data.week_start)} · ${data.entries.length} ${
          data.entries.length === 1 ? "publication" : "publications"
        }`
      : undefined;
  const weeks = data !== undefined ? [...data.weeks].sort((a, b) => b.localeCompare(a)) : [];
  const selectedWeek = week ?? data?.week_start ?? "";

  let notice: string | null = null;
  if (data !== undefined) {
    const scanDate =
      data.last_scan !== null
        ? formatDate(data.last_scan.finished_at ?? data.last_scan.started_at)
        : "";
    if (
      data.this_week.status !== "listed" &&
      data.week_start !== null &&
      data.week_start === weeks[0]
    ) {
      const reason = missingListReason(data.this_week.status, scanDate);
      notice =
        `There is no list yet for this week, ${formatDate(data.this_week.week_start)}. ` +
        `${reason} Showing the week of ${formatDate(data.week_start)} instead.`;
    } else if (data.last_scan?.status === "failed") {
      notice = `The last scan, on ${scanDate}, did not finish. The next one starts on its own.`;
    }
  }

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

      {data === undefined ? (
        <QueryState
          query={list}
          notFound={{
            message: "There is no list for that week.",
            to: "/",
            label: "Open the newest list",
          }}
        />
      ) : (
        <>
          {statusLine(data)}
          {notice !== null ? (
            <Notice>
              <p>{notice}</p>
            </Notice>
          ) : null}
          {data.entries.length === 0 ? (
            <p className="ts-muted">No list yet. The first scan makes one.</p>
          ) : (
            <>
              <nav className="weekly-overview" aria-label="Publications in this list">
                <ol>
                  {data.entries.map((entry) => (
                    <li key={entry.id}>
                      <span className="weekly-position">{entry.position}</span>
                      <Link to={{ search: searchParams.toString(), hash: `entry-${entry.id}` }}>
                        {entry.title_english ?? entry.title}
                      </Link>
                      <span className="weekly-overview-stage">{entry.stage}</span>
                      <span className="weekly-overview-score">{`Score ${entry.score}`}</span>
                    </li>
                  ))}
                </ol>
              </nav>
              <ol className="weekly-list">
                {data.entries.map((entry) => (
                  <li key={entry.id}>
                    <Entry entry={entry} />
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      )}
    </div>
  );
}
