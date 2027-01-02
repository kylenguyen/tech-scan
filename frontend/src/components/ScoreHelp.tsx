import type { JSX } from "react";

const TERMS: [string, string][] = [
  ["Score, out of 100", "The four parts below add up to it. The link to MSF does not affect the score or the order."],
  ["Advance, up to 40 points", "How much it changes what is possible. 40: a first. 24: a clear improvement or an important finding. 8: routine."],
  ["Movement, up to 30 points", "How far it moved towards real use. 30: in real use, or a binding standard, for the first time. 18: a first trial outside the lab, or an official plan with dates. 6: in the lab only."],
  ["Reach, up to 20 points", "How widely it could spread. 20: most organisations. 12: several sectors. 4: one narrow use."],
  ["Source, up to 10 points", "Company research and state media get 5. Every other source gets 10."],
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
