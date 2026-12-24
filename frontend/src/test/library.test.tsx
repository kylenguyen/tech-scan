import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import LibraryPage from "../pages/LibraryPage";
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
    expect(within(firstRow as HTMLElement).getByText("4.3")).toBeInTheDocument();
    expect(within(firstRow as HTMLElement).getByText("Suggested: Shortlist")).toBeInTheDocument();

    const secondRow = secondLink.closest("tr");
    expect(secondRow).not.toBeNull();
    expect(within(secondRow as HTMLElement).getByText("—")).toBeInTheDocument();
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
    const previous = screen.getByText("Previous").closest("sgds-button");
    expect(previous).toHaveAttribute("aria-disabled", "true");

    await user.click(screen.getByText("Next"));

    await waitFor(() => {
      expect(calls.some((call) => call.url.includes("page=2"))).toBe(true);
    });
    expect(await screen.findByText("Showing 26–50 of 60")).toBeInTheDocument();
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

    expect(await screen.findByText("No initiatives match these filters.")).toBeInTheDocument();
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
