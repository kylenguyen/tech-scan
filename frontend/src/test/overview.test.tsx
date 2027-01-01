import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Overview } from "../api/types";
import OverviewPage from "../pages/OverviewPage";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

function overview(o: Partial<Overview> = {}): Overview {
  return {
    week_start: "2026-12-21",
    kpis: {
      new_this_week: 46,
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
        priority: 4.3,
      }),
      fixtures.summary({
        id: 8,
        name: "Proactive childcare subsidy",
        country: "KR",
        priority: 4.1,
      }),
      fixtures.summary({ ...fixtures.technology, id: 9, priority: 4.0 }),
    ],
    updates: [
      {
        initiative_id: 12,
        name: "FamilyLink",
        from_readiness: "tested",
        to_readiness: "on_market",
        occurred_at: "2026-12-22T03:00:00Z",
      },
    ],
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
    expect(screen.getByText("New technologies")).toBeInTheDocument();
    expect(screen.getByText("46")).toBeInTheDocument();
    expect(screen.getByText("~5 min")).toBeInTheDocument();
    expect(screen.getByText("FamilyLink: Tested with users → On the market")).toBeInTheDocument();

    const firstPick = screen.getByRole("link", { name: /AI case-note assistant/ });
    expect(firstPick).toHaveAttribute("href", "/initiatives/7");
    const row = within(firstPick.closest("tr") as HTMLElement);
    expect(row.getByText("United Kingdom")).toBeInTheDocument();
    expect(row.getByText("Tested with users")).toBeInTheDocument();
    expect(row.getByText("4.3")).toBeInTheDocument();

    const secondPick = screen.getByRole("link", { name: /Proactive childcare subsidy/ });
    expect(secondPick).toHaveAttribute("href", "/initiatives/8");
  });

  it("lists technologies with the problems they could help", async () => {
    mockSignedIn(overview());

    renderWithProviders(<OverviewPage />, { route: "/" });

    const link = await screen.findByRole("link", { name: "HomeSense" });
    const row = within(link.closest("tr") as HTMLElement);
    expect(row.getByText("Isolated seniors")).toBeInTheDocument();
    expect(row.getByText("Tested with users")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^New technologies/ })).toHaveAttribute(
      "href",
      "/library?sort=recent",
    );
  });

  it("shows empty states", async () => {
    mockSignedIn(overview({ top_picks: [], updates: [], last_run: null }));

    renderWithProviders(<OverviewPage />, { route: "/" });

    expect(await screen.findByText("No new technologies this week yet.")).toBeInTheDocument();
    expect(
      screen.getByText("No technology became more ready this week."),
    ).toBeInTheDocument();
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
          updates_this_week: 9,
          to_review: 0,
          review_minutes_left: 0,
          shortlisted: 7,
        },
      }),
    );

    renderWithProviders(<OverviewPage />, { route: "/" });
    await screen.findByText("New technologies");
    expect(
      screen.queryByRole("link", { name: /^Start review/ }),
    ).not.toBeInTheDocument();
  });

  it("shows the last scan line", async () => {
    mockSignedIn(overview());

    renderWithProviders(<OverviewPage />, { route: "/" });

    expect(
      await screen.findByText(
        "Last scan 21 Dec 2026 · 10 new documents · 2 new technologies",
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
});
