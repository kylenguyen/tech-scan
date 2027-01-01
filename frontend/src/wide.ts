import { useSyncExternalStore } from "react";

/** Wide enough for the sidebar and two panes. Keep in step with the 1024px media queries in the CSS. */
const WIDE = "(min-width: 1024px)";

function query(): MediaQueryList | undefined {
  return typeof window.matchMedia === "function" ? window.matchMedia(WIDE) : undefined;
}

function subscribe(onChange: () => void): () => void {
  const media = query();
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

/** Whether the weekly list shows one entry beside the list instead of every entry below it. */
export function useWide(): boolean {
  return useSyncExternalStore(subscribe, () => query()?.matches ?? false);
}
