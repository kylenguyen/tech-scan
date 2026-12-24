import type { JSX } from "react";
import { SgdsProgressBar, SgdsStatusDot } from "@govtechsg/sgds-web-component/react";
import type { QueueEntry } from "../../api/types";

export function QueueList(props: {
  items: QueueEntry[];
  done: number;
  total: number;
  minutesLeft: number;
  selectedId: number | null;
  onSelect(id: number): void;
}): JSX.Element {
  const { items, done, total, minutesLeft, selectedId, onSelect } = props;
  const percent = total ? Math.round((done / total) * 100) : 0;

  return (
    <aside className="review-queue" aria-label="Review queue">
      <h2 className="review-queue-title">Queue {done} / {total}</h2>
      <SgdsProgressBar value={percent} ariaLabel="Review progress" />
      <p className="review-minutes">~{minutesLeft} min left</p>
      <ul className="review-list">
        {items.map((item) => {
          const selected = item.initiative.id === selectedId;
          const isDone = item.status === "done";
          return (
            <li key={item.queue_item_id}>
              <button
                type="button"
                className="review-list-item"
                aria-current={selected ? "true" : undefined}
                onClick={() => onSelect(item.initiative.id)}
              >
                <span className="review-list-position">{item.position}</span>
                <span className="review-list-name">{item.initiative.name}</span>
                <span className="review-list-pillars">
                  {item.initiative.pillars.join(" ")}
                </span>
                {isDone ? (
                  <span className="review-list-done">
                    <SgdsStatusDot tone="success" />
                    <span className="visually-hidden">Done</span>
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
