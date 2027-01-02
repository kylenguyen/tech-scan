import type { JSX } from "react";
import { Button, Notice } from "./ui";

/** An empty result. When only the other choices hide what the search finds, it says so and offers to drop them. */
export function NoMatch(props: {
  noun: { one: string; many: string };
  query: string;
  hidden: number;
  choices: string;
  onShow: () => void;
}): JSX.Element {
  if (props.hidden === 0) {
    return <p className="ts-muted">{`No ${props.noun.one} matches.`}</p>;
  }
  const matches =
    props.hidden === 1
      ? `${props.hidden} ${props.noun.one} matches`
      : `${props.hidden} ${props.noun.many} match`;
  return (
    <Notice>
      <p>
        {`No ${props.noun.one} matches “${props.query}” with these choices. ${matches} with another ${props.choices}.`}
      </p>
      <p className="ts-notice-actions">
        <Button onClick={props.onShow}>
          {props.hidden === 1 ? "Show it" : `Show all ${props.hidden}`}
        </Button>
      </p>
    </Notice>
  );
}
