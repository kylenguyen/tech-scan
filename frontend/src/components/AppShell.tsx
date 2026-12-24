import type { JSX } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation } from "react-router-dom";
import { SgdsMainnav, SgdsMainnavItem } from "@govtechsg/sgds-web-component/react";
import { api } from "../api/client";
import { useAuth } from "../auth";
import { Button } from "./ui";

export function AppShell(): JSX.Element {
  const { user, signOut } = useAuth();
  const { pathname } = useLocation();
  const { data: queue } = useQuery({ queryKey: ["queue"], queryFn: api.queue });
  const reviewLabel = queue ? `Review (${queue.total - queue.done})` : "Review";
  const isOverview = pathname === "/";
  const isReview = pathname === "/review";
  const isLibrary = pathname === "/library" || pathname.startsWith("/initiatives/");

  return (
    <>
      <a className="ts-skip-link" href="#main">
        Skip to content
      </a>
      <SgdsMainnav brandHref="/" expand="lg">
        <span slot="brand">Tech Scan</span>
        <SgdsMainnavItem active={isOverview}>
          <Link to="/">Overview</Link>
        </SgdsMainnavItem>
        <SgdsMainnavItem active={isReview}>
          <Link to="/review">{reviewLabel}</Link>
        </SgdsMainnavItem>
        <SgdsMainnavItem active={isLibrary}>
          <Link to="/library">Library</Link>
        </SgdsMainnavItem>
        <div slot="end" className="ts-user-menu">
          <span className="ts-user">
            <span className="ts-user-name">{user?.username}</span>
            <span className="ts-user-role">{user?.role}</span>
          </span>
          <Button variant="ghost" onClick={() => void signOut()}>Sign out</Button>
        </div>
      </SgdsMainnav>
      <main id="main" className="ts-container ts-main">
        <Outlet />
      </main>
      <nav className="ts-bottom-nav" aria-label="Quick navigation">
        <Link to="/" aria-current={isOverview ? "page" : undefined}>Overview</Link>
        <Link to="/review" aria-current={isReview ? "page" : undefined}>{reviewLabel}</Link>
        <Link to="/library" aria-current={isLibrary ? "page" : undefined}>Library</Link>
      </nav>
    </>
  );
}
