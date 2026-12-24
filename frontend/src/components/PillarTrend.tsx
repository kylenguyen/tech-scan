import type { JSX } from "react";
import type { Overview } from "../api/types";

const PILLARS = ["A", "B", "C"] as const;

const PILLAR_COLOURS = {
  A: "var(--ts-pillar-a)",
  B: "var(--ts-pillar-b)",
  C: "var(--ts-pillar-c)",
} as const;

const BAR_WIDTH = 6;
const BAR_GAP = 2;
const CHART_HEIGHT = 32;

export function PillarTrend({ weeks }: { weeks: Overview["new_by_pillar"] }): JSX.Element {
  const chartWidth = weeks.length * BAR_WIDTH + Math.max(0, weeks.length - 1) * BAR_GAP;
  const maxCount = Math.max(
    0,
    ...weeks.map((week) => Math.max(week.A, week.B, week.C)),
  );

  return (
    <div className="overview-trend">
      {PILLARS.map((pillar) => {
        const values = weeks.map((week) => week[pillar]);
        const label = `Pillar ${pillar} new initiatives per week: ${values.join(", ")}`;
        return (
          <div className="overview-trend-row" key={pillar}>
            <span className="overview-trend-label">{pillar}</span>
            <svg
              role="img"
              aria-label={label}
              className="overview-trend-chart"
              width={chartWidth}
              height={CHART_HEIGHT}
              viewBox={`0 0 ${chartWidth} ${CHART_HEIGHT}`}
            >
              {values.map((count, index) => {
                const height =
                  count === 0 || maxCount === 0
                    ? 1
                    : Math.max(1, (count / maxCount) * CHART_HEIGHT);
                return (
                  <rect
                    key={weeks[index].week_start}
                    x={index * (BAR_WIDTH + BAR_GAP)}
                    y={CHART_HEIGHT - height}
                    width={BAR_WIDTH}
                    height={height}
                    fill={PILLAR_COLOURS[pillar]}
                  />
                );
              })}
            </svg>
          </div>
        );
      })}
    </div>
  );
}
