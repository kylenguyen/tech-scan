import { useEffect, useState, type JSX } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, type LibraryParams } from "../api/client";
import type { InitiativeSummary, Kind, Meta } from "../api/types";
import { Button, LabelBadge, PageHeader } from "../components/ui";
import {
  countryName,
  ErrorState,
  formatDate,
  KindTag,
  LoadingState,
  nameFor,
  PillarBadges,
  pillarOptionLabel,
  progressName,
  useMeta,
} from "../components/common";
import "./LibraryPage.css";

const PAGE_SIZE = 25;

type Sort = "priority" | "recent" | "name";

function parseSort(value: string | null): Sort {
  return value === "recent" || value === "name" ? value : "priority";
}

function parseKind(value: string | null): Kind | "" {
  return value === "initiative" || value === "technology" ? value : "";
}

/** Filters that mean nothing for one kind, removed when switching to it. */
const NOT_FOR_KIND: Record<Kind, string[]> = {
  initiative: ["tech_area", "problem"],
  technology: ["stage"],
};

const COUNT_NOUNS: Record<Kind | "", [one: string, many: string]> = {
  "": ["item", "items"],
  initiative: ["initiative", "initiatives"],
  technology: ["new technology", "new technologies"],
};

function parsePage(value: string | null): number {
  const parsed = value === null ? 1 : Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function labelCell(item: InitiativeSummary, meta: Meta): JSX.Element {
  if (item.label !== null) {
    return <LabelBadge code={item.label} name={nameFor(meta.labels, item.label)} />;
  }
  if (item.suggested_label !== null) {
    return (
      <LabelBadge
        code={item.suggested_label}
        name={nameFor(meta.labels, item.suggested_label)}
        suggested
      />
    );
  }
  return <>—</>;
}

/** Page buttons to show: all pages when totalPages <= 7, else 1, last, and current ±1, with "gap" between runs. */
export function pageItems(current: number, totalPages: number): (number | "gap")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const pages = [1, totalPages, current - 1, current, current + 1]
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b)
    .filter((page, index, all) => index === 0 || page !== all[index - 1]);
  const items: (number | "gap")[] = [];
  pages.forEach((page, index) => {
    if (index > 0 && page - pages[index - 1] > 1) items.push("gap");
    items.push(page);
  });
  return items;
}

