import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import ReviewPage from "../pages/ReviewPage";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

const NAMES: Record<number, string> = {
  7: "AI case-note assistant",
  8: "Proactive subsidy",
  9: "Care-tech fund",
};

function queueOf(statuses: ("pending" | "done")[]): ReturnType<typeof fixtures.queue> {
  const base = fixtures.queue();
  const items = base.items.map((item, index) => ({
    ...item,
    status: statuses[index] ?? item.status,
    initiative: {
      ...item.initiative,
      name: NAMES[item.initiative.id] ?? item.initiative.name,
    },
  }));
  const pending = items.filter((item) => item.status === "pending").length;
  return {
    ...base,
    total: items.length,
    done: items.length - pending,
    minutes_left: Math.ceil(pending * 1.5),
    items,
  };
}

function detailRoutes() {
  return {
    "GET /api/initiatives/7": json(fixtures.detail({ id: 7, name: NAMES[7] })),
    "GET /api/initiatives/8": json(fixtures.detail({ id: 8, name: NAMES[8] })),
    "GET /api/initiatives/9": json(fixtures.detail({ id: 9, name: NAMES[9] })),
  };
}

function renderReview() {
  return renderWithProviders(<ReviewPage />, { route: "/review" });
}

describe("Review page", () => {
  it("shows progress and the first pending item", async () => {
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["done", "pending", "pending"])),
      ...detailRoutes(),
    });

    renderReview();

    expect(await screen.findByText("Queue 1 / 3")).toBeInTheDocument();
    expect(screen.getByText("~3 min left")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Proactive subsidy" }),
    ).toBeInTheDocument();
    expect(screen.getByText("The pilot started in March")).toBeInTheDocument();
    expect(calls.some((call) => call.url === "/api/initiatives/8")).toBe(true);
    expect(calls.some((call) => call.url === "/api/initiatives/7")).toBe(false);
  });

  it("Enter accepts the suggestion", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["done", "pending", "pending"])),
      ...detailRoutes(),
      "POST /api/initiatives/8/label": json(fixtures.summary({ id: 8, label: "shortlist" })),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "Proactive subsidy" }),
    ).toBeInTheDocument();
    await screen.findByText("4 Shortlist");
    await user.keyboard("{Enter}");

    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    const post = calls.find((call) => call.method === "POST");
    expect(post?.url).toBe("/api/initiatives/8/label");
    expect(post?.body).toEqual({ label: "shortlist", reason_code: null, note: null });
    expect(
      await screen.findByRole("heading", { name: "Care-tech fund" }),
    ).toBeInTheDocument();
  });

  it("a matching number key saves at once", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
      "GET /api/initiatives/7": json(
        fixtures.detail({ id: 7, name: NAMES[7], suggested_label: "file" }),
      ),
      "POST /api/initiatives/7/label": json(fixtures.summary({ id: 7, label: "file" })),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    await screen.findByText("2 File");
    await user.keyboard("2");

    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    const post = calls.find((call) => call.method === "POST");
    expect(post?.url).toBe("/api/initiatives/7/label");
    expect(post?.body).toEqual({ label: "file", reason_code: null, note: null });
    expect(screen.queryByText("Why not Shortlist?")).not.toBeInTheDocument();
  });

  it("a different label asks for a reason", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
      "POST /api/initiatives/7/label": json(fixtures.summary({ id: 7, label: "not_relevant" })),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    await screen.findByText("1 Not relevant");

    await user.keyboard("1");
    expect(await screen.findByText("Why not Shortlist?")).toBeInTheDocument();
    expect(calls.some((call) => call.method === "POST")).toBe(false);

    await user.keyboard("5");
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    const post = calls.find((call) => call.method === "POST");
    expect(post?.url).toBe("/api/initiatives/7/label");
    expect(post?.body).toEqual({
      label: "not_relevant",
      reason_code: "poor_fit_sg",
      note: null,
    });
  });

  it("Escape saves without a reason", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
      "POST /api/initiatives/7/label": json(fixtures.summary({ id: 7, label: "not_relevant" })),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    await screen.findByText("1 Not relevant");

    await user.keyboard("1");
    expect(await screen.findByText("Why not Shortlist?")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    const post = calls.find((call) => call.method === "POST");
    expect(post?.url).toBe("/api/initiatives/7/label");
    expect(post?.body).toEqual({
      label: "not_relevant",
      reason_code: null,
      note: null,
    });
  });

  it("the note is sent", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
      "POST /api/initiatives/7/label": json(fixtures.summary({ id: 7, label: "shortlist" })),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    await screen.findByText("4 Shortlist");
    const note = screen.getByLabelText("Note (optional)");
    await user.type(note, "check PDPAj");
    await user.keyboard("{Backspace}");

    expect(note).toHaveValue("check PDPA");
    expect(calls.some((call) => call.url === "/api/initiatives/8")).toBe(false);

    await user.click(screen.getByText("4 Shortlist"));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    const post = calls.find((call) => call.method === "POST");
    expect(post?.url).toBe("/api/initiatives/7/label");
    expect(post?.body).toEqual({
      label: "shortlist",
      reason_code: null,
      note: "check PDPA",
    });
  });

  it("j and k move the selection", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    await screen.findByText("4 Shortlist");

    await user.keyboard("j");
    expect(
      await screen.findByRole("heading", { name: "Proactive subsidy" }),
    ).toBeInTheDocument();
    expect(calls.some((call) => call.url === "/api/initiatives/8")).toBe(true);
    expect(
      screen.getByRole("button", { name: /Proactive subsidy/ }),
    ).toHaveAttribute("aria-current", "true");

    await user.keyboard("k");
    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /AI case-note assistant/ }),
    ).toHaveAttribute("aria-current", "true");
  });

  it("u undoes the last label", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
      "POST /api/initiatives/7/label": json(fixtures.summary({ id: 7, label: "shortlist" })),
      "DELETE /api/initiatives/7/label": json(fixtures.summary({ id: 7, label: null })),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    await screen.findByText("4 Shortlist");
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(
      await screen.findByRole("heading", { name: "Proactive subsidy" }),
    ).toBeInTheDocument();

    await user.keyboard("u");
    await waitFor(() => {
      expect(calls.some((call) => call.method === "DELETE")).toBe(true);
    });
    const del = calls.find((call) => call.method === "DELETE");
    expect(del?.url).toBe("/api/initiatives/7/label");
    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
  });

  it("viewers see a read-only view", async () => {
    const user = userEvent.setup();
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.viewer),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
    });

    renderReview();

    expect(await screen.findByText("View only: reviewers label items.")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("4 Shortlist")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Note (optional)")).not.toBeInTheDocument();

    await user.keyboard("{Enter}");
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("empty queue", async () => {
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(
        fixtures.queue({ total: 0, done: 0, minutes_left: 0, items: [] }),
      ),
      ...detailRoutes(),
    });

    renderReview();

    expect(
      await screen.findByText("Nothing to review this week. New items arrive after the next scan."),
    ).toBeInTheDocument();
  });
});
