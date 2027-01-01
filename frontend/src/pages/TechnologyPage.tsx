import { useQuery } from "@tanstack/react-query";
import type { JSX } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import type { TechnologyPublication } from "../api/types";
import { countryName, ErrorState, formatDate, LoadingState } from "../components/common";
import { PageHeader } from "../components/ui";
import "./scan-pages.css";

function Publication(props: { item: TechnologyPublication }): JSX.Element {
  const item = props.item;
  const meta = [item.publisher];
  if (item.country !== null) meta.push(countryName(item.country));
  if (item.published_at !== null) meta.push(formatDate(item.published_at));
  return (
    <article className="ts-card scan-publication">
      <h3 className="scan-publication-title">
        <a href={item.url} target="_blank" rel="noreferrer">
          {item.title}
        </a>
      </h3>
      {item.title_english !== null ? (
        <p className="scan-english">{`In English: ${item.title_english}`}</p>
      ) : null}
      <p className="scan-publication-meta ts-muted">{meta.join(" · ")}</p>
      <p>{item.summary}</p>
      <p className="scan-publication-score">{`Score ${item.score} of 100`}</p>
      {item.listed_week !== null ? (
        <p className="scan-listed">
          <Link to={`/?week=${item.listed_week}`}>
            {`On the list of ${formatDate(item.listed_week)}`}
          </Link>
        </p>
      ) : !item.checked ? (
        <p className="ts-muted">Not checked against its page</p>
      ) : null}
    </article>
  );
}

export default function TechnologyPage(): JSX.Element {
  const params = useParams();
  const id = Number(params.id);
  const query = useQuery({
    queryKey: ["technology", id],
    queryFn: () => api.technology(id),
  });
  const data = query.data;

  if (query.isPending) {
    return (
      <div className="scan-page">
        <LoadingState />
      </div>
    );
  }

  if (query.error) {
    return (
      <div className="scan-page">
        <p>
          <Link to="/technologies" className="scan-back">
            All technologies
          </Link>
        </p>
        <ErrorState error={query.error} />
      </div>
    );
  }

  if (data === undefined) {
    return (
      <div className="scan-page">
        <LoadingState />
      </div>
    );
  }

  const msfLink = data.msf_link ?? "Not labelled yet";
  return (
    <div className="scan-page">
      <PageHeader
        before={
          <Link to="/technologies" className="scan-back">
            All technologies
          </Link>
        }
        title={data.name}
        subtitle={data.description ?? "Not described yet"}
      />
      <p className="scan-tech-facts">
        {`Field: ${data.field} · Stage: ${data.stage} · Link to MSF: ${msfLink}`}
      </p>
      <section className="ts-section">
        <h2>{`Publications (${data.publications})`}</h2>
        {data.items.length === 0 ? (
          <p className="ts-muted">No publications yet.</p>
        ) : (
          <div className="scan-publications">
            {data.items.map((item) => (
              <Publication key={item.id} item={item} />
            ))}
          </div>
        )}
        {data.publications > data.items.length ? (
          <p className="ts-muted scan-latest-note">Showing the latest 100.</p>
        ) : null}
      </section>
    </div>
  );
}
