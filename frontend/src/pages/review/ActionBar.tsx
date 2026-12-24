import type { JSX, RefObject } from "react";
import type { CodeLabel } from "../../api/types";
import { ErrorState, formatPercent, nameFor } from "../../components/common";
import { Button, Kbd } from "../../components/ui";
import "./ActionBar.css";

export type ActionBarProps = {
  labels: (CodeLabel & { key: string })[];
  reasonCodes: CodeLabel[];
  suggestedLabel: string | null;
  suggestedConfidence: number | null;
  suggestedReason: string | null;
  pendingLabel: string | null;
  note: string;
  noteOpen: boolean;
  busy: boolean;
  error: unknown;
  noteRef: RefObject<HTMLTextAreaElement | null>;
  onAccept(): void;
  onChooseLabel(code: string): void;
  onChooseReason(code: string | null): void;
  onCancelReason(): void;
  onNoteChange(value: string): void;
  onToggleNote(): void;
  onShowHelp(): void;
};

export function ActionBar(props: ActionBarProps): JSX.Element {
  const {
    labels,
    reasonCodes,
    suggestedLabel,
    suggestedConfidence,
    suggestedReason,
    pendingLabel,
    note,
    noteOpen,
    busy,
    error,
    noteRef,
    onAccept,
    onChooseLabel,
    onChooseReason,
    onCancelReason,
    onNoteChange,
    onToggleNote,
    onShowHelp,
  } = props;

  const suggestedName = nameFor(labels, suggestedLabel);

  return (
    <div className="review-actionbar" aria-label="Label this item" role="group">
      {error ? <ErrorState error={error} /> : null}
      {pendingLabel === null ? (
        <>
          <div className="review-suggestion">
            {suggestedLabel !== null ? (
              <>
                <span className="review-suggestion-title">AI suggestion</span>
                <strong>{suggestedName}</strong>
                <span>{formatPercent(suggestedConfidence)}</span>
                {suggestedReason ? (
                  <p className="review-suggestion-reason">{suggestedReason}</p>
                ) : null}
                <Button variant="primary" disabled={busy} onClick={onAccept}>
                  Accept {suggestedName} <Kbd>Enter</Kbd>
                </Button>
              </>
            ) : (
              <span className="review-suggestion-title">No AI suggestion</span>
            )}
          </div>
          <div className="review-label-group" role="group" aria-label="Other labels">
            {labels
              .filter((label) => label.code !== suggestedLabel)
              .map((label) => (
                <Button
                  key={label.code}
                  variant="outline"
                  disabled={busy}
                  onClick={() => onChooseLabel(label.code)}
                >
                  <Kbd>{label.key}</Kbd> {label.name}
                </Button>
              ))}
          </div>
          <Button variant="ghost" disabled={busy} onClick={onToggleNote}>
            {note === "" ? "Add note" : "Edit note"} <Kbd>n</Kbd>
          </Button>
          {noteOpen || note !== "" ? (
            <>
              <label htmlFor="review-note">Note (optional)</label>
              <textarea
                id="review-note"
                ref={noteRef}
                className="ts-textarea review-note"
                value={note}
                onChange={(event) => onNoteChange(event.target.value)}
              />
            </>
          ) : null}
          <p className="review-legend">
            <Kbd>Enter</Kbd> accept · <Kbd>1</Kbd>–<Kbd>5</Kbd> label · <Kbd>n</Kbd> note ·{" "}
            <Kbd>j</Kbd>/<Kbd>k</Kbd> move · <Kbd>o</Kbd> open source · <Kbd>u</Kbd> undo ·{" "}
            <button
              type="button"
              className="review-legend-help"
              disabled={busy}
              onClick={onShowHelp}
            >
              <Kbd>?</Kbd> all shortcuts
            </button>
          </p>
        </>
      ) : (
        <>
          <p className="review-reason-title">Why not {suggestedName}?</p>
          <p className="review-reason-picked">You picked {nameFor(labels, pendingLabel)}</p>
          <div className="review-reason-group" role="group" aria-label="Reasons">
            {reasonCodes.map((reason, index) => (
              <Button
                key={reason.code}
                variant="outline"
                disabled={busy}
                onClick={() => onChooseReason(reason.code)}
              >
                <Kbd>{index + 1}</Kbd> {reason.name}
              </Button>
            ))}
          </div>
          <Button variant="primary" disabled={busy} onClick={() => onChooseReason(null)}>
            Save without reason <Kbd>Enter</Kbd>
          </Button>
          <Button variant="ghost" disabled={busy} onClick={onCancelReason}>
            Back <Kbd>Esc</Kbd>
          </Button>
        </>
      )}
    </div>
  );
}
