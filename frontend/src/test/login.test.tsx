import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AppRoutes } from "../App";
import { technologyDetail, weeklyList } from "./scan-fixtures";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

describe("signing in", () => {
  it("asks for a sign-in when the session ends, then returns to the page", async () => {
    const user = userEvent.setup();
    let signedIn = false;
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "POST /api/auth/login": () => {
        signedIn = true;
        return json(fixtures.me);
      },
      "GET /api/technologies/3": () =>
        signedIn
          ? json(technologyDetail())
          : json({ detail: "Session ended" }, 401),
    });

    renderWithProviders(<AppRoutes />, { route: "/technologies/3" });

    expect(
      await screen.findByText(
        "Your session has ended. Sign in to go back to the page you were on.",
      ),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Username"), "kyle");
    await user.type(screen.getByLabelText("Password"), "correct horse battery");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByRole("heading", { name: "Quantum networking" }),
    ).toBeInTheDocument();
  });

  it("names the fields left empty", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json({ detail: "Not signed in" }, 401),
    });

    renderWithProviders(<AppRoutes />, { route: "/login" });

    await screen.findByRole("heading", { name: "Sign in to Tech Scan" });
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(screen.getByText("Enter your username")).toBeInTheDocument();
    expect(screen.getByText("Enter your password")).toBeInTheDocument();
    expect(screen.getByLabelText("Username")).toHaveFocus();
    expect(calls.some((call) => call.method === "POST")).toBe(false);

    await user.type(screen.getByLabelText("Username"), "kyle");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(screen.queryByText("Enter your username")).not.toBeInTheDocument();
    expect(screen.getByText("Enter your password")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveFocus();
  });

  it("offers to try again when the server cannot be reached", async () => {
    const user = userEvent.setup();
    let reachable = false;
    mockApi({
      "GET /api/auth/me": () => {
        if (!reachable) throw new TypeError("Failed to fetch");
        return json(fixtures.me);
      },
      "GET /api/list": json(weeklyList()),
    });

    renderWithProviders(<AppRoutes />, { route: "/" });

    expect(
      await screen.findByText("Tech Scan cannot be reached. Check your connection."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Sign in to Tech Scan" }),
    ).not.toBeInTheDocument();

    reachable = true;
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Weekly list" }),
    ).toBeInTheDocument();
  });

  it("says so in plain words when signing in fails on the server", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /api/auth/me": json({ detail: "Not signed in" }, 401),
      "POST /api/auth/login": json({ detail: "Internal Server Error" }, 500),
    });

    renderWithProviders(<AppRoutes />, { route: "/login" });

    await screen.findByRole("heading", { name: "Sign in to Tech Scan" });
    await user.type(screen.getByLabelText("Username"), "kyle");
    await user.type(screen.getByLabelText("Password"), "correct horse battery");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByText(
        "Something went wrong in Tech Scan. It was not caused by anything you did.",
      ),
    ).toBeInTheDocument();
  });

  it("does not call signing out an ended session", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/list": json(weeklyList()),
      "POST /api/auth/logout": { status: 204 },
    });

    renderWithProviders(<AppRoutes />, { route: "/" });

    await screen.findAllByRole("link", { name: "Sources" });
    await user.click(screen.getByRole("button", { name: "Sign out" }));

    expect(
      await screen.findByRole("heading", { name: "Sign in to Tech Scan" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByText(
          "Your session has ended. Sign in to go back to the page you were on.",
        ),
      ).not.toBeInTheDocument(),
    );
  });
});