export default function LibraryPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const metaQuery = useMeta();

  const q = searchParams.get("q") ?? "";
  const pillar = searchParams.get("pillar") ?? "";
  const country = searchParams.get("country") ?? "";
  const stage = searchParams.get("stage") ?? "";
  const tech = searchParams.get("tech") ?? "";
  const kind = parseKind(searchParams.get("kind"));
  const techArea = searchParams.get("tech_area") ?? "";
  const problem = searchParams.get("problem") ?? "";
  const label = searchParams.get("label") ?? "";
  const sort = parseSort(searchParams.get("sort"));
  const page = parsePage(searchParams.get("page"));

  const params: LibraryParams = { sort, page, page_size: PAGE_SIZE };
  if (q !== "") params.q = q;
  if (pillar !== "") params.pillar = pillar;
  if (country !== "") params.country = country;
  if (stage !== "") params.stage = stage;
  if (tech !== "") params.tech = tech;
  if (kind !== "") params.kind = kind;
  if (techArea !== "") params.tech_area = techArea;
  if (problem !== "") params.problem = problem;
  if (label !== "") params.label = label;

  const initiativesQuery = useQuery({
    queryKey: ["initiatives", params],
    queryFn: () => api.initiatives(params),
  });

  const [search, setSearch] = useState(q);
  const [filtersOpen, setFiltersOpen] = useState(
    () =>
      !(
        typeof window.matchMedia === "function" &&
        window.matchMedia("(max-width: 767px)").matches
      ),
  );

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

  function chooseKind(value: Kind | ""): void {
    const next = new URLSearchParams(searchParams);
    if (value === "") next.delete("kind");
    else {
      next.set("kind", value);
      for (const key of NOT_FOR_KIND[value]) next.delete(key);
    }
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
    setSearchParams(new URLSearchParams(kind === "" ? {} : { kind }));
  }

  const meta = metaQuery.data;
  const result = initiativesQuery.data;
  const activeCount = [q, pillar, country, stage, tech, techArea, problem, label].filter(
    (value) => value !== "",
  ).length;
  const activeFilters: { key: string; text: string }[] = [];
  if (meta) {
    if (q !== "") activeFilters.push({ key: "q", text: `Search: ${q}` });
    if (pillar !== "") {
      activeFilters.push({
        key: "pillar",
        text: `Pillar: ${pillarOptionLabel(pillar, nameFor(meta.pillars, pillar))}`,
      });
    }
    if (country !== "") {
      activeFilters.push({ key: "country", text: `Country: ${countryName(country)}` });
    }
    if (stage !== "") {
      activeFilters.push({ key: "stage", text: `Stage: ${nameFor(meta.stages, stage)}` });
    }
    if (tech !== "") {
      activeFilters.push({ key: "tech", text: `Technology: ${nameFor(meta.tech_types, tech)}` });
    }
    if (techArea !== "") {
      activeFilters.push({
        key: "tech_area",
        text: `Technology area: ${nameFor(meta.tech_areas, techArea)}`,
      });
    }
    if (problem !== "") {
      activeFilters.push({ key: "problem", text: `Problem: ${nameFor(meta.problems, problem)}` });
    }
    if (label !== "") {
      activeFilters.push({
        key: "label",
        text: `Label: ${label === "unlabelled" ? "Unlabelled" : nameFor(meta.labels, label)}`,
      });
    }
  }
  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.page_size)) : 1;

  return (
    <div className="library-page">
      <PageHeader title="Library" />
      {metaQuery.isPending ? (
        <LoadingState />
      ) : metaQuery.error ? (
        <ErrorState error={metaQuery.error} />
      ) : meta ? (
        <>
          <div className="library-kinds" role="group" aria-label="Show">
            {[{ code: "", name: "All" }, ...meta.kinds].map((option) => (
              <Button
                key={option.code}
                aria-pressed={kind === option.code}
                onClick={() => chooseKind(parseKind(option.code))}
              >
                {option.name}
              </Button>
            ))}
          </div>
          <div className="library-search ts-field">
            <label htmlFor="library-search">Search</label>
            <input
              id="library-search"
              type="search"
              className="ts-input"
              placeholder="Name, organisation or summary"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <details
            className="library-filters-panel"
            open={filtersOpen}
            onToggle={(event) => setFiltersOpen(event.currentTarget.open)}
          >
            <summary>Filters{activeCount > 0 ? ` (${activeCount})` : ""}</summary>
            <div className="library-filters">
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
                      {pillarOptionLabel(option.code, option.name)}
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
              {kind !== "initiative" ? (
                <>
                  <div className="ts-field">
                    <label htmlFor="library-problem">Problem</label>
                    <select
                      id="library-problem"
                      className="ts-select"
                      value={problem}
                      onChange={(event) => updateFilter("problem", event.target.value)}
                    >
                      <option value="">All</option>
                      {meta.problems.map((option) => (
                        <option key={option.code} value={option.code}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="ts-field">
                    <label htmlFor="library-tech-area">Technology area</label>
                    <select
                      id="library-tech-area"
                      className="ts-select"
                      value={techArea}
                      onChange={(event) => updateFilter("tech_area", event.target.value)}
                    >
                      <option value="">All</option>
                      {meta.tech_areas.map((option) => (
                        <option key={option.code} value={option.code}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : null}
              {kind !== "technology" ? (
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
              ) : null}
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
            </div>
          </details>

          {activeCount > 0 ? (
            <div className="library-active" aria-label="Active filters">
              {activeFilters.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  className="ts-chip library-chip"
                  aria-label={`Remove filter ${filter.text}`}
                  onClick={() => updateFilter(filter.key, "")}
                >
                  {filter.text} ×
                </button>
              ))}
              <Button variant="ghost" onClick={clearFilters}>
                Clear all
              </Button>
            </div>
          ) : null}

          {initiativesQuery.isPending ? (
            <LoadingState />
          ) : initiativesQuery.error ? (
            <ErrorState error={initiativesQuery.error} />
          ) : result ? (
            <>
              <div className="library-resultbar">
                <p className="library-count">
                  {result.total} {COUNT_NOUNS[kind][result.total === 1 ? 0 : 1]}
                </p>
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

              {result.items.length === 0 ? (
                <div className="library-empty">
                  <p>No {COUNT_NOUNS[kind][1]} match these filters.</p>
                  <Button onClick={clearFilters}>Clear filters</Button>
                </div>
              ) : (
                <>
                  <div className="library-table-wrap">
                    <table className="ts-table">
                      <caption className="visually-hidden">Library items</caption>
                      <thead>
                        <tr>
                          <th
                            scope="col"
                            aria-sort={sort === "name" ? "ascending" : undefined}
                          >
                            <button
                              type="button"
                              className="library-sort-button"
                              onClick={() => updateFilter("sort", "name")}
                            >
                              Name
                            </button>
                          </th>
                          <th scope="col">Country</th>
                          <th scope="col">Pillars</th>
                          <th scope="col">{kind === "technology" ? "Readiness" : "Stage"}</th>
                          <th
                            scope="col"
                            className="ts-num"
                            aria-sort={sort === "priority" ? "descending" : undefined}
                          >
                            <button
                              type="button"
                              className="library-sort-button"
                              onClick={() => updateFilter("sort", "priority")}
                            >
                              Priority
                            </button>
                          </th>
                          <th scope="col">Label</th>
                          <th
                            scope="col"
                            aria-sort={sort === "recent" ? "descending" : undefined}
                          >
                            <button
                              type="button"
                              className="library-sort-button"
                              onClick={() => updateFilter("sort", "recent")}
                            >
                              First seen
                            </button>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.items.map((item) => (
                          <tr
                            key={item.id}
                            className="library-row"
                            onClick={() => navigate(`/initiatives/${item.id}`)}
                          >
                            <td>
                              <Link to={`/initiatives/${item.id}`}>{item.name}</Link>
                              {kind === "" ? <KindTag kind={item.kind} /> : null}
                            </td>
                            <td>{countryName(item.country)}</td>
                            <td>
                              <PillarBadges codes={item.pillars} />
                            </td>
                            <td>{progressName(meta, item)}</td>
                            <td className="ts-num">
                              {item.priority === null ? "—" : item.priority.toFixed(1)}
                            </td>
                            <td>{labelCell(item, meta)}</td>
                            <td className="ts-nowrap">{formatDate(item.first_seen_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <nav className="library-pagination" aria-label="Pages">
                    <p className="library-summary">
                      Showing {(result.page - 1) * result.page_size + 1}–
                      {Math.min(result.page * result.page_size, result.total)} of{" "}
                      {result.total}
                    </p>
                    <div className="library-pagination-controls">
                      <Button
                        disabled={result.page <= 1}
                        onClick={() => goToPage(result.page - 1)}
                      >
                        Previous
                      </Button>
                      {pageItems(result.page, totalPages).map((entry, index) =>
                        entry === "gap" ? (
                          <span key={`gap-${index}`} className="library-gap">
                            …
                          </span>
                        ) : (
                          <Button
                            key={entry}
                            variant={entry === result.page ? "primary" : "outline"}
                            aria-current={entry === result.page ? "page" : undefined}
                            onClick={() => goToPage(entry)}
                          >
                            {entry}
                          </Button>
                        ),
                      )}
                      <Button
                        disabled={result.page >= totalPages}
                        onClick={() => goToPage(result.page + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  </nav>
                </>
              )}
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
