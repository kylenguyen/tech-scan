import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { api, ApiError, shouldRetry } from "../api/client";
import { useAuth } from "../auth";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

function AuthProbe() {
  const { user, signIn } = useAuth();
  return (
    <div>
      <span>{user?.username ?? "nobody"}</span>
      <button type="button" onClick={() => void signIn("kyle", "pw")}>
        Sign in
      </button>
    </div>
  );
}

describe("api client and auth", () => {
  it("asks for one week or the latest", async () => {
    const list = { week_start: null, weeks: [], entries: [], last_scan: null };
    const { calls } = mockApi({
      "GET /api/list?week=2026-12-28": json(list),
      "GET /api/list": json(list),
    });

    await api.weeklyList("2026-12-28");
    await api.weeklyList(null);

    expect(calls[0].url).toBe("/api/list?week=2026-12-28");
    expect(calls[1].url).toBe("/api/list");
  });

  it("throws ApiError with the detail", async () => {
    mockApi({
      "GET /api/technologies/99": json({ detail: "Technology not found" }, 404),
    });

    const error = await api.technology(99).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(404);
    expect((error as ApiError).message).toBe("Technology not found");
  });

  it("resolves 204 to undefined", async () => {
    const { calls } = mockApi({
      "POST /api/auth/logout": { status: 204 },
    });

    await expect(api.logout()).resolves.toBeUndefined();
    expect(calls[0]).toEqual({ method: "POST", url: "/api/auth/logout", body: null });
  });

  it("auth reports no user on 401", async () => {
    const { calls } = mockApi({
      "GET /api/auth/me": json({ detail: "Not signed in" }, 401),
    });

    renderWithProviders(<AuthProbe />);

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(await screen.findByText("nobody")).toBeInTheDocument();
  });

  it("signIn stores the user", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json({ detail: "Not signed in" }, 401),
      "POST /api/auth/login": json(fixtures.me),
    });

    renderWithProviders(<AuthProbe />);
    await waitFor(() => expect(calls).toHaveLength(1));

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("kyle")).toBeInTheDocument();
    const loginCall = calls.find(
      (call) => call.method === "POST" && call.url === "/api/auth/login",
    );
    expect(loginCall?.body).toEqual({ username: "kyle", password: "pw" });
  });

  it("tries a failed request once more, but not a refused one", () => {
    expect(shouldRetry(0, new TypeError("x"))).toBe(true);
    expect(shouldRetry(0, new ApiError(503, "x"))).toBe(true);
    expect(shouldRetry(1, new TypeError("x"))).toBe(false);
    expect(shouldRetry(0, new ApiError(404, "x"))).toBe(false);
  });
});
