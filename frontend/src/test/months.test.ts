import { describe, expect, it } from "vitest";
import { byMonth } from "../months";

describe("months", () => {
  it("groups by month, newest first", () => {
    const now = new Date("2027-01-06T04:00:00Z");
    const items = [
      { id: "nov", published_at: "2026-11-10T00:00:00Z" },
      { id: "jan", published_at: "2027-01-03T00:00:00Z" },
      { id: "sg-jan", published_at: "2026-12-31T17:00:00Z" },
    ];

    const groups = byMonth(items, now);

    expect(groups.map((group) => group.name)).toEqual([
      "January 2027",
      "December 2026",
      "November 2026",
    ]);
    expect(groups.map((group) => group.items.length)).toEqual([2, 0, 1]);
  });

  it("puts items without a date last", () => {
    const now = new Date("2027-01-06T04:00:00Z");
    const dated = [{ published_at: "2027-01-03T00:00:00Z" }];

    expect(byMonth(dated, now).some((group) => group.name === "No date")).toBe(false);

    const groups = byMonth([...dated, { published_at: null }], now);

    expect(groups[groups.length - 1]).toMatchObject({ key: "none", name: "No date" });
    expect(groups[groups.length - 1].items).toHaveLength(1);
  });
});
