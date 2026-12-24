import type { JSX } from "react";
import { SgdsButton } from "@govtechsg/sgds-web-component/react";
import type { Meta } from "../../api/types";
import { ErrorState, nameFor } from "../../components/common";

export function LabelBar(props: {
  meta: Meta | undefined;
  suggestedLabel: string | null;
  note: string;
  onNoteChange(value: string): void;
  reasonForLabel: string | null;
  onChooseLabel(code: string): void;
  onChooseReason(code: string | null): void;
  onUndo(): void;
  canUndo: boolean;
  error: unknown;
}): JSX.Element {
  const {
    meta,
    suggestedLabel,
    note,
    onNoteChange,
    reasonForLabel,
    onChooseLabel,
    onChooseReason,
    onUndo,
    canUndo,
    error,
  } = props;

  return (
    <div className="review-actions">
      {error ? <ErrorState error={error} /> : null}
      <label htmlFor="review-note">Note (optional)</label>
      <textarea
        id="review-note"
        className="ts-textarea review-note"
        value={note}
        onChange={(event) => onNoteChange(event.target.value)}
      />
      {reasonForLabel !== null ? (
        <div className="review-reason">
          <p>Why not {nameFor(meta?.labels, suggestedLabel)}?</p>
          <div className="review-reason-buttons">
            {(meta?.reason_codes ?? []).map((reason, index) => (
              <button
                key={reason.code}
                type="button"
                className="review-reason-button"
                onClick={() => onChooseReason(reason.code)}
              >
                {index + 1} {reason.name}
              </button>
            ))}
          </div>
          <p className="review-reason-hint">Enter or Esc to skip</p>
        </div>
      ) : null}
      <div className="review-label-buttons">
        {(meta?.labels ?? []).map((label) => (
          <SgdsButton
            key={label.code}
            variant={label.code === suggestedLabel ? "primary" : "outline"}
            onClick={() => onChooseLabel(label.code)}
          >
            {label.key} {label.name}
          </SgdsButton>
        ))}
        <SgdsButton variant="ghost" disabled={!canUndo} onClick={onUndo}>
          Undo
        </SgdsButton>
      </div>
    </div>
  );
}
