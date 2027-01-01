import { useEffect, useRef, type JSX } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { SgdsMainnav, SgdsMainnavItem } from "@govtechsg/sgds-web-component/react";
import { useAuth } from "../auth";
import { useScrollToTop } from "../scroll";
import { Button } from "./ui";

export function AppShell(): JSX.Element {
  const { user, signOut } = useAuth();
  useScrollToTop();
  const { pathname } = useLocation();
  const isWeekly = pathname === "/";
  const isTechnologies = pathname.startsWith("/technologies");
  const isSources = pathname === "/sources";
  const nav = useRef<HTMLElement & { hide(): Promise<void> }>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") void nav.current?.hide();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <a className="ts-skip-link" href="#main">
        Skip to content
      </a>
      <SgdsMainnav ref={nav} brandHref="/" expand="lg">
        <span slot="brand">Tech Scan</span>
        <SgdsMainnavItem active={isWeekly}>
          <Link to="/">Weekly list</Link>
        </SgdsMainnavItem>
        <SgdsMainnavItem active={isTechnologies}>
          <Link to="/technologies">Technologies</Link>
        </SgdsMainnavItem>
        <SgdsMainnavItem active={isSources}>
          <Link to="/sources">Sources</Link>
        </SgdsMainnavItem>
        <div slot="end" className="ts-user-menu">
          <span className="ts-user">
            <span className="ts-user-name">{user?.username}</span>
            {user && user.username.toLowerCase() !== user.role ? (
              <span className="ts-user-role">{user.role}</span>
            ) : null}
          </span>
          <Button variant="ghost" onClick={() => void signOut()}>Sign out</Button>
        </div>
      </SgdsMainnav>
      <main id="main" className="ts-container ts-main">
        <Outlet />
      </main>
      <nav className="ts-bottom-nav" aria-label="Quick navigation">
        <Link to="/" aria-current={isWeekly ? "page" : undefined}>Weekly list</Link>
        <Link to="/technologies" aria-current={isTechnologies ? "page" : undefined}>Technologies</Link>
        <Link to="/sources" aria-current={isSources ? "page" : undefined}>Sources</Link>
      </nav>
    </>
  );
}
