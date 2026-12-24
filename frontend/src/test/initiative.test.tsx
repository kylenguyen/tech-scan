import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { InitiativeDetail } from "../api/types";
import InitiativePage from "../pages/InitiativePage";
import type { MockResponse } from "./utils";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

function mockInitiative(detail: InitiativeDetail | MockResponse): {
  calls: { method: string; url: string; body: unknown }[];
} {
  const route =
    "status" in detail ? detail : json(detail);
  return mockApi({
    "GET /api/auth/me": json(fixtures.me),
    "GET /api/meta": json(fixtures.meta),
    "GET /api/initiatives/7": route,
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
      screen.getByText("United Kingdom · Leeds City Council · Pilot"),
    ).toBeInTheDocument();

    const relevanceRow = screen.getByText("Relevance").closest("tr");
    expect(relevanceRow).not.toBeNull();
    expect(relevanceRow).toHaveTextContent("5");
    expect(relevanceRow).toHaveTextContent("Fits a priority workforce area.");
  });

  it("shows evidence quotes and the snapshot link", async () => {
    mockInitiative(fixtures.detail());

    renderInitiative();

    const quote = await screen.findByText("The pilot started in March");
    const blockquote = quote.closest("blockquote");
    expect(blockquote).not.toBeNull();
    expect(blockquote).toHaveTextContent("Stage");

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

    expect(await screen.findByText("Label: File")).toBeInTheDocument();
    expect(
      screen.queryByText("Machine-written summary, not yet confirmed by a reviewer."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Suggested:/)).not.toBeInTheDocument();
  });

  it("renders the timeline and label history", async () => {
    mockInitiative(
      fixtures.detail({
        timeline: [
          {
            kind: "first_seen",
            from_stage: null,
            to_stage: null,
            occurred_at: "2026-12-21T03:00:00Z",
            document_id: null,
          },
          {
            kind: "stage_change",
            from_stage: "pilot",
            to_stage: "scaled",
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

    expect(await screen.findByText("Stage: Pilot → Scaled")).toBeInTheDocument();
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
    mockInitiative(json({ detail: "Initiative not found" }, 404));

    renderInitiative();

    expect(await screen.findByText("Initiative not found.")).toBeInTheDocument();
    const backLink = screen.getByRole("link", { name: "Back to Library" });
    expect(backLink).toHaveAttribute("href", "/library");
  });
});
