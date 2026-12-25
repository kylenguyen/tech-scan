import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import LibraryPage, { pageItems } from "../pages/LibraryPage";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

function pageBody(
  items: ReturnType<typeof fixtures.summary>[],
  o: { total?: number; page?: number; page_size?: number } = {},
) {
  return {
    items,
    total: o.total ?? items.length,
    page: o.page ?? 1,
    page_size: o.page_size ?? 25,
  };
}

function requestPage(url: string): number {
  const value = new URL(url, "http://localhost").searchParams.get("page");
  return value === null ? 1 : Number(value);
}

describe("library page", () => {
  it("renders rows", async () => {
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives": json(
        pageBody([
          fixtures.summary(),
          fixtures.summary({
            id: 8,
            name: "Housing benefit checker",
            country: "KR",
            priority: null,
            label: "file",
            suggested_label: "file",
          }),
        ]),
      ),
    });

    renderWithProviders(<LibraryPage />, { route: "/library", path: "/library" });

    const firstLink = await screen.findByRole("link", { name: "AI case-note assistant" });
    expect(firstLink).toHaveAttribute("href", "/initiatives/7");
    const secondLink = screen.getByRole("link", { name: "Housing benefit checker" });
    expect(secondLink).toHaveAttribute("href", "/initiatives/8");

    const firstRow = firstLink.closest("tr");
    expect(firstRow).not.toBeNull();
    expect(within(firstRow as HTMLElement).getByText("United Kingdom")).toBeInTheDocument();
    expect(within(firstRow as HTMLElement).getByText("4.3")).toHaveClass("ts-num");
    expect(within(firstRow as HTMLElement).getByText("Suggested: Shortlist")).toBeInTheDocument();

    const secondRow = secondLink.closest("tr");
    expect(secondRow).not.toBeNull();
    expect(within(secondRow as HTMLElement).getByText("—")).toBeInTheDocument();
  });

  it("switches to new technologies and shows their filters", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives": json(
        pageBody([fixtures.summary(), fixtures.summary({ ...fixtures.technology, id: 9 })]),
      ),
    });

    renderWithProviders(<LibraryPage />, { route: "/library?stage=pilot", path: "/library" });

    const link = await screen.findByRole("link", { name: "HomeSense" });
    const row = within(link.closest("tr") as HTMLElement);
    expect(row.getByText("New technology")).toBeInTheDocument();
    expect(row.getByText("Tested with users")).toBeInTheDocument();
    expect(screen.getByText("2 items")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "New technology" }));
    expect(screen.getByRole("button", { name: "New technology" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByLabelText("Stage")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Problem"), "isolated_seniors");
    await user.selectOptions(screen.getByLabelText("Technology area"), "home_sensing_robots");

    await waitFor(() => {
      const url = calls.at(-1)?.url ?? "";
      expect(url).toContain("kind=technology");
      expect(url).toContain("problem=isolated_seniors");
      expect(url).toContain("tech_area=home_sensing_robots");
      expect(url).not.toContain("stage=");
    });

    await user.click(screen.getByRole("button", { name: "Initiative" }));
    await waitFor(() => expect(calls.at(-1)?.url).toContain("kind=initiative"));
    expect(calls.at(-1)?.url).not.toContain("problem=");
    expect(screen.queryByLabelText("Problem")).not.toBeInTheDocument();
  });

  it("reads filters from the URL", async () => {
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives": json(pageBody([])),
    });

    renderWithProviders(<LibraryPage />, {
      route: "/library?pillar=B&sort=recent",
      path: "/library",
    });

    const pillar = await screen.findByLabelText("Pillar");
    expect(pillar).toHaveValue("B");
    expect(screen.getByLabelText("Sort by")).toHaveValue("recent");

    await waitFor(() => {
      expect(calls.some((call) => call.url.startsWith("/api/initiatives"))).toBe(true);
    });
    const initiativeCall = calls.find((call) => call.url.startsWith("/api/initiatives"));
    expect(initiativeCall?.url).toContain("pillar=B");
    expect(initiativeCall?.url).toContain("sort=recent");
    expect(initiativeCall?.url).toContain("page=1");
    expect(initiativeCall?.url).toContain("page_size=25");
  });

  it("search updates the URL after typing stops", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives": json(pageBody([fixtures.summary()])),
    });

    renderWithProviders(<LibraryPage />, { route: "/library", path: "/library" });

    const search = await screen.findByLabelText("Search");
    await user.type(search, "care");

    await waitFor(
      () => {
        expect(calls.some((call) => call.url.includes("q=care"))).toBe(true);
      },
      { timeout: 1000 },
    );
  });

  it("changing a filter resets the page", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives": json(pageBody([fixtures.summary()], { page: 3 })),
    });

    renderWithProviders(<LibraryPage />, { route: "/library?page=3", path: "/library" });

    const stage = await screen.findByLabelText("Stage");
    await waitFor(() => {
      expect(
        calls.some(
          (call) => call.url.startsWith("/api/initiatives") && requestPage(call.url) === 3,
        ),
      ).toBe(true);
    });

    await user.selectOptions(stage, "pilot");

    await waitFor(() => {
      expect(
        calls.some(
          (call) =>
            call.url.includes("stage=pilot") && requestPage(call.url) === 1,
        ),
      ).toBe(true);
    });
  });

  it("paginates", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives": (call) => {
        const page = requestPage(call.url);
        return json(pageBody([fixtures.summary({ id: page })], { total: 60, page }));
      },
    });

    renderWithProviders(<LibraryPage />, { route: "/library", path: "/library" });

    expect(await screen.findByText("Showing 1–25 of 60")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "1" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "3" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(calls.some((call) => call.url.includes("page=2"))).toBe(true);
    });
    expect(await screen.findByText("Showing 26–50 of 60")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "3" }));

    await waitFor(() => {
      expect(calls.some((call) => call.url.includes("page=3"))).toBe(true);
    });
  });

  it("shows active filters as removable chips", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives": json(pageBody([fixtures.summary()])),
    });

    renderWithProviders(<LibraryPage />, {
      route: "/library?pillar=B&stage=pilot",
      path: "/library",
    });

    const pillarChip = await screen.findByRole("button", {
      name: "Remove filter Pillar: B · Social service professionals",
    });
    expect(
      screen.getByRole("button", { name: "Remove filter Stage: Pilot" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear all" })).toBeInTheDocument();

    await user.click(pillarChip);

    await waitFor(() => {
      expect(
        calls.some(
          (call) =>
            call.url.startsWith("/api/initiatives") &&
            call.url.includes("stage=pilot") &&
            !call.url.includes("pillar="),
        ),
      ).toBe(true);
    });
  });

  it("sorts from the column headers", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives": json(pageBody([fixtures.summary()])),
    });

    renderWithProviders(<LibraryPage />, { route: "/library", path: "/library" });

    const priorityButton = await screen.findByRole("button", { name: "Priority" });
    expect(priorityButton.closest("th")).toHaveAttribute("aria-sort", "descending");

    await user.click(screen.getByRole("button", { name: "Name" }));

    await waitFor(() => {
      expect(calls.some((call) => call.url.includes("sort=name"))).toBe(true);
    });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Name" }).closest("th")).toHaveAttribute(
        "aria-sort",
        "ascending",
      );
    });
  });

  it("clicking a row opens the initiative", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives": json(pageBody([fixtures.summary()])),
    });

    renderWithProviders(
      <Routes>
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/initiatives/:id" element={<p>Initiative page</p>} />
      </Routes>,
      { route: "/library" },
    );

    await user.click(await screen.findByRole("cell", { name: "United Kingdom" }));

    expect(await screen.findByText("Initiative page")).toBeInTheDocument();
  });

  it("pageItems windows long page lists", () => {
    expect(pageItems(1, 3)).toEqual([1, 2, 3]);
    expect(pageItems(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
    expect(pageItems(1, 10)).toEqual([1, 2, "gap", 10]);
    expect(pageItems(10, 10)).toEqual([1, "gap", 9, 10]);
    expect(pageItems(3, 10)).toEqual([1, 2, 3, 4, "gap", 10]);
  });

  it("empty state clears filters", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives": json(pageBody([])),
    });

    renderWithProviders(<LibraryPage />, {
      route: "/library?pillar=B&page=3",
      path: "/library",
    });

    expect(await screen.findByText("No items match these filters.")).toBeInTheDocument();
    await user.click(screen.getByText("Clear filters"));

    await waitFor(() => {
      const initiativeCalls = calls.filter((call) => call.url.startsWith("/api/initiatives"));
      const last = initiativeCalls[initiativeCalls.length - 1];
      expect(last.url).toContain("page=1");
      expect(last.url).not.toContain("pillar=");
      expect(last.url).not.toContain("page=3");
    });
  });
});
