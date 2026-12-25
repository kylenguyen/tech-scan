import { useState, type JSX } from "react";
import { SgdsProgressBar } from "@govtechsg/sgds-web-component/react";
import type { QueueEntry } from "../../api/types";
import { KindTag, nameFor, PillarBadges, useMeta } from "../../components/common";
import { Button } from "../../components/ui";

export function QueueList(props: {
  items: QueueEntry[];
  done: number;
  total: number;
  minutesLeft: number;
  selectedId: number | null;
  onSelect(id: number): void;
}): JSX.Element {
  const { items, done, total, minutesLeft, selectedId, onSelect } = props;
  const meta = useMeta();
  const [filter, setFilter] = useState<"all" | "pending" | "done">("all");
  const percent = total ? Math.round((done / total) * 100) : 0;
  const pendingCount = items.filter((item) => item.status === "pending").length;
  const doneCount = items.filter((item) => item.status === "done").length;
  const visibleItems = items.filter((item) => filter === "all" || item.status === filter);

  return (
    <aside className="review-queue" aria-label="Review queue">
      <h2 className="review-queue-title">Queue {done} / {total}</h2>
      <SgdsProgressBar value={percent} ariaLabel="Review progress" />
      <p className="review-minutes">~{minutesLeft} min left</p>
      <div className="review-filter" role="group" aria-label="Show">
        <Button aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
          All ({items.length})
        </Button>
        <Button aria-pressed={filter === "pending"} onClick={() => setFilter("pending")}>
          Pending ({pendingCount})
        </Button>
        <Button aria-pressed={filter === "done"} onClick={() => setFilter("done")}>
          Done ({doneCount})
        </Button>
      </div>
      <ul className="review-list" aria-label="Queue items">
        {visibleItems.map((item) => {
          const selected = item.initiative.id === selectedId;
          const isDone = item.status === "done";
          const suggestedLabel = item.initiative.suggested_label;
          return (
            <li key={item.queue_item_id}>
              <button
                type="button"
                className="review-list-item"
                aria-current={selected ? "true" : undefined}
                onClick={() => onSelect(item.initiative.id)}
              >
                <span className="review-list-position">{item.position}</span>
                <span className="review-list-main">
                  <span className="review-list-name">{item.initiative.name}</span>
                  <span className="review-list-sub">
                    <KindTag kind={item.initiative.kind} />
                    <PillarBadges codes={item.initiative.pillars} />
                    {suggestedLabel !== null ? (
                      <span>{nameFor(meta.data?.labels, suggestedLabel)}</span>
                    ) : null}
                    <span className="ts-num">
                      {item.initiative.priority?.toFixed(1) ?? "—"}
                    </span>
                  </span>
                </span>
                {isDone ? <span className="review-list-done">✓ Done</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
