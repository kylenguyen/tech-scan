import type { JSX } from "react";
import type { Overview } from "../api/types";
import { formatDate } from "./common";

const PILLARS = ["A", "B", "C"] as const;

const PILLAR_FILL = {
  A: "var(--ts-pillar-a)",
  B: "var(--ts-pillar-b)",
  C: "var(--ts-pillar-c)",
} as const;

const PLOT_LEFT = 40;
const PLOT_RIGHT = 712;
const PLOT_TOP = 8;
const PLOT_BOTTOM = 176;
const PLOT_HEIGHT = PLOT_BOTTOM - PLOT_TOP;
const PLOT_WIDTH = PLOT_RIGHT - PLOT_LEFT;

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Singapore",
  });
}

export function PillarTrend(props: {
  weeks: Overview["new_by_pillar"];
  pillarNames: Record<string, string>;
}): JSX.Element {
  const { weeks, pillarNames } = props;
  if (weeks.length === 0) {
    return <p className="ts-muted">No data yet.</p>;
  }

  const first = weeks[0];
  const last = weeks[weeks.length - 1];
  const groupWidth = PLOT_WIDTH / weeks.length;
  const barWidth = groupWidth * 0.6;
  const yMax = Math.max(1, ...weeks.map((week) => week.A + week.B + week.C));
  const yTicks = [0, Math.round(yMax / 2), yMax];

  function yFor(value: number): number {
    return PLOT_BOTTOM - (value / yMax) * PLOT_HEIGHT;
  }

  return (
    <>
      <svg
        role="img"
        aria-label={`New initiatives per week by pillar, ${formatDate(first.week_start)} to ${formatDate(last.week_start)}`}
        viewBox="0 0 720 200"
        className="overview-trend-chart"
      >
        {yTicks.map((tick, index) => {
          const y = yFor(tick);
          return (
            <g key={index}>
              <line
                x1={PLOT_LEFT}
                y1={y}
                x2={PLOT_RIGHT}
                y2={y}
                stroke="var(--sgds-border-color-muted)"
              />
              <text
                x={34}
                y={y}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="11"
                fill="var(--sgds-color-subtle)"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {weeks.map((week, index) => {
          const x =
            PLOT_LEFT + index * groupWidth + (groupWidth - barWidth) / 2;
          const heightA = (week.A / yMax) * PLOT_HEIGHT;
          const heightB = (week.B / yMax) * PLOT_HEIGHT;
          const heightC = (week.C / yMax) * PLOT_HEIGHT;
          return (
            <g key={week.week_start}>
              {week.A > 0 ? (
                <rect
                  data-pillar="A"
                  x={x}
                  y={PLOT_BOTTOM - heightA}
                  width={barWidth}
                  height={heightA}
                  fill={PILLAR_FILL.A}
                />
              ) : null}
              {week.B > 0 ? (
                <rect
                  data-pillar="B"
                  x={x}
                  y={PLOT_BOTTOM - heightA - heightB}
                  width={barWidth}
                  height={heightB}
                  fill={PILLAR_FILL.B}
                />
              ) : null}
              {week.C > 0 ? (
                <rect
                  data-pillar="C"
                  x={x}
                  y={PLOT_BOTTOM - heightA - heightB - heightC}
                  width={barWidth}
                  height={heightC}
                  fill={PILLAR_FILL.C}
                />
              ) : null}
            </g>
          );
        })}

        {weeks.map((week, index) =>
          index % 2 === 0 ? (
            <text
              key={week.week_start}
              x={PLOT_LEFT + index * groupWidth + groupWidth / 2}
              y={194}
              textAnchor="middle"
              fontSize="11"
              fill="var(--sgds-color-subtle)"
            >
              {shortDate(week.week_start)}
            </text>
          ) : null,
        )}
      </svg>

      <ul className="overview-legend">
        {PILLARS.map((code) => (
          <li key={code}>
            <span
              className="overview-legend-swatch"
              style={{ background: PILLAR_FILL[code] }}
            />
            {`${code} · ${pillarNames[code] ?? code}`}
          </li>
        ))}
      </ul>

      <table className="visually-hidden">
        <caption>New initiatives per week by pillar</caption>
        <thead>
          <tr>
            <th scope="col">Week</th>
            <th scope="col">A</th>
            <th scope="col">B</th>
            <th scope="col">C</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week.week_start}>
              <td>{formatDate(week.week_start)}</td>
              <td>{week.A}</td>
              <td>{week.B}</td>
              <td>{week.C}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
