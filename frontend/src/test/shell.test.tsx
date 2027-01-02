import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AppRoutes } from "../App";
import { countryName, formatDate } from "../components/common";
import { source, technologyDetail, technologyRow, weeklyList } from "./scan-fixtures";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

function renderSignedIn(route: string, routes: Parameters<typeof mockApi>[0]) {
  mockApi({
    "GET /api/auth/me": json(fixtures.me),
    ...routes,
  });
  return renderWithProviders(<AppRoutes />, { route });
}

describe("app shell and routing", () => {
  it("redirects to login when signed out", async () => {
    mockApi({
      "GET /api/auth/me": json({ detail: "Not signed in" }, 401),
    });

    renderWithProviders(<AppRoutes />, { route: "/technologies" });

    expect(
      await screen.findByRole("heading", { name: "Sign in to Tech Scan" }),
    ).toBeInTheDocument();
  });

  it("signs in and returns to the requested page", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /api/auth/me": json({ detail: "Not signed in" }, 401),
      "POST /api/auth/login": json(fixtures.me),
      "GET /api/technologies": json({ technologies: [] }),
    });

    renderWithProviders(<AppRoutes />, { route: "/login?next=%2Ftechnologies" });

    const heading = await screen.findByRole("heading", { name: "Sign in to Tech Scan" });
    expect(heading).toBeInTheDocument();
    await user.type(screen.getByLabelText("Username"), "kyle");
    await user.type(screen.getByLabelText("Password"), "correct horse battery");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Technologies" })).toBeInTheDocument();
  });

  it("shows an error for a wrong password", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /api/auth/me": json({ detail: "Not signed in" }, 401),
      "POST /api/auth/login": json({ detail: "Invalid username or password" }, 401),
    });

    renderWithProviders(<AppRoutes />, { route: "/login" });

    await screen.findByRole("heading", { name: "Sign in to Tech Scan" });
    await user.type(screen.getByLabelText("Username"), "kyle");
    await user.type(screen.getByLabelText("Password"), "wrong");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Invalid username or password")).toBeInTheDocument();
  });

  it("shows navigation and the user", async () => {
    renderSignedIn("/", {
      "GET /api/list": json(weeklyList()),
    });

    expect(await screen.findAllByRole("link", { name: "Weekly list" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Technologies" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Sources" })).toHaveLength(2);
    expect(screen.queryByRole("link", { name: "Review" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Library" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Overview" })).not.toBeInTheDocument();
    expect(screen.getByText("kyle")).toBeInTheDocument();
    expect(screen.getByText("reviewer")).toBeInTheDocument();
  });

  it("shows the role only when it adds something", async () => {
    mockApi({
      "GET /api/auth/me": json({ id: 1, username: "reviewer", role: "reviewer" }),
      "GET /api/list": json(weeklyList()),
    });
    renderWithProviders(<AppRoutes />, { route: "/" });

    await screen.findAllByRole("link", { name: "Sources" });
    expect(screen.getAllByText("reviewer")).toHaveLength(1);
  });

  it("shows the last scan and how much each page holds", async () => {
    renderSignedIn("/sources", {
      "GET /api/list": json(weeklyList({ sources: { total: 6, failed: 1, countries_out: [] } })),
      "GET /api/technologies": json({ technologies: [technologyRow(), technologyRow({ id: 4 })] }),
      "GET /api/sources": json({ sources: [source()] }),
    });

    expect(await screen.findByText("Last scan 6 Jan 2027")).toBeInTheDocument();
    expect(screen.getByText("7 new publications")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "1 source failed" })).toHaveAttribute(
      "href",
      "/sources?status=failed",
    );
    const nav = within(screen.getByRole("navigation", { name: "Main" }));
    expect(nav.getByRole("link", { name: "Weekly list" })).toHaveTextContent("Weekly list1");
    await waitFor(() =>
      expect(nav.getByRole("link", { name: "Technologies" })).toHaveTextContent("Technologies2"),
    );
    expect(nav.getByRole("link", { name: "Sources" })).toHaveTextContent("Sources6");
    expect(nav.getByRole("link", { name: "Sources" })).toHaveAttribute("aria-current", "page");
  });

  it("bottom navigation marks the current page", async () => {
    renderSignedIn("/technologies/3", {
      "GET /api/technologies/3": json(technologyDetail()),
    });

    await screen.findAllByRole("link", { name: "Sources" });
    const nav = within(screen.getByRole("navigation", { name: "Quick navigation" }));
    const technologies = nav.getByRole("link", { name: "Technologies" });
    expect(technologies).toHaveAttribute("aria-current", "page");
    expect(technologies).toHaveAttribute("href", "/technologies");
    expect(nav.getByRole("link", { name: "Weekly list" })).not.toHaveAttribute("aria-current");
    const sources = nav.getByRole("link", { name: "Sources" });
    expect(sources).toHaveAttribute("href", "/sources");
    expect(sources).not.toHaveAttribute("aria-current");
  });

  it("opens each page at its address", async () => {
    const weekly = renderSignedIn("/", {
      "GET /api/list": json(weeklyList()),
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Weekly list" }),
    ).toBeInTheDocument();
    weekly.unmount();

    const technologies = renderSignedIn("/technologies", {
      "GET /api/technologies": json({ technologies: [] }),
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Technologies" }),
    ).toBeInTheDocument();
    technologies.unmount();

    const technology = renderSignedIn("/technologies/3", {
      "GET /api/technologies/3": json(technologyDetail()),
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Quantum networking" }),
    ).toBeInTheDocument();
    technology.unmount();

    const sources = renderSignedIn("/sources", {
      "GET /api/sources": json({ sources: [source()] }),
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Sources" }),
    ).toBeInTheDocument();
    sources.unmount();

    const old = renderSignedIn("/library", {
      "GET /api/list": json(weeklyList()),
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Weekly list" }),
    ).toBeInTheDocument();
    old.unmount();
  });

  it("signs out", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/list": json(weeklyList()),
      "POST /api/auth/logout": { status: 204 },
    });

    renderWithProviders(<AppRoutes />, { route: "/" });

    await screen.findAllByRole("link", { name: "Sources" });
    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() =>
      expect(
        calls.some((call) => call.method === "POST" && call.url === "/api/auth/logout"),
      ).toBe(true),
    );
    expect(
      await screen.findByRole("heading", { name: "Sign in to Tech Scan" }),
    ).toBeInTheDocument();
  });

  it("formats countries, dates and percents", () => {
    expect(countryName("GB")).toBe("United Kingdom");
    expect(countryName("INT")).toBe("International");
    expect(formatDate("2026-12-21T03:00:00Z")).toBe("21 Dec 2026");
    expect(formatDate("2026-12-21")).toBe("21 Dec 2026");
  });
});
