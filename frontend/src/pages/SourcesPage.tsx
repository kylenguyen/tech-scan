import { useQuery } from "@tanstack/react-query";
import { useRef, type JSX } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { SourceStatus, SourceView } from "../api/types";
import { countryName, formatDate, QueryState, usePageTitle } from "../components/common";
import { NoMatch } from "../components/NoMatch";
import { Button, PageHeader } from "../components/ui";
import { matchesWords, useFilters } from "../filters";
import { KEEP_SCROLL } from "../scroll";
import { explainError } from "../source-errors";
import "./scan-pages.css";

const STATUSES: { code: SourceStatus; name: string; meaning: string; icon: string }[] = [
  {
    code: "failed",
    name: "Failed",
    meaning: "could not be read in the last scan",
    icon: "M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1ZM5 6.1 6.1 5 8 6.9 9.9 5 11 6.1 9.1 8l1.9 1.9L9.9 11 8 9.1 6.1 11 5 9.9 6.9 8Z",
  },
  {
    code: "quiet",
    name: "Quiet",
    meaning: "nothing new for 60 days",
    icon: "M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11ZM7.2 4.5h1.6v3.2l2.2 1.3-.8 1.3-3-1.8Z",
  },
  {
    code: "not_read",
    name: "Not read yet",
    meaning: "waiting for its first scan",
    icon: "M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Z",
  },
  {
    code: "working",
    name: "Working",
    meaning: "read without a problem",
    icon: "M6.4 12.6 1.9 8.1l1.4-1.4 3.1 3.1 6.3-6.3 1.4 1.4Z",
  },
];

function StatusMarkup(props: { code: SourceStatus }): JSX.Element {
  const status = STATUSES.find((item) => item.code === props.code) ?? STATUSES[0];
  return (
    <span className={`scan-status scan-status--${status.code}`}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d={status.icon} fill="currentColor" fillRule="evenodd" />
      </svg>
      {status.name}
    </span>
  );
}

function reasons(errors: string[]): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const error of errors) {
    const { what, wait } = explainError(error);
    const line = `${what} ${wait}`;
    if (!seen.has(line)) {
      seen.add(line);
      lines.push(line);
    }
  }
  return lines;
}

function sourceSubtitle(sources: SourceView[], rows: SourceView[]): string {
  const parts = [
    rows.length === sources.length
      ? `${sources.length} sources`
      : `${rows.length} of ${sources.length} sources`,
  ];
  for (const status of STATUSES) {
    const count = rows.filter((source) => source.status === status.code).length;
    if (count > 0) parts.push(`${count} ${status.name.toLowerCase()}`);
  }
  return parts.join(" · ");
}

