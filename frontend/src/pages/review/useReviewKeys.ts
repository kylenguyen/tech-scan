import { useEffect, useRef } from "react";
import type { Meta } from "../../api/types";

export type ReviewKeyHandlers = {
  isReviewer: boolean;
  meta: Meta | undefined;
  reasonLabel: string | null;
  onNavigate(delta: number): void;
  onAcceptSuggested(): void;
  onChooseLabel(labelCode: string): void;
  onChooseReason(reasonCode: string | null): void;
  onUndo(): void;
  onOpenSource(): void;
};

export function useReviewKeys(handlers: ReviewKeyHandlers): void {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      const current = latest.current;
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName;

      if (tagName === "INPUT" || tagName === "SELECT" || tagName === "TEXTAREA") return;
      if (event.altKey) return;

      const key = event.key;
      const lower = key.toLowerCase();

      if (lower === "z" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        current.onUndo();
        return;
      }
      if (event.ctrlKey || event.metaKey) return;

      if (lower === "j") {
        event.preventDefault();
        current.onNavigate(1);
        return;
      }
      if (lower === "k") {
        event.preventDefault();
        current.onNavigate(-1);
        return;
      }
      if (lower === "o") {
        event.preventDefault();
        current.onOpenSource();
        return;
      }

      if (!current.isReviewer) return;

      if (current.reasonLabel !== null) {
        if (key === "Enter" || key === "Escape") {
          event.preventDefault();
          current.onChooseReason(null);
          return;
        }
        if (/^[1-7]$/.test(key)) {
          const reason = current.meta?.reason_codes[Number(key) - 1];
          if (reason !== undefined) {
            event.preventDefault();
            current.onChooseReason(reason.code);
          }
        }
        return;
      }

      if (key === "Enter") {
        event.preventDefault();
        current.onAcceptSuggested();
        return;
      }

      if (lower === "u") {
        event.preventDefault();
        current.onUndo();
        return;
      }

      if (/^[1-5]$/.test(key)) {
        const label = current.meta?.labels.find((item) => item.key === key);
        if (label !== undefined) {
          event.preventDefault();
          current.onChooseLabel(label.code);
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);
}
