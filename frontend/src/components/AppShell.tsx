import type { JSX } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation } from "react-router-dom";
import { api } from "../api/client";
import type { WeeklyList } from "../api/types";
import { useAuth } from "../auth";
import { useScrollToTop } from "../scroll";
import { formatDate } from "./common";
import { Button } from "./ui";

/** The last scan, in the sidebar of a wide screen. Narrower screens have it on the weekly list itself. */
function ScanStatus(props: { list: WeeklyList }): JSX.Element {
  const scan = props.list.last_scan;
  const { failed } = props.list.sources;
  if (scan === null) return <p className="ts-side-scan">No scans yet</p>;
  return (
    <div className="ts-side-scan">
      <p className="ts-side-scan-title">
        {scan.status === "running"
          ? `Scan running since ${formatDate(scan.started_at)}`
          : `Last scan ${formatDate(scan.finished_at ?? scan.started_at)}`}
      </p>
      {scan.status !== "running" ? (
        <p>{scan.status === "failed" ? "Did not finish" : `${scan.new_publications} new publications`}</p>
      ) : null}
      {failed > 0 ? (
        <p>
          <Link to="/sources?status=failed">
            {`${failed} ${failed === 1 ? "source" : "sources"} failed`}
          </Link>
        </p>
      ) : null}
    </div>
  );
}

export function AppShell(): JSX.Element {
  const { user, signOut } = useAuth();
  useScrollToTop();
  const { pathname } = useLocation();
  // The same queries as the pages, so the sidebar adds no request on a page that already makes one.
  const list = useQuery({ queryKey: ["list", null], queryFn: () => api.weeklyList(null) }).data;
  const technologies = useQuery({ queryKey: ["technologies"], queryFn: api.technologies }).data;

  const pages = [
    { to: "/", name: "Weekly list", current: pathname === "/", count: list?.entries.length },
    {
      to: "/technologies",
      name: "Technologies",
      current: pathname.startsWith("/technologies"),
      count: technologies?.technologies.length,
    },
    { to: "/sources", name: "Sources", current: pathname === "/sources", count: list?.sources.total },
  ];

  return (
    <div className="ts-app">
      <a className="ts-skip-link" href="#main">
        Skip to content
      </a>
      <header className="ts-side">
        <Link to="/" className="ts-brand">
          Tech Scan
        </Link>
        <nav className="ts-side-nav" aria-label="Main">
          {pages.map((page) => (
            <Link key={page.to} to={page.to} aria-current={page.current ? "page" : undefined}>
              {page.name}
              {page.count !== undefined ? (
                <span className="ts-side-count" aria-hidden="true">
                  {page.count}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        {list !== undefined ? <ScanStatus list={list} /> : null}
        <div className="ts-user-menu">
          <span className="ts-user">
            <span className="ts-user-name">{user?.username}</span>
            {user && user.username.toLowerCase() !== user.role ? (
              <span className="ts-user-role">{user.role}</span>
            ) : null}
          </span>
          <Button variant="ghost" onClick={() => void signOut()}>Sign out</Button>
        </div>
      </header>
      <main id="main" className="ts-main">
        <Outlet />
      </main>
      <nav className="ts-bottom-nav" aria-label="Quick navigation">
        {pages.map((page) => (
          <Link key={page.to} to={page.to} aria-current={page.current ? "page" : undefined}>
            {page.name}
          </Link>
        ))}
      </nav>
    </div>
  );
}