export default function SourcesPage(): JSX.Element {
  usePageTitle("Sources");
  const filters = useFilters();
  const searchRef = useRef<HTMLInputElement>(null);
  const query = useQuery({ queryKey: ["sources"], queryFn: api.sources });
  const data = query.data;

  const q = filters.get("q");
  const status = filters.get("status");
  const country = filters.get("country");

  const rows =
    data === undefined
      ? []
      : data.sources.filter(
          (source) =>
            matchesWords(q, source.name) &&
            (status === "" || source.status === status) &&
            (country === "" || source.country === country),
        );
  const hidden =
    data === undefined || q === ""
      ? 0
      : data.sources.filter((source) => matchesWords(q, source.name)).length;
  const choices =
    status !== "" && country !== "" ? "status or country" : status !== "" ? "status" : "country";
  const countries =
    data === undefined
      ? []
      : Array.from(new Set(data.sources.map((source) => source.country))).sort((a, b) =>
          countryName(a).localeCompare(countryName(b)),
        );
  const shares =
    data === undefined
      ? []
      : countries
          .map((code) => {
            const sources = data.sources.filter((source) => source.country === code);
            return {
              code,
              name: countryName(code),
              working: sources.filter((source) => source.status === "working").length,
              total: sources.length,
            };
          })
          .sort(
            (a, b) =>
              a.working / a.total - b.working / b.total || a.name.localeCompare(b.name),
          );

  function showMatches(): void {
    filters.clear(["status", "country"]);
    searchRef.current?.focus();
  }

  function clearAll(): void {
    filters.clear(["q", "status", "country"]);
    searchRef.current?.focus();
  }

  return (
    <div className="scan-page">
      <PageHeader
        title="Sources"
        subtitle={
          data !== undefined ? (
            <span role="status">{sourceSubtitle(data.sources, rows)}</span>
          ) : undefined
        }
      />
      {data === undefined ? (
        <QueryState query={query} />
      ) : data.sources.length === 0 ? (
        <p className="ts-muted">There are no sources yet.</p>
      ) : (
        <>
          <dl className="scan-legend">
            {STATUSES.map((item) => (
              <div key={item.code}>
                <dt>
                  <StatusMarkup code={item.code} />
                </dt>
                <dd>{item.meaning}</dd>
              </div>
            ))}
          </dl>
          <section className="scan-countries">
            <h2 className="scan-heading">Working sources in each country</h2>
            <ul>
              {shares.map((item) => (
                <li key={item.code}>
                  <Link
                    to={{ search: `?country=${item.code}` }}
                    replace
                    state={KEEP_SCROLL}
                    aria-current={item.code === country ? "true" : undefined}
                  >
                    <span>{item.name}</span>{" "}
                    <span
                      className={item.working === 0 ? "scan-share scan-share--none" : "scan-share"}
                    >
                      {`${item.working} of ${item.total}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <div className="ts-filters">
            <div className="ts-field ts-field--search">
              <label htmlFor="sources-q">Find a source</label>
              <input
                ref={searchRef}
                id="sources-q"
                type="search"
                className="ts-input"
                value={q}
                onChange={(event) => filters.set("q", event.target.value)}
              />
            </div>
            <div className="ts-field">
              <label htmlFor="sources-status">Status</label>
              <select
                id="sources-status"
                className="ts-select"
                value={status}
                onChange={(event) => filters.set("status", event.target.value)}
              >
                <option value="">All</option>
                {STATUSES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="ts-field">
              <label htmlFor="sources-country">Country</label>
              <select
                id="sources-country"
                className="ts-select"
                value={country}
                onChange={(event) => filters.set("country", event.target.value)}
              >
                <option value="">All</option>
                {countries.map((code) => (
                  <option key={code} value={code}>
                    {countryName(code)}
                  </option>
                ))}
              </select>
            </div>
            {q !== "" || status !== "" || country !== "" ? (
              <Button onClick={clearAll}>Clear all</Button>
            ) : null}
          </div>
          {rows.length === 0 ? (
            <NoMatch
              noun={{ one: "source", many: "sources" }}
              query={q}
              hidden={hidden}
              choices={choices}
              onShow={showMatches}
            />
          ) : (
            <table className="ts-table ts-table--stack">
              <caption className="visually-hidden">Sources</caption>
              <thead>
                <tr>
                  <th scope="col">Source</th>
                  <th scope="col">Status</th>
                  <th scope="col">Type</th>
                  <th scope="col">Country</th>
                  <th scope="col">Last new item</th>
                  <th scope="col">Note</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((source) => (
                  <tr key={source.id}>
                    <th scope="row">
                      <a href={source.homepage} target="_blank" rel="noreferrer">
                        {source.name}
                      </a>
                      {source.status === "failed" ? (
                        <div className="scan-reason">
                          {reasons(source.errors).map((line, index) => (
                            <p key={index}>{line}</p>
                          ))}
                          <details className="ts-help">
                            <summary>Technical detail</summary>
                            <ul>
                              {source.errors.map((error, index) => (
                                <li key={index}>{error}</li>
                              ))}
                            </ul>
                          </details>
                        </div>
                      ) : null}
                    </th>
                    <td className="ts-cell-lead">
                      <StatusMarkup code={source.status} />
                    </td>
                    <td data-label="Type">{source.type}</td>
                    <td data-label="Country">{countryName(source.country)}</td>
                    <td data-label="Last new item" className="scan-date">
                      {formatDate(source.last_new_at)}
                    </td>
                    <td
                      data-label="Note"
                      className={
                        source.note !== null && source.note !== "" ? undefined : "ts-cell-empty"
                      }
                    >
                      {source.note !== null && source.note !== "" ? source.note : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}
