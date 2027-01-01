import type { JSX } from "react";

/** From earliest to latest, as the API names them. */
const STAGES = ["Lab", "Prototype", "Trial", "Early use", "Standard or rule"];

/** A stage by name, with a bar of five steps that shows how far along it is. */
export function Stage(props: { name: string }): JSX.Element {
  const reached = STAGES.indexOf(props.name);
  return (
    <span className="ts-stage">
      {reached >= 0 ? (
        <span className="ts-track" aria-hidden="true">
          {STAGES.map((stage, index) => (
            <span key={stage} className={index <= reached ? "ts-track-on" : undefined} />
          ))}
        </span>
      ) : null}
      <span>{props.name}</span>
    </span>
  );
}
