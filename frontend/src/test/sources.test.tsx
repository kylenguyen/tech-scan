import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import SourcesPage from "../pages/SourcesPage";
import { explainError } from "../source-errors";
import { source } from "./scan-fixtures";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

function mockSources(sources: ReturnType<typeof source>[]): void {
  mockApi({
    "GET /api/auth/me": json(fixtures.me),
    "GET /api/sources": json({ sources }),
  });
}

describe("Sources page", () => {
  it("explains each kind of failure", () => {
    const cases = [
      {
        error: "robots.txt forbids https://a.example",
        what: "The site forbids automated reading.",
        wait: "Waiting will not help.",
      },
      {
        error: "HTTP 401 for https://a.example",
        what: "The site refused to let the scan in.",
        wait: "Waiting is unlikely to help.",
      },
      {
        error: "HTTP 403 for https://a.example",
        what: "The site refused to let the scan in.",
        wait: "Waiting is unlikely to help.",
      },
      {
        error: "HTTP 451 for https://a.example",
        what: "The site refused to let the scan in.",
        wait: "Waiting is unlikely to help.",
      },
      {
        error: "HTTP 404 for https://a.example",
        what: "The address no longer exists on the site.",
        wait: "Waiting will not help: the address needs changing.",
      },
      {
        error: "HTTP 410 for https://a.example",
        what: "The address no longer exists on the site.",
        wait: "Waiting will not help: the address needs changing.",
      },
      {
        error: "HTTP 429 for https://a.example",
        what: "The site was too busy or had a fault of its own.",
        wait: "It may work again at the next scan.",
      },
      {
        error: "HTTP 503 for https://a.example",
        what: "The site was too busy or had a fault of its own.",
        wait: "It may work again at the next scan.",
      },
      {
        error: "Timeout after 30 s for https://a.example",
        what: "The site did not answer in time.",
        wait: "It may work again at the next scan.",
      },
      {
        error: "TimeoutError: https://a.example",
        what: "The site did not answer in time.",
        wait: "It may work again at the next scan.",
      },
      {
        error: "TypeError: https://a.example",
        what: "The site could not be reached.",
        wait: "It may work again at the next scan.",
      },
      {
        error: "fetch failed",
        what: "The site could not be reached.",
        wait: "It may work again at the next scan.",
      },
      {
        error: "No article links found",
        what: "The site answered, but the scan could not read what it sent.",
        wait: "Waiting is unlikely to help.",
      },
    ];
    for (const item of cases) {
      expect(explainError(item.error)).toEqual({ what: item.what, wait: item.wait });
    }
  });

  it("gives each reason once, with the technical detail", async () => {
    mockSources([
      source({
        id: 1,
        name: "Broken Feed",
        status: "failed",
        errors: [
          "TimeoutError: https://a.example/one",
          "TimeoutError: https://a.example/two",
          "TimeoutError: https://a.example/three",
        ],
      }),
    ]);
    renderWithProviders(<SourcesPage />, { route: "/sources" });

    await screen.findByText("Broken Feed");
    expect(
      screen.getAllByText(
        "The site did not answer in time. It may work again at the next scan.",
      ),
    ).toHaveLength(1);
    expect(screen.getByText("Technical detail")).toBeInTheDocument();
    expect(screen.getByText("TimeoutError: https://a.example/one")).toBeInTheDocument();
    expect(screen.getByText("TimeoutError: https://a.example/two")).toBeInTheDocument();
    expect(screen.getByText("TimeoutError: https://a.example/three")).toBeInTheDocument();
  });

  it("shows the sources of one country", async () => {
    const user = userEvent.setup();
    mockSources([
      source({
        id: 1,
        name: "Seoul Failed",
        country: "KR",
        status: "failed",
        errors: ["HTTP 403 for https://a.example"],
      }),
      source({ id: 2, name: "Seoul Working", country: "KR", status: "working" }),
      source({ id: 3, name: "London Source", country: "GB", status: "working" }),
    ]);
    renderWithProviders(<SourcesPage />, { route: "/sources" });

    await screen.findByRole("table");
    const select = screen.getByLabelText("Country");
    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["All", "South Korea", "United Kingdom"]);
    await user.selectOptions(select, "KR");

    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(screen.getByText("2 of 3 sources · 1 failed · 1 working")).toBeInTheDocument();
    expect(within(table).getByText("Seoul Failed")).toBeInTheDocument();
    expect(within(table).getByText("Seoul Working")).toBeInTheDocument();
    expect(within(table).queryByText("London Source")).not.toBeInTheDocument();
  });

  it("opens with the status in the address", async () => {
    mockSources([
      source({
        id: 1,
        name: "Broken Feed",
        status: "failed",
        errors: ["HTTP 404 for https://a.example"],
      }),
      source({ id: 2, name: "Working Feed", status: "working" }),
    ]);
    renderWithProviders(<SourcesPage />, { route: "/sources?status=failed" });

    await screen.findByRole("table");
    expect(screen.getByLabelText("Status")).toHaveValue("failed");
    const table = screen.getByRole("table");
    expect(within(table).getByText("Broken Feed")).toBeInTheDocument();
    expect(within(table).queryByText("Working Feed")).not.toBeInTheDocument();
    expect(within(table).getAllByRole("row")).toHaveLength(2);
  });

  it("finds a source by name", async () => {
    const user = userEvent.setup();
    mockSources([
      source({ id: 1, name: "Harbour Labs" }),
      source({ id: 2, name: "Example University" }),
    ]);
    renderWithProviders(<SourcesPage />, { route: "/sources" });

    await screen.findByRole("table");
    const input = screen.getByLabelText("Find a source");
    await user.type(input, "harb");
    const table = screen.getByRole("table");
    expect(within(table).getByText("Harbour Labs")).toBeInTheDocument();
    expect(within(table).queryByText("Example University")).not.toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "zzz");
    expect(screen.getByText("No source matches.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("says what each status means before the first row", async () => {
    mockSources([source({ id: 1, name: "Example University" })]);
    renderWithProviders(<SourcesPage />, { route: "/sources" });

    await screen.findByRole("table");
    expect(screen.getByText("could not be read in the last scan")).toBeInTheDocument();
    const meaning = screen.getByText("nothing new for 60 days");
    expect(screen.getByText("waiting for its first scan")).toBeInTheDocument();
    expect(screen.getByText("read without a problem")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(
      meaning.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows a source that the status hides", async () => {
    const user = userEvent.setup();
    mockSources([
      source({ id: 1, name: "Harbour Labs", status: "working" }),
      source({
        id: 2,
        name: "Broken Feed",
        status: "failed",
        errors: ["HTTP 403 for https://a.example"],
      }),
    ]);
    renderWithProviders(<SourcesPage />, { route: "/sources?status=failed&q=harbour" });

    expect(
      await screen.findByText(
        "No source matches “harbour” with these choices. 1 source matches with another status.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show it" }));

    const table = screen.getByRole("table");
    expect(within(table).getByText("Harbour Labs")).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toHaveValue("");
    const search = screen.getByLabelText("Find a source");
    expect(search).toHaveValue("harbour");
    expect(search).toHaveFocus();
  });

  it("names every choice that hides a source", async () => {
    mockSources([
      source({ id: 1, name: "Harbour Labs", country: "GB", status: "working" }),
      source({ id: 2, name: "Harbour Works", country: "GB", status: "working" }),
    ]);
    renderWithProviders(<SourcesPage />, {
      route: "/sources?status=failed&country=JP&q=harbour",
    });

    expect(
      await screen.findByText(
        "No source matches “harbour” with these choices. 2 sources match with another status or country.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show all 2" })).toBeInTheDocument();
  });

  it("clears every choice at once", async () => {
    const user = userEvent.setup();
    mockSources([
      source({ id: 1, name: "Harbour Labs", country: "GB", status: "working" }),
      source({ id: 2, name: "Broken Feed", country: "US", status: "failed" }),
    ]);
    renderWithProviders(<SourcesPage />, {
      route: "/sources?status=failed&country=GB&q=harbour",
    });

    const clearAll = await screen.findByRole("button", { name: "Clear all" });
    await user.click(clearAll);

    const table = screen.getByRole("table");
    expect(within(table).getByText("Harbour Labs")).toBeInTheDocument();
    expect(within(table).getByText("Broken Feed")).toBeInTheDocument();
    const search = screen.getByLabelText("Find a source");
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(screen.getByLabelText("Status")).toHaveValue("");
    expect(screen.getByLabelText("Country")).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Clear all" })).not.toBeInTheDocument();
  });

  it("counts the working sources in each country", async () => {
    mockSources([
      source({ id: 1, name: "Seoul Working", country: "KR", status: "working" }),
      source({ id: 2, name: "Seoul Quiet", country: "KR", status: "quiet" }),
      source({ id: 3, name: "London One", country: "GB", status: "working" }),
      source({ id: 4, name: "London Two", country: "GB", status: "working" }),
      source({ id: 5, name: "Stockholm Quiet", country: "SE", status: "not_read" }),
      source({ id: 6, name: "Paris Working", country: "FR", status: "working" }),
    ]);
    renderWithProviders(<SourcesPage />, { route: "/sources" });

    const heading = await screen.findByRole("heading", {
      level: 2,
      name: "Working sources in each country",
    });
    const section = heading.closest("section") as HTMLElement;
    expect(
      within(section)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual([
      "Sweden 0 of 1",
      "South Korea 1 of 2",
      "France 1 of 1",
      "United Kingdom 2 of 2",
    ]);
    expect(within(section).getByText("0 of 1")).toHaveClass("scan-share", "scan-share--none");
    expect(within(section).getByText("1 of 2")).toHaveClass("scan-share");
    expect(within(section).getByText("1 of 2")).not.toHaveClass("scan-share--none");
  });

  it("opens a country whatever was chosen before", async () => {
    const user = userEvent.setup();
    mockSources([
      source({
        id: 1,
        name: "Seoul Failed",
        country: "KR",
        status: "failed",
        errors: ["HTTP 403 for https://a.example"],
      }),
      source({ id: 2, name: "Seoul Working", country: "KR", status: "working" }),
    ]);
    renderWithProviders(<SourcesPage />, { route: "/sources?status=failed&q=zzz" });

    const link = await screen.findByRole("link", { name: "South Korea 1 of 2" });
    await user.click(link);

    const table = await screen.findByRole("table");
    expect(within(table).getByText("Seoul Failed")).toBeInTheDocument();
    expect(within(table).getByText("Seoul Working")).toBeInTheDocument();
    expect(screen.getByLabelText("Find a source")).toHaveValue("");
    expect(screen.getByLabelText("Status")).toHaveValue("");
    expect(screen.getByLabelText("Country")).toHaveValue("KR");
    expect(screen.getByRole("link", { name: "South Korea 1 of 2" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("says when there are no sources yet", async () => {
    mockSources([]);
    renderWithProviders(<SourcesPage />, { route: "/sources" });

    expect(await screen.findByText("There are no sources yet.")).toBeInTheDocument();
    expect(screen.queryByText("No source matches.")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Find a source")).not.toBeInTheDocument();
  });
});
