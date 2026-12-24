import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AppRoutes } from "../App";
import { countryName, formatDate, formatPercent } from "../components/common";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

describe("app shell and routing", () => {
  it("redirects to login when signed out", async () => {
    mockApi({
      "GET /api/auth/me": json({ detail: "Not signed in" }, 401),
    });

    renderWithProviders(<AppRoutes />, { route: "/library" });

    expect(
      await screen.findByRole("heading", { name: "Sign in to Tech Scan" }),
    ).toBeInTheDocument();
  });

  it("signs in and returns to the requested page", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /api/auth/me": json({ detail: "Not signed in" }, 401),
      "POST /api/auth/login": json(fixtures.me),
      "GET /api/review/queue": json(fixtures.queue()),
    });

    renderWithProviders(<AppRoutes />, { route: "/login?next=%2Flibrary" });

    const heading = await screen.findByRole("heading", { name: "Sign in to Tech Scan" });
    expect(heading).toBeInTheDocument();
    await user.type(screen.getByLabelText("Username"), "kyle");
    await user.type(screen.getByLabelText("Password"), "correct horse battery");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Library" })).toBeInTheDocument();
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
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/review/queue": json(fixtures.queue({ total: 3, done: 1 })),
    });

    renderWithProviders(<AppRoutes />, { route: "/" });

    expect(await screen.findByRole("link", { name: "Review (2)" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Library" })).toBeInTheDocument();
    expect(screen.getByText("kyle")).toBeInTheDocument();
    expect(screen.getByText("reviewer")).toBeInTheDocument();
  });

  it("signs out", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/review/queue": json(fixtures.queue()),
      "POST /api/auth/logout": { status: 204 },
    });

    renderWithProviders(<AppRoutes />, { route: "/" });

    await screen.findByRole("link", { name: "Review (3)" });
    await user.click(screen.getByText("Sign out"));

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
    expect(formatPercent(0.72)).toBe("72%");
  });
});
