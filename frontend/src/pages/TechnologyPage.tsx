import { useQuery } from "@tanstack/react-query";
import type { JSX } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api } from "../api/client";
import type { TechnologyPublication } from "../api/types";
import { countryName, formatDate, QueryState, usePageTitle } from "../components/common";
import { CopyButton } from "../components/CopyButton";
import { ScoreHelp } from "../components/ScoreHelp";
import { Stage } from "../components/Stage";
import { PageHeader } from "../components/ui";
import { entryText } from "../entry-text";
import { byMonth } from "../months";
import "./scan-pages.css";

function Publication(props: { item: TechnologyPublication }): JSX.Element {
  const item = props.item;
  const meta = [item.publisher];
  if (item.country !== null) meta.push(countryName(item.country));
  if (item.published_at !== null) meta.push(formatDate(item.published_at));
  return (
    <article
      className={
        item.checked ? "ts-card scan-publication" : "scan-publication scan-publication--unchecked"
      }
    >
      <h3 className="scan-publication-title">
        <a href={item.url} target="_blank" rel="noreferrer">
          {item.title}
        </a>
      </h3>
      {item.title_english !== null ? (
        <p className="scan-english">{`In English: ${item.title_english}`}</p>
      ) : null}
      <p className="scan-publication-meta ts-muted">
        {item.checked ? <span className="scan-checked">Checked</span> : null}
        <span>{meta.join(" · ")}</span>
      </p>
      {item.checked && item.notes.length > 0 ? (
        <p className="scan-notes">{item.notes.join(". ")}</p>
      ) : null}
      {item.summary !== "" ? <p>{item.summary}</p> : null}
      {item.checked ? (
        <p>
          <strong>Main limit:</strong> {item.main_limit ?? "None found on its page"}
        </p>
      ) : null}
      <p className="scan-publication-score">
        <span>
          {item.stage !== null ? `Stage in this publication: ${item.stage} · ` : ""}
          {`Score ${item.score} of 100`}
        </span>
        {item.listed_week !== null ? (
          <>
            {" · "}
            <Link to={`/?week=${item.listed_week}#entry-${item.id}`}>
              {`On the list of ${formatDate(item.listed_week)}`}
            </Link>
          </>
        ) : null}
      </p>
      {item.checked ? (
        <p>
          <CopyButton
            text={entryText({ ...item, whats_new: item.summary })}
            label={`Copy for email: ${item.title_english ?? item.title}`}
          />
        </p>
      ) : null}
    </article>
  );
}

export default function TechnologyPage(): JSX.Element {
  const params = useParams();
  const id = Number(params.id);
  const state = useLocation().state as { from?: string } | null;
  const from = state?.from ?? "/technologies";
  const fromTechnologies = from.startsWith("/technologies");
  const backLabel = fromTechnologies ? "Back to technologies" : "Back to the weekly list";
  const unknownTo = fromTechnologies ? from : "/technologies";
  const query = useQuery({
    queryKey: ["technology", id],
    queryFn: () => api.technology(id),
  });
  const data = query.data;
  usePageTitle(data !== undefined ? data.name : "Technology");

  const checked = data === undefined ? [] : data.items.filter((item) => item.checked);
  const unchecked = data === undefined ? [] : data.items.filter((item) => !item.checked);
  const msfLink = data?.msf_link ?? "Not labelled yet";

  return (
    <div className="scan-page">
      <PageHeader
        before={
          <Link to={from} className="scan-back">
            {backLabel}
          </Link>
        }
        title={data !== undefined ? data.name : "Technology"}
        subtitle={data !== undefined ? (data.description ?? "Not described yet") : undefined}
      />
      {data === undefined ? (
        <QueryState
          query={query}
          notFound={{
            message: "Tech Scan does not follow that technology.",
            to: unknownTo,
            label: "See all technologies",
          }}
        />
      ) : (
        <>
          <dl className="scan-tech-facts">
            <div>
              <dt>Technology's overall stage</dt>
              <dd>
                <Stage name={data.stage} />
              </dd>
            </div>
            <div>
              <dt>Field</dt>
              <dd>{data.field}</dd>
            </div>
            <div>
              <dt>Link to MSF</dt>
              <dd>{msfLink}</dd>
            </div>
          </dl>
          <ScoreHelp />
          <section className="ts-section">
            <h2 className="scan-heading">{`Checked publications (${checked.length})`}</h2>
            {checked.length === 0 ? (
              <p className="ts-muted">
                None yet. Only publications chosen for a weekly list are checked.
              </p>
            ) : (
              <div className="scan-publications">
                {checked.map((item) => (
                  <Publication key={item.id} item={item} />
                ))}
              </div>
            )}
          </section>
          {unchecked.length > 0 ? (
            <section className="ts-section">
              <h2 className="scan-heading">{`Not checked (${unchecked.length})`}</h2>
              <p className="ts-muted">
                The scan has not compared these with their own pages, so read the original before
                you rely on one.
              </p>
              {byMonth(unchecked, new Date()).map((group, index) =>
                group.items.length === 0 ? (
                  <p key={group.key} className="scan-month ts-muted">{`${group.name}: none`}</p>
                ) : (
                  <details key={group.key} className="scan-month" open={index === 0}>
                    <summary>{`${group.name} (${group.items.length})`}</summary>
                    <div className="scan-publications">
                      {group.items.map((item) => (
                        <Publication key={item.id} item={item} />
                      ))}
                    </div>
                  </details>
                ),
              )}
            </section>
          ) : null}
          {data.publications > data.items.length ? (
            <p className="ts-muted scan-latest-note">
              {`Showing ${data.items.length} of ${data.publications}: the checked ones, then the latest, so the oldest month may be incomplete.`}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
