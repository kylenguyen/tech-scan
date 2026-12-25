import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Overview } from "../api/types";
import OverviewPage from "../pages/OverviewPage";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

const newByPillar: Overview["new_by_pillar"] = Array.from({ length: 12 }, (_, index) => ({
  week_start: new Date(Date.UTC(2026, 9, 5 + index * 7)).toISOString().slice(0, 10),
  A: index,
  B: 12 - index,
  C: index % 3,
}));

function overview(o: Partial<Overview> = {}): Overview {
  return {
    week_start: "2026-12-21",
    kpis: {
      new_this_week: 46,
      new_technologies: 12,
      updates_this_week: 9,
      to_review: 34,
      review_minutes_left: 5,
      shortlisted: 7,
    },
    top_picks: [
      fixtures.summary({
        id: 7,
        name: "AI case-note assistant",
        country: "GB",
        pillars: ["B"],
        stage: "pilot",
        priority: 4.3,
      }),
      fixtures.summary({
        id: 8,
        name: "Proactive childcare subsidy",
        country: "KR",
        pillars: ["A"],
        stage: "announced",
        priority: 4.1,
      }),
    ],
    tech_picks: [fixtures.summary({ ...fixtures.technology, id: 9, priority: 4.4 })],
    updates: [
      {
        initiative_id: 12,
        name: "FamilyLink",
        from_stage: "pilot",
        to_stage: "scaled",
        occurred_at: "2026-12-22T03:00:00Z",
      },
    ],
    new_by_pillar: newByPillar,
    last_run: {
      started_at: "2026-12-21T02:00:00Z",
      finished_at: "2026-12-21T03:00:00Z",
      status: "success",
      new_documents: 10,
      initiatives_new: 2,
    },
    ...o,
  };
}

function mockSignedIn(overviewResponse: Overview): {
  calls: { method: string; url: string; body: unknown }[];
} {
  return mockApi({
    "GET /api/auth/me": json(fixtures.me),
    "GET /api/meta": json(fixtures.meta),
    "GET /api/overview": json(overviewResponse),
  });
}

