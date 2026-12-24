import type { JSX } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
  SgdsButton,
  SgdsMainnav,
  SgdsMainnavItem,
} from "@govtechsg/sgds-web-component/react";
import { api } from "../api/client";
import { useAuth } from "../auth";

export function AppShell(): JSX.Element {
  const { user, signOut } = useAuth();
  const { pathname } = useLocation();
  const { data: queue } = useQuery({ queryKey: ["queue"], queryFn: api.queue });
  const reviewLabel = queue ? `Review (${queue.total - queue.done})` : "Review";

  return (
    <>
      <a className="ts-skip-link" href="#main">
        Skip to content
      </a>
      <SgdsMainnav brandHref="/" expand="lg">
        <span slot="brand">Tech Scan</span>
        <SgdsMainnavItem active={pathname === "/"}>
          <Link to="/">Overview</Link>
        </SgdsMainnavItem>
        <SgdsMainnavItem active={pathname === "/review"}>
          <Link to="/review">{reviewLabel}</Link>
        </SgdsMainnavItem>
        <SgdsMainnavItem
          active={pathname === "/library" || pathname.startsWith("/initiatives/")}
        >
          <Link to="/library">Library</Link>
        </SgdsMainnavItem>
        <div slot="end">
          <span>{user?.username}</span>
          <span className="ts-muted">{user?.role}</span>
          <SgdsButton variant="ghost" onClick={() => void signOut()}>
            Sign out
          </SgdsButton>
        </div>
      </SgdsMainnav>
      <main id="main" className="ts-container">
        <Outlet />
      </main>
    </>
  );
}
