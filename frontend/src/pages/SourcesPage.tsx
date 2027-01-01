import { useQuery } from "@tanstack/react-query";
import type { JSX } from "react";
import { api } from "../api/client";
import type { SourceStatus, SourceView } from "../api/types";
import { countryName, ErrorState, formatDate, LoadingState } from "../components/common";
import { PageHeader } from "../components/ui";
import "./scan-pages.css";

const STATUS_TEXT: Record<SourceStatus, string> = {
  failed: "Failed",
  quiet: "Quiet",
  not_read: "Not read yet",
  working: "Working",
};

function sourceSubtitle(sources: SourceView[]): string {
  const failed = sources.filter((item) => item.status === "failed").length;
  const quiet = sources.filter((item) => item.status === "quiet").length;
  const parts = [`${sources.length} sources`];
  if (failed > 0) parts.push(`${failed} failed`);
  if (quiet > 0) parts.push(`${quiet} quiet`);
  return parts.join(" · ");
}

export default function SourcesPage(): JSX.Element {
  const query = useQuery({ queryKey: ["sources"], queryFn: api.sources });
  const data = query.data;

  return (
    <div className="scan-page">
      <PageHeader
        title="Sources"
        subtitle={data !== undefined ? sourceSubtitle(data.sources) : undefined}
      />
      {query.isPending ? (
        <LoadingState />
      ) : query.error ? (
        <ErrorState error={query.error} />
      ) : data !== undefined ? (
        <>
          <div className="scan-table-wrap">
            <table className="ts-table scan-table">
              <caption className="visually-hidden">Sources</caption>
              <thead>
                <tr>
                  <th scope="col">Source</th>
                  <th scope="col">Type</th>
                  <th scope="col">Country</th>
                  <th scope="col">Status</th>
                  <th scope="col">Last new item</th>
                  <th scope="col">Note</th>
                </tr>
              </thead>
              <tbody>
                {data.sources.map((source) => (
                  <tr key={source.id}>
                    <th scope="row">
                      <a href={source.homepage} target="_blank" rel="noreferrer">
                        {source.name}
                      </a>
                    </th>
                    <td>{source.type}</td>
                    <td>{countryName(source.country)}</td>
                    <td>
                      <span className={`scan-status scan-status-${source.status}`}>
                        {STATUS_TEXT[source.status]}
                      </span>
                      {source.status === "failed" && source.errors.length > 0 ? (
                        <ul className="scan-source-errors">
                          {source.errors.map((error, index) => (
                            <li key={index}>{error}</li>
                          ))}
                        </ul>
                      ) : null}
                    </td>
                    <td>{formatDate(source.last_new_at)}</td>
                    <td>{source.note !== null && source.note !== "" ? source.note : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ts-muted scan-source-note">
            Failed: could not be read in the last scan. Quiet: nothing new for 60 days.
          </p>
        </>
      ) : null}
    </div>
  );
}
