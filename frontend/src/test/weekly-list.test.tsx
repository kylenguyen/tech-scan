import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WeeklyListPage from "../pages/WeeklyListPage";
import { listEntry, weeklyList } from "./scan-fixtures";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

function mockSignedIn(list: ReturnType<typeof weeklyList>): void {
  mockApi({
    "GET /api/auth/me": json(fixtures.me),
    "GET /api/list": json(list),
  });
}

/** The value beside a term of a description list. */
function valueOf(item: { getAllByText: typeof screen.getAllByText }, term: string): Element | null {
  return item.getAllByText(term, { selector: "dt" })[0].nextElementSibling;
}

function stubWidth(wide: boolean): void {
  vi.stubGlobal("matchMedia", () => ({
    matches: wide,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

describe("Weekly list page", () => {
  beforeEach(() => stubWidth(false));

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

    const article = container.querySelector("article.weekly-entry") as HTMLElement;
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
    expect(item.getByText("Networks")).toHaveClass("ts-chip");
    expect(valueOf(item, "Stage in this publication")).toHaveTextContent(/^Prototype$/);
    expect(valueOf(item, "Technology's overall stage")).toHaveTextContent(/^Prototype$/);
    expect(item.getByText("What is new")).toBeInTheDocument();
    expect(item.getByText("It links two quantum computers across the city.")).toBeInTheDocument();
    expect(item.getByText("Application")).toBeInTheDocument();
    expect(item.getByText("Secure data links")).toBeInTheDocument();
    expect(item.getByText("Main limit")).toBeInTheDocument();
    expect(item.getByText("Needs a direct line of sight.")).toBeInTheDocument();
    expect(article).toHaveTextContent("Score 72 of 100");
    expect(valueOf(item, "Advance")).toHaveTextContent(/^32 of 40$/);
    expect(valueOf(item, "Movement")).toHaveTextContent(/^18 of 30$/);
    expect(valueOf(item, "Reach")).toHaveTextContent(/^12 of 20$/);
    expect(valueOf(item, "Source")).toHaveTextContent(/^10 of 10$/);
    expect(valueOf(item, "Link to MSF")).toHaveTextContent(/^Direct$/);
  });

  it("says what the publication does not say", async () => {
    const entry = listEntry({
      title_english: null,
      country: null,
      via: null,
      application: null,
      main_limit: null,
      published_at: null,
    });
    mockSignedIn(weeklyList({ entries: [entry] }));

    const { container } = renderWithProviders(<WeeklyListPage />, { route: "/" });

    const heading = await screen.findByRole("heading", {
      level: 2,
      name: "Quantum link trial in the city",
    });
    const article = heading.closest("article") as HTMLElement;
    const item = within(article);
    expect(container).toContainElement(article);
    expect(item.getByText("What is new")).toBeInTheDocument();
    expect(item.getByText("It links two quantum computers across the city.")).toBeInTheDocument();
    expect(item.queryByText(/^In English:/)).not.toBeInTheDocument();
    expect(item.getByText("Application")).toBeInTheDocument();
    expect(item.getByText("Main limit")).toBeInTheDocument();
    expect(item.getAllByText("None found on its page")).toHaveLength(2);
    expect(item.queryByText(/United Kingdom|Country not stated/)).not.toBeInTheDocument();
    expect(item.queryByText(/Found through/)).not.toBeInTheDocument();
    const meta = item.getByText(/^Example Journal · Peer-reviewed journal ·/);
    expect(meta).toHaveTextContent("Example Journal · Peer-reviewed journal · no date found");
    expect(meta.textContent?.endsWith("· no date found")).toBe(true);
  });

  it("marks a new technology, a found date and notes", async () => {
    const entry = listEntry({
      date_kind: "found",
      notes: ["State media.", "Company research."],
      technology: { id: 3, name: "Quantum networking", is_new: true, msf_link: null },
    });
    mockSignedIn(weeklyList({ entries: [entry] }));

    renderWithProviders(<WeeklyListPage />, { route: "/" });

    const heading = await screen.findByRole("heading", {
      level: 2,
      name: "Quantum link trial in the city",
    });
    const article = heading.closest("article") as HTMLElement;
    const item = within(article);
    expect(item.getByText("New")).toHaveClass("ts-chip");
    expect(
      item.getByText("Example Journal · Peer-reviewed journal · United Kingdom · found 3 Jan 2027"),
    ).toBeInTheDocument();
    expect(valueOf(item, "Link to MSF")).toHaveTextContent(/^Not labelled yet$/);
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

    expect(
      await screen.findByRole("heading", { level: 2, name: "Newer publication title" }),
    ).toBeInTheDocument();
    const select = screen.getByLabelText("Week");
    expect(select).toHaveValue("2027-01-04");
    const options = within(select)
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual(["4 Jan 2027", "28 Dec 2026"]);

    await user.selectOptions(select, "2026-12-28");

    expect(
      await screen.findByRole("heading", { level: 2, name: "Older publication title" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Week of 28 Dec 2026 · 1 publication"),
    ).toBeInTheDocument();
    expect(calls.some((call) => call.url === "/api/list?week=2026-12-28")).toBe(true);
  });

  it("reports the last scan and links to failed sources", async () => {
    mockSignedIn(
      weeklyList({
        sources: { total: 6, failed: 1, countries_out: [] },
        last_scan: {
          status: "success",
          started_at: "2027-01-06T02:00:00Z",
          finished_at: "2027-01-06T03:00:00Z",
          new_publications: 7,
        },
      }),
    );

    const first = renderWithProviders(<WeeklyListPage />, { route: "/" });

    const status = await screen.findByText(/Last scan 6 Jan 2027/);
    expect(status).toHaveTextContent(
      "Last scan 6 Jan 2027 · 6 sources, 1 failed · 7 new publications",
    );
    expect(screen.getByRole("link", { name: "1 failed" })).toHaveAttribute(
      "href",
      "/sources?status=failed",
    );
    first.unmount();

    mockSignedIn(
      weeklyList({
        sources: { total: 6, failed: 0, countries_out: [] },
        last_scan: {
          status: "failed",
          started_at: "2027-01-06T02:00:00Z",
          finished_at: "2027-01-06T03:00:00Z",
          new_publications: 7,
        },
      }),
    );
    const second = renderWithProviders(<WeeklyListPage />, { route: "/" });

    expect(
      await screen.findByText(
        "The last scan, on 6 Jan 2027, did not finish. The next one starts on its own.",
      ),
    ).toBeInTheDocument();
    const cleanStatus = screen.getByText(/Last scan 6 Jan 2027/);
    expect(cleanStatus).toHaveTextContent(
      "Last scan 6 Jan 2027 · 6 sources · 7 new publications",
    );
    expect(cleanStatus).not.toHaveTextContent("0 failed");
    second.unmount();

    mockSignedIn(
      weeklyList({
        last_scan: {
          status: "running",
          started_at: "2027-01-06T02:00:00Z",
          finished_at: null,
          new_publications: 0,
        },
      }),
    );
    const third = renderWithProviders(<WeeklyListPage />, { route: "/" });

    expect(
      await screen.findByText("Scan running since 6 Jan 2027 · 6 sources"),
    ).toBeInTheDocument();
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

  it("lists every title with a way to its entry", async () => {
    const entries = [
      listEntry({
        id: 42,
        position: 1,
        title: "First title",
        title_english: "First English title",
        stage: "Trial",
        score: 72,
      }),
      listEntry({
        id: 43,
        position: 2,
        title: "Second title",
        title_english: null,
        stage: "Early use",
        score: 58,
      }),
    ];
    mockSignedIn(weeklyList({ entries }));

    const { container } = renderWithProviders(<WeeklyListPage />, {
      route: "/?week=2027-01-04",
    });

    const overview = await screen.findByRole("navigation", {
      name: "Publications in this list",
    });
    const links = within(overview).getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "/?week=2027-01-04#entry-42");
    expect(links[1]).toHaveAttribute("href", "/?week=2027-01-04#entry-43");
    expect(within(overview).getByRole("link", { name: "First English title" })).toBeInTheDocument();
    expect(within(overview).getByRole("link", { name: "Second title" })).toBeInTheDocument();
    expect(within(overview).getByText("Trial")).toBeInTheDocument();
    expect(within(overview).getByText("Early use")).toBeInTheDocument();
    expect(within(overview).getByText("72")).toHaveTextContent("Score 72");
    expect(within(overview).queryByText("Read with care")).not.toBeInTheDocument();
    expect(links[0]).not.toHaveAttribute("aria-current");
    const articles = container.querySelectorAll("article");
    expect(articles).toHaveLength(2);
    expect(articles[0]).toHaveAttribute("id", "at-entry-42");
    expect(articles[1]).toHaveAttribute("id", "at-entry-43");
  });

  it("opens at the entry in the address", async () => {
    const entries = [
      listEntry({ id: 42, position: 1 }),
      listEntry({ id: 43, position: 2, title: "Second publication" }),
    ];
    mockSignedIn(weeklyList({ entries }));

    renderWithProviders(<WeeklyListPage />, { route: "/?week=2027-01-04#entry-43" });

    await waitFor(() => {
      const article = document.getElementById("at-entry-43");
      expect(article).not.toBeNull();
      expect(article).toHaveFocus();
    });
    expect(document.getElementById("entry-43")).toBeNull();
  });

  it("shows the chosen entry beside the list on a wide screen", async () => {
    stubWidth(true);
    const user = userEvent.setup();
    const entries = [
      listEntry({ id: 42, position: 1, title: "First title" }),
      listEntry({ id: 43, position: 2, title: "Second title" }),
    ];
    mockSignedIn(weeklyList({ entries }));

    const { container } = renderWithProviders(<WeeklyListPage />, { route: "/" });
    const overview = within(
      await screen.findByRole("navigation", { name: "Publications in this list" }),
    );
    const first = overview.getByRole("link", { name: "First title" });
    const second = overview.getByRole("link", { name: "Second title" });
    const chosen = () =>
      [...container.querySelectorAll(".weekly-selected article")].map((article) => article.id);

    expect(first).toHaveAttribute("aria-current", "true");
    expect(chosen()).toEqual(["at-entry-42"]);

    await user.click(second);
    expect(second).toHaveAttribute("aria-current", "true");
    expect(first).not.toHaveAttribute("aria-current");
    expect(chosen()).toEqual(["at-entry-43"]);
    expect(second).toHaveFocus();
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("moves through the list with the arrow keys", async () => {
    stubWidth(true);
    const user = userEvent.setup();
    const entries = [
      listEntry({ id: 42, position: 1, title: "First title" }),
      listEntry({ id: 43, position: 2, title: "Second title" }),
      listEntry({ id: 44, position: 3, title: "Third title" }),
    ];
    mockSignedIn(weeklyList({ entries }));

    const { container } = renderWithProviders(<WeeklyListPage />, { route: "/" });
    const overview = within(
      await screen.findByRole("navigation", { name: "Publications in this list" }),
    );
    const first = overview.getByRole("link", { name: "First title" });
    const second = overview.getByRole("link", { name: "Second title" });
    const chosen = () =>
      [...container.querySelectorAll(".weekly-selected article")].map((article) => article.id);

    first.focus();
    await user.keyboard("{ArrowDown}");
    expect(second).toHaveFocus();
    expect(second).toHaveAttribute("aria-current", "true");
    expect(chosen()).toEqual(["at-entry-43"]);

    await user.keyboard("{ArrowUp}");
    expect(first).toHaveFocus();
    expect(first).toHaveAttribute("aria-current", "true");
    expect(chosen()).toEqual(["at-entry-42"]);

    await user.keyboard("{ArrowUp}");
    expect(first).toHaveFocus();
    expect(chosen()).toEqual(["at-entry-42"]);

    await user.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => {
      expect(document.getElementById("at-entry-43")).toHaveFocus();
    });
  });

  it("moves to the next entry from an entry's text", async () => {
    stubWidth(true);
    const user = userEvent.setup();
    const entries = [
      listEntry({ id: 42, position: 1, title: "First title" }),
      listEntry({ id: 43, position: 2, title: "Second title" }),
      listEntry({ id: 44, position: 3, title: "Third title" }),
    ];
    mockSignedIn(weeklyList({ entries }));

    const { container } = renderWithProviders(<WeeklyListPage />, { route: "/" });
    await screen.findByRole("heading", { level: 2, name: "First title" });
    const chosen = () =>
      [...container.querySelectorAll(".weekly-selected article")].map((article) => article.id);
    const first = document.getElementById("at-entry-42") as HTMLElement;
    const second = document.getElementById("at-entry-43") as HTMLElement;

    first.focus();
    await user.keyboard("{ArrowRight}");
    await waitFor(() => {
      expect(second).toHaveFocus();
    });
    expect(chosen()).toEqual(["at-entry-43"]);

    await user.keyboard("{ArrowLeft}");
    await waitFor(() => {
      expect(first).toHaveFocus();
    });
    expect(chosen()).toEqual(["at-entry-42"]);

    await user.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(first).toHaveFocus();
    expect(chosen()).toEqual(["at-entry-42"]);
  });

  it("leaves the arrow keys alone on a narrow screen", async () => {
    const user = userEvent.setup();
    const entries = [
      listEntry({ id: 42, position: 1, title: "First title" }),
      listEntry({ id: 43, position: 2, title: "Second title" }),
      listEntry({ id: 44, position: 3, title: "Third title" }),
    ];
    mockSignedIn(weeklyList({ entries }));

    renderWithProviders(<WeeklyListPage />, { route: "/" });
    const overview = within(
      await screen.findByRole("navigation", { name: "Publications in this list" }),
    );
    const first = overview.getByRole("link", { name: "First title" });

    first.focus();
    await user.keyboard("{ArrowDown}");
    expect(first).toHaveFocus();
  });

  it("jumps to the entry on a narrow screen", async () => {
    const user = userEvent.setup();
    const entries = [
      listEntry({ id: 42, position: 1, title: "First title" }),
      listEntry({ id: 43, position: 2, title: "Second title" }),
    ];
    mockSignedIn(weeklyList({ entries }));

    renderWithProviders(<WeeklyListPage />, { route: "/" });
    const overview = within(
      await screen.findByRole("navigation", { name: "Publications in this list" }),
    );
    await user.click(overview.getByRole("link", { name: "Second title" }));

    const article = document.getElementById("at-entry-43");
    expect(article).toHaveFocus();
    expect(article?.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("shows warnings before what is new", async () => {
    const entry = listEntry({ notes: ["State media."] });
    mockSignedIn(weeklyList({ entries: [entry] }));

    renderWithProviders(<WeeklyListPage />, { route: "/" });

    const heading = await screen.findByRole("heading", {
      level: 2,
      name: "Quantum link trial in the city",
    });
    const article = heading.closest("article") as HTMLElement;
    const item = within(article);
    const note = item.getByText("State media.");
    const whatsNew = item.getByText("What is new");
    expect(note.compareDocumentPosition(whatsNew) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const address = item.getByText("https://example.org/quantum-link");
    expect(address.tagName).toBe("P");
    expect(address.closest("a")).toBeNull();
    expect(
      item.queryByRole("link", { name: "https://example.org/quantum-link" }),
    ).not.toBeInTheDocument();
  });

  it("says why this week has no list", async () => {
    const cases = [
      {
        list: weeklyList({
          week_start: "2026-12-28",
          weeks: ["2026-12-28"],
          this_week: { week_start: "2027-01-04", status: "running" },
          last_scan: {
            status: "running",
            started_at: "2027-01-06T02:00:00Z",
            finished_at: null,
            new_publications: 0,
          },
        }),
        sentence:
          "There is no list yet for this week, 4 Jan 2027. The scan is running now. Showing the week of 28 Dec 2026 instead.",
      },
      {
        list: weeklyList({
          week_start: "2026-12-28",
          weeks: ["2026-12-28"],
          this_week: { week_start: "2027-01-04", status: "failed" },
          last_scan: {
            status: "failed",
            started_at: "2027-01-06T02:00:00Z",
            finished_at: "2027-01-06T03:00:00Z",
            new_publications: 0,
          },
        }),
        sentence:
          "There is no list yet for this week, 4 Jan 2027. The last scan, on 6 Jan 2027, did not finish. The next one starts on its own. Showing the week of 28 Dec 2026 instead.",
      },
      {
        list: weeklyList({
          week_start: "2026-12-28",
          weeks: ["2026-12-28"],
          this_week: { week_start: "2027-01-04", status: "not_scanned" },
          last_scan: null,
        }),
        sentence:
          "There is no list yet for this week, 4 Jan 2027. No scan has run yet this week. Showing the week of 28 Dec 2026 instead.",
      },
      {
        list: weeklyList({
          week_start: "2026-12-28",
          weeks: ["2026-12-28"],
          this_week: { week_start: "2027-01-04", status: "nothing_passed" },
          last_scan: {
            status: "success",
            started_at: "2027-01-06T02:00:00Z",
            finished_at: "2027-01-06T03:00:00Z",
            new_publications: 0,
          },
        }),
        sentence:
          "There is no list yet for this week, 4 Jan 2027. The last scan, on 6 Jan 2027, found nothing that passed its checks. Showing the week of 28 Dec 2026 instead.",
      },
    ];

    for (const item of cases) {
      mockSignedIn(item.list);
      const rendered = renderWithProviders(<WeeklyListPage />, { route: "/" });
      expect(await screen.findByText(item.sentence)).toBeInTheDocument();
      expect(document.body.textContent).not.toContain("server log");
      rendered.unmount();
    }

    mockSignedIn(
      weeklyList({
        week_start: "2026-12-21",
        weeks: ["2026-12-28", "2026-12-21"],
        this_week: { week_start: "2027-01-04", status: "running" },
        last_scan: {
          status: "running",
          started_at: "2027-01-06T02:00:00Z",
          finished_at: null,
          new_publications: 0,
        },
      }),
    );
    renderWithProviders(<WeeklyListPage />, { route: "/" });

    expect(
      await screen.findByRole("heading", { level: 2, name: "Quantum link trial in the city" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/There is no list yet for this week/)).not.toBeInTheDocument();
  });

  it("offers the newest list for an unknown week", async () => {
    mockApi({
      "GET /api/auth/me": json(fixtures.me),
      "GET /api/list?week=2020-01-06": json({ detail: "No list for that week" }, 404),
    });

    renderWithProviders(<WeeklyListPage />, { route: "/?week=2020-01-06" });

    expect(await screen.findByText("There is no list for that week.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the newest list" })).toHaveAttribute("href", "/");
  });

  it("gives the type of source and the reason for care in a row", async () => {
    const entry = listEntry({
      publisher_type: "State media",
      cautions: ["Needs a second source", "Abstract only"],
    });
    mockSignedIn(weeklyList({ entries: [entry] }));

    renderWithProviders(<WeeklyListPage />, { route: "/" });

    const overview = await screen.findByRole("navigation", {
      name: "Publications in this list",
    });
    const item = within(overview);
    const type = item.getByText("State media");
    const caution = item.getByText("Needs a second source");
    const abstract = item.getByText("Abstract only");
    const stage = item.getByText("Prototype");
    expect(caution).toHaveClass("weekly-care");
    expect(abstract).toHaveClass("weekly-care");
    expect(type.compareDocumentPosition(caution) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      caution.compareDocumentPosition(abstract) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(abstract.compareDocumentPosition(stage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("Read with care")).not.toBeInTheDocument();
  });

  it("shows points that add up to the score", async () => {
    const entry = listEntry({
      points: { advance: 32, movement: 18, reach: 16, source: 10 },
      score: 76,
    });
    mockSignedIn(weeklyList({ entries: [entry] }));

    renderWithProviders(<WeeklyListPage />, { route: "/" });

    const heading = await screen.findByRole("heading", {
      level: 2,
      name: "Quantum link trial in the city",
    });
    const article = heading.closest("article") as HTMLElement;
    const item = within(article);
    expect(item.getByText("76")).toBeInTheDocument();
    expect(valueOf(item, "Advance")).toHaveTextContent(/^32 of 40$/);
    expect(valueOf(item, "Movement")).toHaveTextContent(/^18 of 30$/);
    expect(valueOf(item, "Reach")).toHaveTextContent(/^16 of 20$/);
    expect(valueOf(item, "Source")).toHaveTextContent(/^10 of 10$/);
    const advance = valueOf(item, "Advance") as HTMLElement;
    expect(advance.querySelector(".weekly-bar > span")).toHaveStyle("width: 80%");
  });

  it("names a country with no working source", async () => {
    mockSignedIn(
      weeklyList({
        sources: { total: 6, failed: 0, countries_out: ["KR", "SE"] },
      }),
    );
    const newest = renderWithProviders(<WeeklyListPage />, { route: "/" });
    await screen.findByRole("heading", { level: 2, name: "Quantum link trial in the city" });

    const paragraph = newest.container.querySelector("p.weekly-out") as HTMLElement;
    expect(paragraph).not.toBeNull();
    expect(paragraph).toHaveTextContent(
      "No working source in South Korea or Sweden. Developments from there may be missing.",
    );
    expect(within(paragraph).getByRole("link", { name: "South Korea" })).toHaveAttribute(
      "href",
      "/sources?country=KR",
    );
    newest.unmount();

    mockSignedIn(
      weeklyList({
        sources: { total: 6, failed: 0, countries_out: [] },
      }),
    );
    const empty = renderWithProviders(<WeeklyListPage />, { route: "/" });
    await screen.findByRole("heading", { level: 2, name: "Quantum link trial in the city" });
    expect(empty.container.querySelector("p.weekly-out")).toBeNull();
    empty.unmount();

    mockSignedIn(
      weeklyList({
        week_start: "2026-12-28",
        weeks: ["2027-01-04", "2026-12-28"],
        sources: { total: 6, failed: 0, countries_out: ["KR", "SE"] },
      }),
    );
    const older = renderWithProviders(<WeeklyListPage />, { route: "/" });
    await screen.findByRole("heading", { level: 2, name: "Quantum link trial in the city" });
    expect(older.container.querySelector("p.weekly-out")).toBeNull();
  });
});
