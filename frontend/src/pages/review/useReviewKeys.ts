import { useEffect, useRef } from "react";
import type { Meta } from "../../api/types";

export type ReviewKeyHandlers = {
  isReviewer: boolean;
  meta: Meta | undefined;
  reasonLabel: string | null;
  helpOpen: boolean;
  onNavigate(delta: number): void;
  onAcceptSuggested(): void;
  onChooseLabel(labelCode: string): void;
  onChooseReason(reasonCode: string | null): void;
  onCancelReason(): void;
  onUndo(): void;
  onOpenSource(): void;
  onToggleNote(): void;
  onToggleHelp(): void;
  onCloseHelp(): void;
};

export function useReviewKeys(handlers: ReviewKeyHandlers): void {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      const current = latest.current;
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName;
      const key = event.key;
      const lower = key.toLowerCase();

      if (tagName === "TEXTAREA" && key === "Escape") {
        event.preventDefault();
        target?.blur();
        return;
      }
      if (tagName === "INPUT" || tagName === "SELECT" || tagName === "TEXTAREA") return;
      if (event.altKey) return;

      if (event.ctrlKey || event.metaKey) {
        if (lower === "z" && current.isReviewer) {
          event.preventDefault();
          current.onUndo();
        }
        return;
      }

      if (current.helpOpen && key === "Escape") {
        event.preventDefault();
        current.onCloseHelp();
        return;
      }
      if (key === "?") {
        event.preventDefault();
        current.onToggleHelp();
        return;
      }
      if (current.helpOpen) return;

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
        if (key === "Enter") {
          event.preventDefault();
          current.onChooseReason(null);
          return;
        }
        if (key === "Escape") {
          event.preventDefault();
          current.onCancelReason();
          return;
        }
        if (/^[1-8]$/.test(key)) {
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
      if (lower === "n") {
        event.preventDefault();
        current.onToggleNote();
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
