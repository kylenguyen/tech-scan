import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import WeeklyListPage from "../pages/WeeklyListPage";
import { listEntry, weeklyList } from "./scan-fixtures";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

function mockSignedIn(list: ReturnType<typeof weeklyList>): void {
  mockApi({
    "GET /api/auth/me": json(fixtures.me),
    "GET /api/list": json(list),
  });
}

describe("Weekly list page", () => {
  it("shows each publication with its source, technology and claims", async () => {
    const entry = listEntry({
      title: "Quantum link trial in the city",
      title_english: "Quantum link trial in the city",
      publisher: "Example Journal",
      publisher_type: "Peer-reviewed journal",
      country: "GB",
      published_at: "2027-01-03T09:00:00Z",
      via: { publisher: "Tech News", url: "https://news.example/quantum-link" },
    });
    mockSignedIn(weeklyList({ entries: [entry] }));

    const { container } = renderWithProviders(<WeeklyListPage />, { route: "/" });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Weekly list" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Week of 4 Jan 2027 · 1 publication"),
    ).toBeInTheDocument();

    const article = container.querySelector("article.ts-card") as HTMLElement;
    expect(article).not.toBeNull();
    const item = within(article);
    expect(item.getByText("1")).toBeInTheDocument();
    const titleLink = item.getByRole("link", { name: "Quantum link trial in the city" });
    expect(titleLink).toHaveAttribute("href", "https://example.org/quantum-link");
    expect(titleLink).toHaveAttribute("target", "_blank");
    expect(titleLink).toHaveAttribute("rel", "noreferrer");
    expect(item.getByText("In English: Quantum link trial in the city")).toBeInTheDocument();
    expect(
      item.getByText("Example Journal · Peer-reviewed journal · United Kingdom · 3 Jan 2027"),
    ).toBeInTheDocument();
    const viaLink = item.getByRole("link", { name: "Tech News" });
    expect(viaLink).toHaveAttribute("href", "https://news.example/quantum-link");
    expect(article).toHaveTextContent("Found through Tech News");
    const techLink = item.getByRole("link", { name: "Quantum networking" });
    expect(techLink).toHaveAttribute("href", "/technologies/3");
    expect(item.getByText("Prototype")).toHaveClass("ts-chip");
    expect(item.getByText("Networks")).toHaveClass("ts-chip");
    expect(item.getByText("What is new")).toBeInTheDocument();
    expect(item.getByText("It links two quantum computers across the city.")).toBeInTheDocument();
    expect(item.getByText("Application")).toBeInTheDocument();
    expect(item.getByText("Secure data links")).toBeInTheDocument();
    expect(item.getByText("Main limit")).toBeInTheDocument();
    expect(item.getByText("Needs a direct line of sight.")).toBeInTheDocument();
    expect(
      item.getByText("Score 72 of 100 · Advance 4 · Movement 3 · Reach 3"),
    ).toBeInTheDocument();
    expect(item.getByText("Link to MSF: Direct")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Advance, movement and reach are scored from 0 to 5. The link to MSF does not affect the order.",
      ),
    ).toBeInTheDocument();
  });

  it("leaves out what the publication does not say", async () => {
    const entry = listEntry({
      title_english: null,
      country: null,
      via: null,
      application: null,
      main_limit: null,
    });
    mockSignedIn(weeklyList({ entries: [entry] }));

    const { container } = renderWithProviders(<WeeklyListPage />, { route: "/" });

    const titleLink = await screen.findByRole("link", {
      name: "Quantum link trial in the city",
    });
    const article = titleLink.closest("article") as HTMLElement;
    const item = within(article);
    expect(container).toContainElement(article);
    expect(item.getByText("What is new")).toBeInTheDocument();
    expect(item.getByText("It links two quantum computers across the city.")).toBeInTheDocument();
    expect(item.queryByText(/^In English:/)).not.toBeInTheDocument();
    expect(item.queryByText("Application")).not.toBeInTheDocument();
    expect(item.queryByText("Main limit")).not.toBeInTheDocument();
    expect(item.queryByText(/United Kingdom|Country not stated/)).not.toBeInTheDocument();
    expect(item.queryByText(/Found through/)).not.toBeInTheDocument();
    expect(item.getByText("Example Journal · Peer-reviewed journal · 3 Jan 2027")).toBeInTheDocument();
  });

  it("marks a new technology, a found date and notes", async () => {
    const entry = listEntry({
      date_kind: "found",
      notes: ["State media.", "Company research."],
      technology: { id: 3, name: "Quantum networking", is_new: true, msf_link: null },
    });
    mockSignedIn(weeklyList({ entries: [entry] }));

    renderWithProviders(<WeeklyListPage />, { route: "/" });

    const titleLink = await screen.findByRole("link", {
      name: "Quantum link trial in the city",
    });
    const article = titleLink.closest("article") as HTMLElement;
    const item = within(article);
    expect(item.getByText("New")).toHaveClass("ts-chip");
    expect(
      item.getByText("Example Journal · Peer-reviewed journal · United Kingdom · found 3 Jan 2027"),
    ).toBeInTheDocument();
    expect(item.getByText("Link to MSF: Not labelled yet")).toBeInTheDocument();
    expect(item.getByText("State media.")).toBeInTheDocument();
    expect(item.getByText("Company research.")).toBeInTheDocument();
  });

  it("opens an earlier week", async () => {
    const user = userEvent.setup();
    const latest = weeklyList({
      week_start: "2027-01-04",
      weeks: ["2027-01-04", "2026-12-28"],
      entries: [listEntry({ title: "Newer publication title" })],
    });
    const earlier = weeklyList({
      week_start: "2026-12-28",
      weeks: ["2027-01-04", "2026-12-28"],
      entries: [listEntry({ title: "Older publication title" })],
    });
    const { calls } = mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/list": json(latest),
      "GET /api/list?week=2026-12-28": json(earlier),
    });

    renderWithProviders(<WeeklyListPage />, { route: "/" });

    expect(await screen.findByText("Newer publication title")).toBeInTheDocument();
    const select = screen.getByLabelText("Week");
    expect(select).toHaveValue("2027-01-04");
    const options = within(select)
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual(["4 Jan 2027", "28 Dec 2026"]);

    await user.selectOptions(select, "2026-12-28");

    expect(await screen.findByText("Older publication title")).toBeInTheDocument();
    expect(
      await screen.findByText("Week of 28 Dec 2026 · 1 publication"),
    ).toBeInTheDocument();
    expect(calls.some((call) => call.url === "/api/list?week=2026-12-28")).toBe(true);
  });

  it("reports the last scan and links to failed sources", async () => {
    mockSignedIn(
      weeklyList({
        last_scan: {
          status: "success",
          started_at: "2027-01-06T02:00:00Z",
          finished_at: "2027-01-06T03:00:00Z",
          feeds_read: 6,
          feeds_failed: 1,
          new_publications: 7,
        },
      }),
    );

    const first = renderWithProviders(<WeeklyListPage />, { route: "/" });

    const status = await screen.findByText(/Last scan 6 Jan 2027/);
    expect(status).toHaveTextContent(
      "Last scan 6 Jan 2027 · 6 feeds read, 1 failed · 7 new publications",
    );
    expect(screen.getByRole("link", { name: "1 failed" })).toHaveAttribute("href", "/sources");
    first.unmount();

    mockSignedIn(
      weeklyList({
        last_scan: {
          status: "failed",
          started_at: "2027-01-06T02:00:00Z",
          finished_at: "2027-01-06T03:00:00Z",
          feeds_read: 6,
          feeds_failed: 0,
          new_publications: 7,
        },
      }),
    );
    const second = renderWithProviders(<WeeklyListPage />, { route: "/" });

    expect(
      await screen.findByText("The last scan failed. Check the server log."),
    ).toBeInTheDocument();
    const cleanStatus = screen.getByText(/Last scan 6 Jan 2027/);
    expect(cleanStatus).toHaveTextContent(
      "Last scan 6 Jan 2027 · 6 feeds read · 7 new publications",
    );
    expect(cleanStatus).not.toHaveTextContent("0 failed");
    second.unmount();

    mockSignedIn(
      weeklyList({
        last_scan: {
          status: "running",
          started_at: "2027-01-06T02:00:00Z",
          finished_at: null,
          feeds_read: 0,
          feeds_failed: 0,
          new_publications: 0,
        },
      }),
    );
    const third = renderWithProviders(<WeeklyListPage />, { route: "/" });

    expect(await screen.findByText("Scan running since 6 Jan 2027")).toBeInTheDocument();
    third.unmount();

    mockSignedIn(weeklyList({ last_scan: null }));
    renderWithProviders(<WeeklyListPage />, { route: "/" });

    expect(await screen.findByText("No scans yet")).toBeInTheDocument();
  });

  it("says when there is no list yet", async () => {
    mockSignedIn(weeklyList({ week_start: null, weeks: [], entries: [], last_scan: null }));

    renderWithProviders(<WeeklyListPage />, { route: "/" });

    expect(await screen.findByText("No list yet. The first scan makes one.")).toBeInTheDocument();
    expect(screen.getByText("No scans yet")).toBeInTheDocument();
    expect(screen.queryByText(/^Week of/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Week")).not.toBeInTheDocument();
  });

  it("shows an error from the server", async () => {
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/list": json({ detail: "Server broke" }, 500),
    });

    renderWithProviders(<WeeklyListPage />, { route: "/" });

    expect(
      await screen.findByText(
        "Something went wrong in Tech Scan. It was not caused by anything you did.",
      ),
    ).toBeInTheDocument();
  });
});
