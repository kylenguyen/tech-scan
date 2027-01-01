import { useQuery } from "@tanstack/react-query";
import type { JSX } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { TechnologyRow } from "../api/types";
import { ErrorState, formatDate, LoadingState } from "../components/common";
import { PageHeader } from "../components/ui";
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
  const [searchParams, setSearchParams] = useSearchParams();
  const field = searchParams.get("field") ?? "";
  const query = useQuery({ queryKey: ["technologies"], queryFn: api.technologies });
  const data = query.data;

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
          .filter((item) => field === "" || item.field === field)
          .sort(byLatest);

  function chooseField(value: string): void {
    const next = new URLSearchParams(searchParams);
    if (value === "") next.delete("field");
    else next.set("field", value);
    setSearchParams(next);
  }

  return (
    <div className="scan-page">
      <PageHeader
        title="Technologies"
        subtitle={data !== undefined ? `${data.technologies.length} followed` : undefined}
        actions={
          data !== undefined ? (
            <div className="ts-field scan-field">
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
          ) : undefined
        }
      />

      {query.isPending ? (
        <LoadingState />
      ) : query.error ? (
        <ErrorState error={query.error} />
      ) : data !== undefined ? (
        <div className="scan-table-wrap">
          <table className="ts-table scan-table">
            <caption className="visually-hidden">Followed technologies</caption>
            <thead>
              <tr>
                <th scope="col">Technology</th>
                <th scope="col">Field</th>
                <th scope="col">Stage</th>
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
                    <Link to={`/technologies/${row.id}`}>{row.name}</Link>
                    {row.is_new ? <span className="ts-chip scan-new">New</span> : null}
                  </th>
                  <td>{row.field}</td>
                  <td>{row.stage}</td>
                  <td>{row.msf_link ?? "Not labelled yet"}</td>
                  <td className="ts-num">{row.publications}</td>
                  <td>{formatDate(row.latest_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
