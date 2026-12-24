import { useEffect, useMemo, useRef, useState, type JSX } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SgdsButton } from "@govtechsg/sgds-web-component/react";
import { api } from "../api/client";
import { useAuth } from "../auth";
import { ErrorState, LoadingState, useMeta } from "../components/common";
import { ItemDetail } from "./review/ItemDetail";
import { LabelBar } from "./review/LabelBar";
import { QueueList } from "./review/QueueList";
import { useReviewKeys } from "./review/useReviewKeys";
import "./ReviewPage.css";

export default function ReviewPage(): JSX.Element {
  const { isReviewer, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const queueQuery = useQuery({ queryKey: ["queue"], queryFn: api.queue });
  const metaQuery = useMeta();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [localStatus, setLocalStatus] = useState<Record<number, "pending" | "done">>({});
  const [note, setNote] = useState("");
  const [reasonLabel, setReasonLabel] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<number[]>([]);
  const [actionError, setActionError] = useState<unknown>(null);
  const busyRef = useRef(false);

  const queue = queueQuery.data;
  const meta = metaQuery.data;

  const items = useMemo(() => {
    if (!queue) return [];
    return queue.items.map((item) => ({
      ...item,
      status: localStatus[item.initiative.id] ?? item.status,
    }));
  }, [queue, localStatus]);

  useEffect(() => {
    if (!queue) return;
    if (items.length === 0) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (selectedId !== null && items.some((item) => item.initiative.id === selectedId)) {
      return;
    }
    const firstPending = items.find((item) => item.status === "pending");
    setSelectedId(firstPending ? firstPending.initiative.id : null);
  }, [queue, items, selectedId]);

  const selectedItem = items.find((item) => item.initiative.id === selectedId) ?? null;
  const selectedSummary = selectedItem?.initiative ?? null;

  const detailQuery = useQuery({
    queryKey: ["initiative", selectedId],
    queryFn: () => api.initiative(selectedId as number),
    enabled: selectedId !== null,
  });

  const suggestedLabel =
    detailQuery.data !== undefined
      ? detailQuery.data.suggested_label
      : (selectedSummary?.suggested_label ?? null);

  function selectItem(id: number): void {
    setSelectedId(id);
    setReasonLabel(null);
    setNote("");
    setActionError(null);
  }

  async function saveLabel(label: string, reasonCode: string | null): Promise<void> {
    if (!isReviewer || selectedSummary === null || busyRef.current) return;
    const id = selectedSummary.id;
    busyRef.current = true;
    setActionError(null);
    try {
      await api.label(id, {
        label,
        reason_code: reasonCode,
        note: note === "" ? null : note,
      });
      setLocalStatus((previous) => ({ ...previous, [id]: "done" }));
      setUndoStack((previous) => [...previous, id]);
      setReasonLabel(null);
      setNote("");
      const currentItems = (queue?.items ?? []).map((item) => ({
        ...item,
        status:
          item.initiative.id === id ? "done" : (localStatus[item.initiative.id] ?? item.status),
      }));
      const index = currentItems.findIndex((item) => item.initiative.id === id);
      const after =
        index >= 0
          ? currentItems.slice(index + 1).find((item) => item.status === "pending")
          : undefined;
      const firstPending = currentItems.find((item) => item.status === "pending");
      const next = after ?? firstPending ?? null;
      setSelectedId(next ? next.initiative.id : null);
      void queryClient.invalidateQueries({ queryKey: ["queue"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
      void queryClient.invalidateQueries({ queryKey: ["initiative", id] });
    } catch (error) {
      setActionError(error);
    } finally {
      busyRef.current = false;
    }
  }

  async function undo(): Promise<void> {
    if (!isReviewer || busyRef.current) return;
    const id = undoStack[undoStack.length - 1];
    if (id === undefined) return;
    busyRef.current = true;
    setActionError(null);
    try {
      await api.undoLabel(id);
      setUndoStack((previous) => previous.slice(0, -1));
      setLocalStatus((previous) => ({ ...previous, [id]: "pending" }));
      setReasonLabel(null);
      setNote("");
      setSelectedId(id);
      void queryClient.invalidateQueries({ queryKey: ["queue"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
      void queryClient.invalidateQueries({ queryKey: ["initiative", id] });
    } catch (error) {
      setActionError(error);
    } finally {
      busyRef.current = false;
    }
  }

  function chooseLabel(labelCode: string): void {
    if (!isReviewer || selectedSummary === null || busyRef.current) return;
    if (labelCode === suggestedLabel) {
      void saveLabel(labelCode, null);
    } else {
      setReasonLabel(labelCode);
    }
  }

  function chooseReason(reasonCode: string | null): void {
    if (reasonLabel === null) return;
    void saveLabel(reasonLabel, reasonCode);
  }

  function navigate(delta: number): void {
    if (items.length === 0) return;
    const currentIndex = items.findIndex((item) => item.initiative.id === selectedId);
    let nextIndex: number;
    if (currentIndex === -1) {
      nextIndex = delta > 0 ? 0 : items.length - 1;
    } else {
      nextIndex = Math.min(items.length - 1, Math.max(0, currentIndex + delta));
    }
    if (nextIndex !== currentIndex) selectItem(items[nextIndex].initiative.id);
  }

  function openSource(): void {
    const url = detailQuery.data?.evidence[0]?.url;
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  }

  useReviewKeys({
    isReviewer,
    meta,
    reasonLabel,
    onNavigate: navigate,
    onAcceptSuggested: () => {
      if (suggestedLabel !== null) {
        void saveLabel(suggestedLabel, null);
      }
    },
    onChooseLabel: chooseLabel,
    onChooseReason: chooseReason,
    onUndo: () => {
      void undo();
    },
    onOpenSource: openSource,
  });

  if (queueQuery.isError) {
    return (
      <div className="review-page">
        <ErrorState error={queueQuery.error} />
      </div>
    );
  }
  if (metaQuery.isError) {
    return (
      <div className="review-page">
        <ErrorState error={metaQuery.error} />
      </div>
    );
  }
  if (authLoading || queueQuery.isPending || metaQuery.isPending || !queue) {
    return (
      <div className="review-page">
        <LoadingState />
      </div>
    );
  }

  let doneDelta = 0;
  for (const item of queue.items) {
    const override = localStatus[item.initiative.id];
    if (override === undefined || override === item.status) continue;
    doneDelta += override === "done" ? 1 : -1;
  }
  const doneCount = queue.done + doneDelta;

  return (
    <div className="review-page">
      <h1 className="ts-page-title">Review</h1>
      {!isReviewer ? <p className="review-view-only">View only: reviewers label items.</p> : null}
      <div className="review-split">
        <QueueList
          items={items}
          done={doneCount}
          total={queue.total}
          minutesLeft={queue.minutes_left}
          selectedId={selectedId}
          onSelect={selectItem}
        />
        <section className="review-panel" aria-label="Review item">
          {queue.items.length === 0 ? (
            <p className="review-empty">
              Nothing to review this week. New items arrive after the next scan.
            </p>
          ) : selectedItem === null ? (
            <div className="review-all-done">
              <p>All done for this week.</p>
              {isReviewer && undoStack.length > 0 ? (
                <div className="review-actions">
                  {actionError ? <ErrorState error={actionError} /> : null}
                  <SgdsButton
                    variant="ghost"
                    onClick={() => {
                      void undo();
                    }}
                  >
                    Undo
                  </SgdsButton>
                </div>
              ) : null}
            </div>
          ) : detailQuery.isPending ? (
            <LoadingState />
          ) : detailQuery.isError ? (
            <ErrorState error={detailQuery.error} />
          ) : detailQuery.data ? (
            <>
              <ItemDetail detail={detailQuery.data} meta={meta} />
              {isReviewer ? (
                <LabelBar
                  meta={meta}
                  suggestedLabel={suggestedLabel}
                  note={note}
                  onNoteChange={setNote}
                  reasonForLabel={reasonLabel}
                  onChooseLabel={chooseLabel}
                  onChooseReason={chooseReason}
                  onUndo={() => {
                    void undo();
                  }}
                  canUndo={undoStack.length > 0}
                  error={actionError}
                />
              ) : null}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
