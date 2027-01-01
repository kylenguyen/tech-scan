import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { InitiativeDetail } from "../api/types";
import InitiativePage from "../pages/InitiativePage";
import type { MockCall, MockResponse } from "./utils";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

function mockInitiative(
  detail: InitiativeDetail | MockResponse,
  routes: Record<string, MockResponse | ((call: MockCall) => MockResponse)> = {},
): {
  calls: { method: string; url: string; body: unknown }[];
} {
  const route =
    "status" in detail ? detail : json(detail);
  return mockApi({
    "GET /api/auth/me": json(fixtures.me),
    "GET /api/meta": json(fixtures.meta),
    "GET /api/initiatives/7": route,
    ...routes,
  });
}

function renderInitiative(): void {
  renderWithProviders(<InitiativePage />, {
    route: "/initiatives/7",
    path: "/initiatives/:id",
  });
}

describe("Initiative page", () => {
  it("renders the header and scores", async () => {
    mockInitiative(
      fixtures.detail({
        score_reasons: { relevance: "Fits a priority workforce area." },
      }),
    );

    renderInitiative();

    expect(
      await screen.findByRole("heading", { level: 1, name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("United Kingdom · Leeds City Council · Tested with users"),
    ).toBeInTheDocument();

    const fitRow = screen.getByText("Problem fit").closest(".ts-score");
    expect(fitRow).not.toBeNull();
    expect(fitRow).toHaveTextContent("5");
    expect(fitRow).toHaveTextContent("Fits a priority workforce area.");
  });

  it("shows evidence quotes and the snapshot link", async () => {
    mockInitiative(fixtures.detail());

    renderInitiative();

    const quote = await screen.findByText("The pilot started in March");
    const blockquote = quote.closest("blockquote");
    expect(blockquote).not.toBeNull();
    expect(blockquote).toHaveTextContent("Readiness");

    const snapshotLink = screen.getByRole("link", { name: "View snapshot" });
    expect(snapshotLink).toHaveAttribute("href", "/api/documents/11/snapshot");
    expect(snapshotLink).toHaveAttribute("target", "_blank");
    expect(snapshotLink).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("marks machine-written text when unlabelled", async () => {
    mockInitiative(fixtures.detail({ label: null }));

    const first = renderWithProviders(<InitiativePage />, {
      route: "/initiatives/7",
      path: "/initiatives/:id",
    });

    expect(
      await screen.findByText("Machine-written summary, not yet confirmed by a reviewer."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Suggested: Shortlist (72%) — Strong fit for case management priorities.",
      ),
    ).toBeInTheDocument();

    first.unmount();
    mockInitiative(fixtures.detail({ label: "file" }));
    renderInitiative();

    expect(
      within(await screen.findByText("Current label:")).getByText("File"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Machine-written summary, not yet confirmed by a reviewer."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Suggested:/)).not.toBeInTheDocument();
  });

  it("shows how a technology could help, and nothing when there is no idea", async () => {
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives/7": json(fixtures.detail({ ...fixtures.technology, id: 7 })),
    });
    const first = renderWithProviders(<InitiativePage />, { route: "/initiatives/7", path: "/initiatives/:id" });
    expect(await screen.findByRole("region", { name: "How this could help us" })).toBeInTheDocument();
    expect(screen.getByText("Smart homes, sensors and care robots")).toBeInTheDocument();
    expect(screen.getByText("Readiness", { selector: ".ts-score-label" })).toBeInTheDocument();
    first.unmount();

    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/meta": json(fixtures.meta),
      "GET /api/initiatives/7": json(fixtures.detail()),
    });
    renderWithProviders(<InitiativePage />, { route: "/initiatives/7", path: "/initiatives/:id" });
    expect(await screen.findByText("Problem fit")).toBeInTheDocument();
    expect(screen.queryByText("How this could help us")).not.toBeInTheDocument();
  });

  it("renders the timeline and label history", async () => {
    mockInitiative(
      fixtures.detail({
        timeline: [
          {
            kind: "first_seen",
            from_readiness: null,
            to_readiness: null,
            occurred_at: "2026-12-21T03:00:00Z",
            document_id: null,
          },
          {
            kind: "readiness_change",
            from_readiness: "tested",
            to_readiness: "in_use",
            occurred_at: "2026-12-22T03:00:00Z",
            document_id: null,
          },
        ],
        labels: [
          {
            label: "shortlist",
            reason_code: "poor_fit_sg",
            note: "Check the PDPA angle.",
            username: "kyle",
            suggested_label: "shortlist",
            created_at: "2026-12-21T04:00:00Z",
          },
        ],
      }),
    );

    renderInitiative();

    expect(await screen.findByText("Readiness: Tested with users → In use elsewhere")).toBeInTheDocument();
    expect(screen.getByText("Shortlist by kyle on 21 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("Poor fit for Singapore")).toBeInTheDocument();
    expect(screen.getByText("Check the PDPA angle.")).toBeInTheDocument();
  });

  it("hides empty sections", async () => {
    mockInitiative(fixtures.detail());

    renderInitiative();

    await screen.findByRole("heading", { level: 1, name: "AI case-note assistant" });
    expect(
      screen.queryByRole("heading", { name: "Transferability checklist" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Risk" })).not.toBeInTheDocument();
  });

  it("shows not found", async () => {
    mockInitiative(json({ detail: "Technology not found" }, 404));

    renderInitiative();

    expect(await screen.findByText("Technology not found.")).toBeInTheDocument();
    const backLink = screen.getByRole("link", { name: "Back to Library" });
    expect(backLink).toHaveAttribute("href", "/library");
  });

  it("reviewer sets a label", async () => {
    const user = userEvent.setup();
    const { calls } = mockInitiative(fixtures.detail({ id: 7, label: null }), {
      "POST /api/initiatives/7/label": json(fixtures.summary({ id: 7, label: "shortlist" })),
    });

    renderInitiative();

    const group = await screen.findByRole("group", { name: "Set label" });
    await user.click(within(group).getByRole("button", { name: "Shortlist" }));

    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    const post = calls.find((call) => call.method === "POST");
    expect(post?.url).toBe("/api/initiatives/7/label");
    expect(post?.body).toEqual({ label: "shortlist", reason_code: null, note: null });
  });

  it("viewer sees no label buttons", async () => {
    mockInitiative(fixtures.detail(), {
      "GET /api/auth/me": json(fixtures.viewer),
    });

    renderInitiative();

    expect(
      await screen.findByRole("heading", { level: 1, name: "AI case-note assistant" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Set label" })).toBeNull();
  });

  it("undoes the last label", async () => {
    const user = userEvent.setup();
    const { calls } = mockInitiative(
      fixtures.detail({
        id: 7,
        label: "file",
        labels: [
          {
            label: "file",
            reason_code: null,
            note: null,
            username: "kyle",
            suggested_label: null,
            created_at: "2026-12-21T04:00:00Z",
          },
        ],
      }),
      {
        "DELETE /api/initiatives/7/label": json(fixtures.summary({ id: 7, label: null })),
      },
    );

    renderInitiative();

    const group = await screen.findByRole("group", { name: "Set label" });
    expect(within(group).getByRole("button", { name: "File" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Undo last label" }));

    await waitFor(() => {
      expect(calls.some((call) => call.method === "DELETE")).toBe(true);
    });
    const del = calls.find((call) => call.method === "DELETE");
    expect(del?.url).toBe("/api/initiatives/7/label");
  });

  it("breadcrumb links back to Library", async () => {
    mockInitiative(fixtures.detail());

    renderInitiative();

    await screen.findByRole("heading", { level: 1, name: "AI case-note assistant" });
    const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    const link = within(breadcrumb).getByRole("link", { name: "Library" });
    expect(link).toHaveAttribute("href", "/library");
  });

  it("checklist answers are badges", async () => {
    mockInitiative(
      fixtures.detail({
        checklist: [
          {
            item: "population_scale",
            answer: "partly",
            note: "Smaller cities only",
          },
        ],
      }),
    );

    renderInitiative();

    const answer = await screen.findByText("Partly");
    expect(answer.closest("sgds-badge")).not.toBeNull();
    expect(screen.getByText("Population and scale fit")).toBeInTheDocument();
  });
});