describe("Overview page", () => {
  it("shows KPIs and top picks", async () => {
    mockSignedIn(overview());

    renderWithProviders(<OverviewPage />, { route: "/" });

    expect(await screen.findByText("Week of 21 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("New initiatives")).toBeInTheDocument();
    expect(screen.getByText("46")).toBeInTheDocument();
    expect(screen.getByText("~5 min")).toBeInTheDocument();
    expect(screen.getByText("FamilyLink: Pilot → Scaled")).toBeInTheDocument();

    const firstPick = screen.getByRole("link", { name: /AI case-note assistant/ });
    expect(firstPick).toHaveAttribute("href", "/initiatives/7");
    const row = within(firstPick.closest("tr") as HTMLElement);
    expect(row.getByText("United Kingdom")).toBeInTheDocument();
    expect(row.getByText("B · Professionals")).toBeInTheDocument();
    expect(row.getByText("Pilot")).toBeInTheDocument();
    expect(row.getByText("4.3")).toBeInTheDocument();

    const secondPick = screen.getByRole("link", { name: /Proactive childcare subsidy/ });
    expect(secondPick).toHaveAttribute("href", "/initiatives/8");
  });

  it("lists new technologies with the problems they could help", async () => {
    mockSignedIn(overview());

    renderWithProviders(<OverviewPage />, { route: "/" });

    const link = await screen.findByRole("link", { name: "HomeSense" });
    const row = within(link.closest("tr") as HTMLElement);
    expect(row.getByText("Isolated seniors")).toBeInTheDocument();
    expect(row.getByText("Tested with users")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^New technologies/ })).toHaveAttribute(
      "href",
      "/library?kind=technology&sort=recent",
    );
  });

  it("filters by pillar", async () => {
    const user = userEvent.setup();
    const { calls } = mockSignedIn(overview());

    renderWithProviders(<OverviewPage />, { route: "/" });
    await screen.findByText("New initiatives");

    const select = screen.getByLabelText("Pillar");
    await user.selectOptions(select, "C");

    expect(select).toHaveValue("C");
    await waitFor(() =>
      expect(calls.some((call) => call.url === "/api/overview?pillar=C")).toBe(true),
    );
  });

  it("reads the pillar from the URL", async () => {
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/overview?pillar=B": json(overview()),
    });

    renderWithProviders(<OverviewPage />, { route: "/?pillar=B" });

    expect(await screen.findByText("New initiatives")).toBeInTheDocument();
    expect(screen.getByLabelText("Pillar")).toHaveValue("B");
    expect(calls.some((call) => call.url === "/api/overview?pillar=B")).toBe(true);
  });

  it("shows empty states", async () => {
    mockSignedIn(overview({ top_picks: [], tech_picks: [], updates: [], last_run: null }));

    renderWithProviders(<OverviewPage />, { route: "/" });

    expect(await screen.findByText("No new initiatives this week yet.")).toBeInTheDocument();
    expect(
      screen.getByText("No stage changes on tracked initiatives this week."),
    ).toBeInTheDocument();
    expect(screen.getByText("No new technologies this week yet.")).toBeInTheDocument();
    expect(screen.getByText("No scans yet")).toBeInTheDocument();
  });

  it("warns when the last scan failed", async () => {
    mockSignedIn(
      overview({
        last_run: {
          started_at: "2026-12-21T02:00:00Z",
          finished_at: "2026-12-21T03:00:00Z",
          status: "failed",
          new_documents: 0,
          initiatives_new: 0,
        },
      }),
    );

    renderWithProviders(<OverviewPage />, { route: "/" });

    expect(
      await screen.findByText("The last scan failed. Check the server log."),
    ).toBeInTheDocument();
  });

  it("links the start review button", async () => {
    mockSignedIn(overview());

    const { unmount } = renderWithProviders(<OverviewPage />, { route: "/" });

    const link = await screen.findByRole("link", {
      name: "Start review · 34 items · ~5 min",
    });
    expect(link).toHaveAttribute("href", "/review");
    unmount();

    mockSignedIn(
      overview({
        kpis: {
          new_this_week: 46,
      new_technologies: 12,
          updates_this_week: 9,
          to_review: 0,
          review_minutes_left: 0,
          shortlisted: 7,
        },
      }),
    );

    renderWithProviders(<OverviewPage />, { route: "/" });
    await screen.findByText("New initiatives");
    expect(
      screen.queryByRole("link", { name: /^Start review/ }),
    ).not.toBeInTheDocument();
  });

  it("shows the last scan line", async () => {
    mockSignedIn(overview());

    renderWithProviders(<OverviewPage />, { route: "/" });

    expect(
      await screen.findByText(
        "Last scan 21 Dec 2026 · 10 new documents · 2 new items",
      ),
    ).toBeInTheDocument();
  });

  it("updates card links to the updates section", async () => {
    mockSignedIn(overview());

    const { container } = renderWithProviders(<OverviewPage />, { route: "/" });

    const link = await screen.findByRole("link", { name: /^Updates/ });
    expect(link).toHaveAttribute("href", "#updates");
    expect(link).toHaveTextContent("9");
    expect(container.querySelector("#updates")).toBeInTheDocument();
  });

  it("renders a stacked trend chart", async () => {
    mockSignedIn(overview());

    renderWithProviders(<OverviewPage />, { route: "/" });

    const img = await screen.findByRole("img", {
      name: /New initiatives per week by pillar/,
    });
    expect(img.tagName.toLowerCase()).toBe("svg");
    const aRects = img.querySelectorAll('rect[data-pillar="A"]');
    expect(aRects).toHaveLength(11);
    expect(aRects[0].getAttribute("fill")).toBe("var(--ts-pillar-a)");
    expect(img.querySelectorAll('rect[data-pillar="B"]')).toHaveLength(12);
    expect(
      screen.getByText("A · Families and society", {
        selector: ".overview-legend li",
      }),
    ).toBeInTheDocument();

    const table = screen.getByRole("table", {
      name: "New initiatives per week by pillar",
    });
    expect(table).toHaveClass("visually-hidden");
    expect(table.querySelectorAll("tbody tr")).toHaveLength(12);
  });
});
