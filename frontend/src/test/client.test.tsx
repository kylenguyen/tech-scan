import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { api, ApiError } from "../api/client";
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
  it("builds query strings without empty params", async () => {
    const { calls } = mockApi({
      "GET /api/initiatives?problem=scams&page=2": json({
        items: [],
        total: 0,
        page: 2,
        page_size: 25,
      }),
    });

    await api.initiatives({ q: "", problem: "scams", page: 2 });

    expect(calls[0].url).toBe("/api/initiatives?problem=scams&page=2");
  });

  it("throws ApiError with the detail", async () => {
    mockApi({
      "POST /api/initiatives/7/label": json({ detail: "Reviewer role required" }, 403),
    });

    const error = await api.label(7, { label: "shortlist" }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(403);
    expect((error as ApiError).message).toBe("Reviewer role required");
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
});
