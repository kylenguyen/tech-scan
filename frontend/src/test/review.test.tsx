import { screen, waitFor, within } from "@testing-library/react";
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
  it("shows how a new technology could help, marked as an AI suggestion", async () => {
    const queue = queueOf(["pending", "done", "done"]);
    queue.items[0].initiative = fixtures.summary({ ...fixtures.technology, id: 7 });
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queue),
      "GET /api/initiatives/7": json(fixtures.detail({ ...fixtures.technology, id: 7 })),
    });

    renderReview();

    const idea = within(await screen.findByRole("region", { name: "How this could help us" }));
    expect(idea.getByText(/Befriending services could offer it/)).toBeInTheDocument();
    expect(idea.getByText("Isolated seniors")).toBeInTheDocument();
    expect(idea.getByText("AI suggestion, not a fact from the source.")).toBeInTheDocument();
    expect(screen.getByText("Problem fit")).toBeInTheDocument();
    expect(screen.getByText(/· Tested with users$/)).toBeInTheDocument();
    expect(screen.getAllByText("New technology")).toHaveLength(2);
  });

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
    await screen.findByRole("button", { name: /Accept Shortlist/ });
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
    expect(await screen.findByRole("status")).toHaveTextContent("Saved as Shortlist");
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
    await screen.findByRole("button", { name: /Accept File/ });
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
    await screen.findByRole("button", { name: "1 Not relevant" });

    await user.keyboard("1");
    expect(await screen.findByText("Why not Shortlist?")).toBeInTheDocument();
    expect(screen.getByText("You picked Not relevant")).toBeInTheDocument();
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

  it("Escape goes back from the reason step", async () => {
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
    await screen.findByRole("button", { name: "1 Not relevant" });

    await user.keyboard("1");
    expect(await screen.findByText("Why not Shortlist?")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(screen.queryByText("Why not Shortlist?")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "1 Not relevant" })).toBeInTheDocument();
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("Enter saves without a reason", async () => {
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
    await screen.findByRole("button", { name: "1 Not relevant" });

    await user.keyboard("1");
    expect(await screen.findByText("Why not Shortlist?")).toBeInTheDocument();
    await user.keyboard("{Enter}");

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
    await screen.findByRole("button", { name: /Accept Shortlist/ });
    await user.click(screen.getByRole("button", { name: /Add note/ }));
    const note = screen.getByLabelText("Note (optional)");
    await user.type(note, "check PDPAj");
    await user.keyboard("{Backspace}");

    expect(note).toHaveValue("check PDPA");
    expect(calls.some((call) => call.url === "/api/initiatives/8")).toBe(false);

    await user.click(screen.getByRole("button", { name: /Accept Shortlist/ }));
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

  it("the note is kept when moving between items", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Add note/ }));
    const note = screen.getByLabelText("Note (optional)");
    await user.type(note, "abc");
    await user.keyboard("{Escape}");
    expect(note).not.toHaveFocus();

    await user.keyboard("j");
    expect(
      await screen.findByRole("heading", { name: "Proactive subsidy" }),
    ).toBeInTheDocument();
    await user.keyboard("k");
    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Note (optional)")).toHaveValue("abc");
  });

  it("n opens the note box", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Note (optional)")).not.toBeInTheDocument();

    await user.keyboard("n");
    const note = screen.getByLabelText("Note (optional)");
    expect(note).toHaveValue("");
    await waitFor(() => {
      expect(note).toHaveFocus();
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
    await screen.findByRole("button", { name: /Accept Shortlist/ });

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
    await screen.findByRole("button", { name: /Accept Shortlist/ });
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

  it("the toast undoes the save", async () => {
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
    await screen.findByRole("button", { name: /Accept Shortlist/ });
    await user.keyboard("{Enter}");
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Saved as Shortlist");
    expect(
      await screen.findByRole("heading", { name: "Proactive subsidy" }),
    ).toBeInTheDocument();

    await user.click(within(status).getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "DELETE")).toBe(true);
    });
    const del = calls.find((call) => call.method === "DELETE");
    expect(del?.url).toBe("/api/initiatives/7/label");
    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
  });

  it("? shows the shortcut list", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    await user.keyboard("?");
    expect(
      await screen.findByRole("dialog", { name: "Keyboard shortcuts" }),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Keyboard shortcuts" }),
      ).not.toBeInTheDocument();
    });

    await user.keyboard("?");
    const reopened = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await user.click(within(reopened).getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Keyboard shortcuts" }),
      ).not.toBeInTheDocument();
    });
  });

  it("shows the AI suggestion with its reason", async () => {
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
    });

    renderReview();

    const reason = await screen.findByText("Strong fit for case management priorities.");
    const card = reason.closest(".review-suggestion");
    expect(card).not.toBeNull();
    expect(card).toHaveTextContent("72%");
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
    expect(screen.queryByRole("button", { name: /Accept/ })).not.toBeInTheDocument();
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

  it("groups quotes under one source link per document", async () => {
    const evidence = fixtures.detail().evidence[0];
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
      "GET /api/initiatives/7": json(
        fixtures.detail({
          id: 7,
          name: NAMES[7],
          evidence: [
            {
              ...evidence,
              quotes: {
                stage: "The pilot started in March",
                outcomes_claimed: "Cut admin time by a third",
              },
            },
          ],
        }),
      ),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    await screen.findByText("The pilot started in March");
    expect(screen.getAllByRole("link", { name: "AI case-note assistant pilot" })).toHaveLength(1);
    expect(screen.getByText("Stage").closest("figcaption")).not.toBeNull();
    expect(screen.getByText("Outcomes claimed").closest("figcaption")).not.toBeNull();
  });

  it("links to the initiative page", async () => {
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open initiative page" })).toHaveAttribute(
      "href",
      "/initiatives/7",
    );
  });

  it("shows scores as bars and risk as a badge", async () => {
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
      "GET /api/initiatives/7": json(
        fixtures.detail({ id: 7, name: NAMES[7], risk_level: "medium" }),
      ),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Risk: Medium").closest("sgds-badge")).not.toBeNull();
    expect(document.querySelectorAll(".ts-score")).toHaveLength(5);
  });

  it("queue rows show the suggested label and priority", async () => {
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["pending", "pending", "pending"])),
      ...detailRoutes(),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    const row = screen.getByRole("button", { name: /AI case-note assistant/ });
    expect(row.textContent).toContain("Shortlist");
    expect(row.textContent).toContain("4.3");
  });

  it("queue filter shows pending or done items", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/review/queue": json(queueOf(["done", "pending", "pending"])),
      ...detailRoutes(),
    });

    renderReview();

    expect(
      await screen.findByRole("heading", { name: "Proactive subsidy" }),
    ).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Queue items" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "Done (1)" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Done (1)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.click(screen.getByRole("button", { name: "Pending (2)" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "All (3)" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
  });
});
