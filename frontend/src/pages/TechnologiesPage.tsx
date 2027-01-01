import { useQuery } from "@tanstack/react-query";
import type { JSX } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../api/client";
import type { TechnologyRow } from "../api/types";
import { formatDate, QueryState, usePageTitle } from "../components/common";
import { Stage } from "../components/Stage";
import { PageHeader } from "../components/ui";
import { matchesWords, useFilters } from "../filters";
import "./scan-pages.css";

function byLatest(a: TechnologyRow, b: TechnologyRow): number {
  if (a.latest_at !== null && b.latest_at !== null) {
    return Date.parse(b.latest_at) - Date.parse(a.latest_at);
  }
  if (a.latest_at !== null) return -1;
  if (b.latest_at !== null) return 1;
  return a.name.localeCompare(b.name);
}

export default function TechnologiesPage(): JSX.Element {
  const location = useLocation();
  const filters = useFilters();
  const q = filters.get("q");
  const field = filters.get("field");
  const query = useQuery({ queryKey: ["technologies"], queryFn: api.technologies });
  const data = query.data;
  usePageTitle("Technologies");

  const fields =
    data === undefined
      ? []
      : Array.from(new Set(data.technologies.map((item) => item.field))).sort((a, b) =>
          a.localeCompare(b),
        );
  const rows =
    data === undefined
      ? []
      : data.technologies
          .filter(
            (item) =>
              (field === "" || item.field === field) &&
              matchesWords(q, `${item.name} ${item.description ?? ""}`),
          )
          .sort(byLatest);

  const subtitle =
    data === undefined
      ? undefined
      : rows.length === data.technologies.length
        ? `${data.technologies.length} followed`
        : `${rows.length} of ${data.technologies.length} followed`;

  function chooseField(value: string): void {
    filters.set("field", value);
  }

  return (
    <div className="scan-page">
      <PageHeader
        title="Technologies"
        subtitle={subtitle !== undefined ? <span role="status">{subtitle}</span> : undefined}
      />

      {data === undefined ? (
        <QueryState query={query} />
      ) : (
        <>
          <div className="ts-filters">
            <div className="ts-field ts-field--search">
              <label htmlFor="technologies-q">Find a technology</label>
              <input
                id="technologies-q"
                type="search"
                className="ts-input"
                value={q}
                onChange={(event) => filters.set("q", event.target.value)}
              />
            </div>
            <div className="ts-field">
              <label htmlFor="technologies-field">Field</label>
              <select
                id="technologies-field"
                className="ts-select"
                value={field}
                onChange={(event) => chooseField(event.target.value)}
              >
                <option value="">All fields</option>
                {fields.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {rows.length === 0 ? (
            <p className="ts-muted">No technology matches.</p>
          ) : (
            <table className="ts-table ts-table--stack">
              <caption className="visually-hidden">Followed technologies</caption>
              <thead>
                <tr>
                  <th scope="col">Technology</th>
                  <th scope="col">Overall stage</th>
                  <th scope="col">Field</th>
                  <th scope="col">Link to MSF</th>
                  <th scope="col" className="ts-num">
                    Publications
                  </th>
                  <th scope="col">Latest</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">
                      <Link to={`/technologies/${row.id}`} state={{ from: location.search }}>
                        {row.name}
                      </Link>
                      {row.is_new ? <span className="ts-chip ts-chip--new scan-new">New</span> : null}
                    </th>
                    <td className="ts-cell-lead">
                      <Stage name={row.stage} />
                    </td>
                    <td data-label="Field">{row.field}</td>
                    <td data-label="Link to MSF">{row.msf_link ?? "Not labelled yet"}</td>
                    <td className="ts-num" data-label="Publications">
                      {row.publications}
                    </td>
                    <td className="scan-date" data-label="Latest">
                      {formatDate(row.latest_at)}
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
