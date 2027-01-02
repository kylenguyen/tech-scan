import { useQuery } from "@tanstack/react-query";
import type { JSX, KeyboardEvent, MouseEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { ListEntryView, WeeklyList } from "../api/types";
import { CopyButton } from "../components/CopyButton";
import { ScoreHelp } from "../components/ScoreHelp";
import { Stage } from "../components/Stage";
import { countryName, formatDate, QueryState, usePageTitle } from "../components/common";
import { Notice, PageHeader } from "../components/ui";
import { dateText, entryText } from "../entry-text";
import { KEEP_SCROLL, useScrollToHash } from "../scroll";
import { useWide } from "../wide";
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

const PARTS = [
  { name: "Advance", key: "advance", max: 40 },
  { name: "Movement", key: "movement", max: 30 },
  { name: "Reach", key: "reach", max: 20 },
  { name: "Source", key: "source", max: 10 },
] as const;

function Entry(props: { entry: ListEntryView }): JSX.Element {
  const entry = props.entry;
  const { search } = useLocation();
  const metaParts = [entry.publisher, entry.publisher_type];
  if (entry.country !== null) metaParts.push(countryName(entry.country));
  metaParts.push(dateText(entry));
  const facts: { term: string; value: string | null }[] = [
    { term: "What is new", value: entry.whats_new },
    { term: "Application", value: entry.application },
    { term: "Main limit", value: entry.main_limit },
  ];
  return (
    <article id={`at-entry-${entry.id}`} tabIndex={-1} className="weekly-entry">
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
          <div
            key={fact.term}
            className={fact.term === "Main limit" ? "weekly-fact weekly-fact--limit" : "weekly-fact"}
          >
            <dt>{fact.term}</dt>
            {fact.value !== null && fact.value !== "" ? (
              <dd>{fact.value}</dd>
            ) : (
              <dd className="ts-muted">None found on its page</dd>
            )}
          </div>
        ))}
      </dl>
      <CopyButton
        text={entryText(entry)}
        label={`Copy for email: ${entry.title_english ?? entry.title}`}
      />
      <div className="weekly-evidence">
        <div className="weekly-scores">
          <p className="weekly-score">
            <span className="visually-hidden">Score </span>
            <strong>{entry.score}</strong> of 100
          </p>
          <dl className="weekly-parts">
            {PARTS.map((part) => {
              const points = entry.points[part.key];
              return (
                <div key={part.name}>
                  <dt>{part.name}</dt>
                  <dd>
                    <span className="weekly-bar" aria-hidden="true">
                      <span style={{ width: `${(points / part.max) * 100}%` }} />
                    </span>
                    <span className="weekly-points">{`${points} of ${part.max}`}</span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
        <dl className="weekly-about">
          <div>
            <dt>Technology</dt>
            <dd className="weekly-tech">
              <Link
                to={`/technologies/${entry.technology.id}`}
                state={{ from: `/${search}#entry-${entry.id}` }}
              >
                {entry.technology.name}
              </Link>
              {entry.technology.is_new ? <span className="ts-chip ts-chip--new">New</span> : null}
              <span className="ts-chip">{entry.field}</span>
            </dd>
          </div>
          <div>
            <dt>Stage in this publication</dt>
            <dd>
              <Stage name={entry.stage} />
            </dd>
          </div>
          <div>
            <dt>Technology's overall stage</dt>
            <dd>
              <Stage name={entry.technology_stage} />
            </dd>
          </div>
          <div>
            <dt>Link to MSF</dt>
            <dd>{entry.technology.msf_link ?? "Not labelled yet"}</dd>
          </div>
        </dl>
      </div>
      <ScoreHelp />
    </article>
  );
}

export default function WeeklyListPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const wide = useWide();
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

  const entries = data?.entries ?? [];
  const selected = entries.find((entry) => hash === `#entry-${entry.id}`) ?? entries[0];

  const entryAddress = (id: number) => ({ search: searchParams.toString(), hash: `entry-${id}` });

  /** A click made with the keyboard goes on to the entry's text. */
  function readEntry(event: MouseEvent, id: number): void {
    if (event.detail !== 0) return;
    event.preventDefault();
    void navigate(entryAddress(id), { replace: true });
  }

  /** How far an arrow key moves along the list, or 0 for any other key. */
  function stepOf(event: KeyboardEvent, back: string, forward: string): number {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return 0;
    return event.key === forward ? 1 : event.key === back ? -1 : 0;
  }

  function moveInList(event: KeyboardEvent<HTMLAnchorElement>, index: number): void {
    const step = stepOf(event, "ArrowUp", "ArrowDown");
    if (step === 0) return;
    event.preventDefault();
    const target = entries[index + step];
    if (target === undefined) return;
    const row = event.currentTarget.closest("li");
    const next = step === 1 ? row?.nextElementSibling : row?.previousElementSibling;
    next?.querySelector("a")?.focus();
    void navigate(entryAddress(target.id), { replace: true, state: KEEP_SCROLL });
  }

  function moveInEntry(event: KeyboardEvent): void {
    const step = stepOf(event, "ArrowLeft", "ArrowRight");
    if (step === 0 || selected === undefined) return;
    const target = entries[entries.indexOf(selected) + step];
    if (target === undefined) return;
    event.preventDefault();
    void navigate(entryAddress(target.id), { replace: true });
  }

  return (
    <div className={entries.length > 0 ? "weekly-page weekly-page--split" : "weekly-page"}>
      <div className="weekly-side">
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
            {data.week_start === (weeks[0] ?? null) && data.sources.countries_out.length > 0 ? (
              <p className="weekly-out">
                {"No working source in "}
                {data.sources.countries_out.map((code, index, all) => (
                  <span key={code}>
                    {index === 0 ? "" : index === all.length - 1 ? " or " : ", "}
                    <Link to={`/sources?country=${code}`}>{countryName(code)}</Link>
                  </span>
                ))}
                . Developments from there may be missing.
              </p>
            ) : null}
            {entries.length === 0 ? (
              <p className="ts-muted">No list yet. The first scan makes one.</p>
            ) : (
              <nav className="weekly-overview" aria-label="Publications in this list">
                <ol>
                  {entries.map((entry, index) => (
                    <li key={entry.id}>
                      <span className="weekly-position">{entry.position}</span>
                      <div className="weekly-row">
                        {/* Beside the list, choosing an entry changes the pane and leaves the page where it is. */}
                        <Link
                          to={entryAddress(entry.id)}
                          replace={wide}
                          state={wide ? KEEP_SCROLL : undefined}
                          aria-current={wide && entry === selected ? "true" : undefined}
                          onClick={wide ? (event) => readEntry(event, entry.id) : undefined}
                          onKeyDown={wide ? (event) => moveInList(event, index) : undefined}
                        >
                          {entry.title_english ?? entry.title}
                        </Link>
                        <span className="weekly-row-facts">
                          <span>{entry.publisher_type}</span>
                          {entry.cautions.map((caution, index) => (
                            <span key={index} className="weekly-care">
                              {caution}
                            </span>
                          ))}
                          <Stage name={entry.stage} />
                          <span>{entry.field}</span>
                        </span>
                      </div>
                      <span className="weekly-overview-score">
                        <span className="visually-hidden">Score </span>
                        {entry.score}
                      </span>
                    </li>
                  ))}
                </ol>
                {entries.length > 1 ? (
                  <p className="weekly-keys">
                    By keyboard: up and down change the entry, and Enter goes to its text. There,
                    left and right change it.
                  </p>
                ) : null}
              </nav>
            )}
          </>
        )}
      </div>
      {entries.length > 0 ? (
        <ol className="weekly-list" onKeyDown={wide ? moveInEntry : undefined}>
          {entries.map((entry) => (
            <li key={entry.id} className={entry === selected ? "weekly-selected" : undefined}>
              <Entry entry={entry} />
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
