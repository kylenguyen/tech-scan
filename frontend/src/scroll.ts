import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** Navigation state for a change of address that must not move the page, such as typing in a filter. */
export const KEEP_SCROLL = { keepScroll: true };

/** Opens a page at its top. The browser handles Back and Forward, and useScrollToHash handles an address with a hash. */
export function useScrollToTop(): void {
  const { key, hash, state } = useLocation();
  const type = useNavigationType();
  useEffect(() => {
    const keep = (state as { keepScroll?: boolean } | null)?.keepScroll === true;
    if (type !== "POP" && hash === "" && !keep) window.scrollTo(0, 0);
  }, [key, hash, state, type]);
}

/**
 * Opens a page at the element its address names, once `ready` is true: `#entry-42` names the element with id `at-entry-42`.
 * A link with KEEP_SCROLL moves neither the page nor the focus.
 * With equal names, the browser would jump to the element on Back instead of restoring the position.
 */
export function useScrollToHash(ready: boolean): void {
  const { key, hash, state } = useLocation();
  const type = useNavigationType();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || handled.current === key) return;
    handled.current = key;
    const keep = (state as { keepScroll?: boolean } | null)?.keepScroll === true;
    if (hash === "" || keep || (type === "POP" && key !== "default")) return;
    const target = document.getElementById(`at-${hash.slice(1)}`);
    if (target === null) {
      window.scrollTo(0, 0);
      return;
    }
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }, [ready, key, hash, state, type]);
}
