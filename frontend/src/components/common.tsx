import { useEffect } from "react";
import type { JSX } from "react";
import { SgdsSkeleton } from "@govtechsg/sgds-web-component/react";
import { Link } from "react-router-dom";
import { ApiError } from "../api/client";
import { Button, Notice } from "./ui";

export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · Tech Scan`;
  }, [title]);
}

export function countryName(code: string | null): string {
  if (code === null) return "Country not stated";
  if (code === "INT") return "International";
  if (code === "EU") return "European Union";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function formatDate(iso: string | null): string {
  if (iso === null) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Singapore",
  });
}

export function LoadingState(): JSX.Element {
  return (
    <div className="ts-loading" aria-busy="true">
      <p className="ts-muted">Loading…</p>
      <SgdsSkeleton rows={4} height="160px" sheen />
    </div>
  );
}

export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status >= 500) {
      return "Something went wrong in Tech Scan. It was not caused by anything you did.";
    }
    return error.message;
  }
  return "Tech Scan cannot be reached. Check your connection.";
}

export function ErrorState(props: { error: unknown; onRetry?: () => void }): JSX.Element {
  return (
    <Notice variant="error">
      <p>{errorText(props.error)}</p>
      {props.onRetry !== undefined ? (
        <p className="ts-notice-actions">
          <Button onClick={props.onRetry}>Try again</Button>
        </p>
      ) : null}
    </Notice>
  );
}

export function QueryState(props: {
  query: { error: unknown; isFetching: boolean; refetch: () => unknown };
  notFound?: { message: string; to: string; label: string };
}): JSX.Element {
  const { query, notFound } = props;
  if (query.error === null || query.isFetching) {
    return <LoadingState />;
  }
  if (
    notFound !== undefined &&
    query.error instanceof ApiError &&
    (query.error.status === 404 || query.error.status === 422)
  ) {
    return (
      <Notice>
        <p>{notFound.message}</p>
        <p className="ts-notice-actions">
          <Link to={notFound.to}>{notFound.label}</Link>
        </p>
      </Notice>
    );
  }
  return (
    <ErrorState
      error={query.error}
      onRetry={() => {
        void query.refetch();
      }}
    />
  );
}
