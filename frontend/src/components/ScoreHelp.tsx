import type { JSX } from "react";

const TERMS: [string, string][] = [
  ["Score, out of 100", "Advance counts for up to 40 points, movement for 30, reach for 20 and the source for 10. Company research and state media get 5 of the 10. The link to MSF does not affect the score or the order."],
  ["Advance, 0 to 5", "How much it changes what is possible. 5: a first. 3: a clear improvement or an important finding. 1: routine."],
  ["Movement, 0 to 5", "How far it moved towards real use. 5: in real use, or a binding standard, for the first time. 3: a first trial outside the lab, or an official plan with dates. 1: in the lab only."],
  ["Reach, 0 to 5", "How widely it could spread. 5: most organisations. 3: several sectors. 1: one narrow use."],
  ["Stages, from earliest to latest", "Lab: a research result only. Prototype: a working device or system was built. Trial: tested outside the lab with real users or sites. Early use: in real use, not yet common. Standard or rule: an official standard, law or plan."],
  ["Stage in this publication", "The furthest stage this publication shows. The technology's overall stage is set apart from it, so the two can differ."],
];

export function ScoreHelp(): JSX.Element {
  return (
    <details className="ts-help">
      <summary>What the score and stages mean</summary>
      <dl>
        {TERMS.map(([term, meaning]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
