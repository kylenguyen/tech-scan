import { useEffect, useState, type JSX } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { SgdsButton } from "@govtechsg/sgds-web-component/react";
import { api, type LibraryParams } from "../api/client";
import type { InitiativeSummary, Meta } from "../api/types";
import {
  countryName,
  ErrorState,
  formatDate,
  LoadingState,
  nameFor,
  PillarBadges,
  useMeta,
} from "../components/common";
import "./LibraryPage.css";

const PAGE_SIZE = 25;

type Sort = "priority" | "recent" | "name";

function parseSort(value: string | null): Sort {
  return value === "recent" || value === "name" ? value : "priority";
}

function parsePage(value: string | null): number {
  const parsed = value === null ? 1 : Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function labelCell(item: InitiativeSummary, meta: Meta): JSX.Element {
  if (item.label !== null) {
    return <>{nameFor(meta.labels, item.label)}</>;
  }
  if (item.suggested_label !== null) {
    return (
      <span className="ts-muted">
        Suggested: {nameFor(meta.labels, item.suggested_label)}
      </span>
    );
  }
  return <>—</>;
}

export default function LibraryPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const metaQuery = useMeta();

  const q = searchParams.get("q") ?? "";
  const pillar = searchParams.get("pillar") ?? "";
  const country = searchParams.get("country") ?? "";
  const stage = searchParams.get("stage") ?? "";
  const tech = searchParams.get("tech") ?? "";
  const label = searchParams.get("label") ?? "";
  const sort = parseSort(searchParams.get("sort"));
  const page = parsePage(searchParams.get("page"));

  const params: LibraryParams = { sort, page, page_size: PAGE_SIZE };
  if (q !== "") params.q = q;
  if (pillar !== "") params.pillar = pillar;
  if (country !== "") params.country = country;
  if (stage !== "") params.stage = stage;
  if (tech !== "") params.tech = tech;
  if (label !== "") params.label = label;

  const initiativesQuery = useQuery({
    queryKey: ["initiatives", params],
    queryFn: () => api.initiatives(params),
  });

  const [search, setSearch] = useState(q);

  useEffect(() => {
    setSearch(q);
  }, [q]);

  useEffect(() => {
    if (search === q) return;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (search === "") next.delete("q");
      else next.set("q", search);
      next.delete("page");
      setSearchParams(next);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, q, searchParams, setSearchParams]);

  function updateFilter(key: string, value: string): void {
    const next = new URLSearchParams(searchParams);
    if (value === "") next.delete(key);
    else next.set(key, value);
    next.delete("page");
    setSearchParams(next);
  }

  function goToPage(nextPage: number): void {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) next.delete("page");
    else next.set("page", String(nextPage));
    setSearchParams(next);
  }

  function clearFilters(): void {
    setSearchParams(new URLSearchParams());
  }

  const meta = metaQuery.data;
  const result = initiativesQuery.data;

  return (
    <div className="library-page">
      <h1 className="ts-page-title">Library</h1>
      {metaQuery.isPending ? (
        <LoadingState />
      ) : metaQuery.error ? (
        <ErrorState error={metaQuery.error} />
      ) : meta ? (
        <>
          <div className="library-filters">
            <div className="ts-field">
              <label htmlFor="library-search">Search</label>
              <input
                id="library-search"
                className="ts-input"
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="ts-field">
              <label htmlFor="library-pillar">Pillar</label>
              <select
                id="library-pillar"
                className="ts-select"
                value={pillar}
                onChange={(event) => updateFilter("pillar", event.target.value)}
              >
                <option value="">All</option>
                {meta.pillars.map((option) => (
                  <option key={option.code} value={option.code}>
                    {nameFor(meta.pillars, option.code)}
                  </option>
                ))}
              </select>
            </div>
            <div className="ts-field">
              <label htmlFor="library-country">Country</label>
              <select
                id="library-country"
                className="ts-select"
                value={country}
                onChange={(event) => updateFilter("country", event.target.value)}
              >
                <option value="">All</option>
                {meta.countries.map((code) => (
                  <option key={code} value={code}>
                    {countryName(code)}
                  </option>
                ))}
              </select>
            </div>
            <div className="ts-field">
              <label htmlFor="library-stage">Stage</label>
              <select
                id="library-stage"
                className="ts-select"
                value={stage}
                onChange={(event) => updateFilter("stage", event.target.value)}
              >
                <option value="">All</option>
                {meta.stages.map((option) => (
                  <option key={option.code} value={option.code}>
                    {nameFor(meta.stages, option.code)}
                  </option>
                ))}
              </select>
            </div>
            <div className="ts-field">
              <label htmlFor="library-tech">Technology</label>
              <select
                id="library-tech"
                className="ts-select"
                value={tech}
                onChange={(event) => updateFilter("tech", event.target.value)}
              >
                <option value="">All</option>
                {meta.tech_types.map((option) => (
                  <option key={option.code} value={option.code}>
                    {nameFor(meta.tech_types, option.code)}
                  </option>
                ))}
              </select>
            </div>
            <div className="ts-field">
              <label htmlFor="library-label">Label</label>
              <select
                id="library-label"
                className="ts-select"
                value={label}
                onChange={(event) => updateFilter("label", event.target.value)}
              >
                <option value="">All</option>
                <option value="unlabelled">Unlabelled</option>
                {meta.labels.map((option) => (
                  <option key={option.code} value={option.code}>
                    {nameFor(meta.labels, option.code)}
                  </option>
                ))}
              </select>
            </div>
            <div className="ts-field">
              <label htmlFor="library-sort">Sort by</label>
              <select
                id="library-sort"
                className="ts-select"
                value={sort}
                onChange={(event) => updateFilter("sort", event.target.value)}
              >
                <option value="priority">Priority</option>
                <option value="recent">Newest</option>
                <option value="name">Name</option>
              </select>
            </div>
          </div>

          {initiativesQuery.isPending ? (
            <LoadingState />
          ) : initiativesQuery.error ? (
            <ErrorState error={initiativesQuery.error} />
          ) : result ? (
            result.items.length === 0 ? (
              <div className="library-empty">
                <p>No initiatives match these filters.</p>
                <SgdsButton variant="outline" onClick={clearFilters}>
                  Clear filters
                </SgdsButton>
              </div>
            ) : (
              <>
                <div className="library-table-wrap">
                  <table className="ts-table">
                    <caption className="visually-hidden">Initiatives</caption>
                    <thead>
                      <tr>
                        <th scope="col">Name</th>
                        <th scope="col">Country</th>
                        <th scope="col">Pillars</th>
                        <th scope="col">Stage</th>
                        <th scope="col">Priority</th>
                        <th scope="col">Label</th>
                        <th scope="col">First seen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <Link to={`/initiatives/${item.id}`}>{item.name}</Link>
                          </td>
                          <td>{countryName(item.country)}</td>
                          <td>
                            <PillarBadges codes={item.pillars} />
                          </td>
                          <td>{nameFor(meta.stages, item.stage)}</td>
                          <td>
                            {item.priority === null ? "—" : item.priority.toFixed(1)}
                          </td>
                          <td>{labelCell(item, meta)}</td>
                          <td>{formatDate(item.first_seen_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="library-pagination">
                  <p className="library-summary">
                    Showing {(result.page - 1) * result.page_size + 1}–
                    {Math.min(result.page * result.page_size, result.total)} of{" "}
                    {result.total}
                  </p>
                  <div className="library-pagination-controls">
                    <SgdsButton
                      variant="outline"
                      disabled={result.page <= 1}
                      aria-disabled={result.page <= 1 ? "true" : "false"}
                      onClick={() => goToPage(result.page - 1)}
                    >
                      Previous
                    </SgdsButton>
                    <SgdsButton
                      variant="outline"
                      disabled={result.page * result.page_size >= result.total}
                      aria-disabled={
                        result.page * result.page_size >= result.total ? "true" : "false"
                      }
                      onClick={() => goToPage(result.page + 1)}
                    >
                      Next
                    </SgdsButton>
                  </div>
                </div>
              </>
            )
          ) : null}
        </>
      ) : null}
    </div>
  );
}
