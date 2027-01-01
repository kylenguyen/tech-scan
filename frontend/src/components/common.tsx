import type { JSX } from "react";
import { SgdsAlert, SgdsSkeleton } from "@govtechsg/sgds-web-component/react";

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
      <span className="visually-hidden">Loading</span>
      <SgdsSkeleton rows={3} sheen />
    </div>
  );
}

export function ErrorState(props: { error: unknown }): JSX.Element {
  const message = props.error instanceof Error ? props.error.message : "Something went wrong";
  return (
    <SgdsAlert variant="danger" show>
      {message}
    </SgdsAlert>
  );
}
