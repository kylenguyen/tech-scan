import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import SourcesPage from "../pages/SourcesPage";
import TechnologiesPage from "../pages/TechnologiesPage";
import TechnologyPage from "../pages/TechnologyPage";
import { source, technologyDetail, technologyRow } from "./scan-fixtures";
import { fixtures, json, mockApi, renderWithProviders } from "./utils";

function mock(routes: Parameters<typeof mockApi>[0]): void {
  mockApi({ "GET /api/auth/me": json(fixtures.me), ...routes });
}

describe("Scan pages", () => {
  it("lists technologies with the latest first", async () => {
    mock({
      "GET /api/technologies": json({
        technologies: [
          technologyRow({ id: 1, name: "Older", latest_at: "2027-01-01T00:00:00Z" }),
          technologyRow({ id: 2, name: "Zeta", latest_at: null, msf_link: null }),
          technologyRow({ id: 3, name: "Alpha", latest_at: null }),
          technologyRow({
            id: 4,
            name: "Newest",
            latest_at: "2027-01-05T09:00:00Z",
            is_new: true,
          }),
        ],
      }),
    });

    renderWithProviders(<TechnologiesPage />, { route: "/technologies" });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Technologies" }),
    ).toBeInTheDocument();
    const table = await screen.findByRole("table");
    expect(screen.getByText("4 followed")).toBeInTheDocument();

    const rows = within(table).getAllByRole("row");
    expect(within(rows[0]).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Technology",
      "Field",
      "Stage",
      "Link to MSF",
      "Publications",
      "Latest",
    ]);
    expect(rows.slice(1).map((row) => within(row).getByRole("link").textContent)).toEqual([
      "Newest",
      "Older",
      "Alpha",
      "Zeta",
    ]);

    const newest = within(rows[1]);
    expect(newest.getByRole("link", { name: "Newest" })).toHaveAttribute(
      "href",
      "/technologies/4",
    );
    expect(newest.getByText("New")).toHaveClass("ts-chip");
    expect(newest.getByText("5 Jan 2027")).toBeInTheDocument();

    const zeta = within(rows[4]);
    expect(zeta.getByText("Not labelled yet")).toBeInTheDocument();
    expect(zeta.getByText("—")).toBeInTheDocument();
  });

  it("filters technologies by field", async () => {
    const user = userEvent.setup();
    mock({
      "GET /api/technologies": json({
        technologies: [
          technologyRow({
            id: 1,
            name: "Quantum networking",
            field: "Quantum",
            latest_at: "2027-01-03T09:00:00Z",
          }),
          technologyRow({
            id: 2,
            name: "Mesh radio",
            field: "Networks",
            latest_at: "2027-01-02T09:00:00Z",
          }),
          technologyRow({
            id: 3,
            name: "Quantum sensors",
            field: "Quantum",
            latest_at: "2027-01-01T09:00:00Z",
          }),
        ],
      }),
    });

    renderWithProviders(<TechnologiesPage />, { route: "/technologies?field=Quantum" });

    const table = await screen.findByRole("table");
    const select = screen.getByLabelText("Field");
    expect(select).toHaveValue("Quantum");
    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["All fields", "Networks", "Quantum"]);
    expect(within(table).queryByText("Mesh radio")).not.toBeInTheDocument();
    expect(within(table).getByText("Quantum networking")).toBeInTheDocument();
    expect(within(table).getByText("Quantum sensors")).toBeInTheDocument();

    await user.selectOptions(select, "");
    expect(within(table).getByText("Mesh radio")).toBeInTheDocument();
    expect(within(table).getAllByRole("row")).toHaveLength(4);

    await user.selectOptions(select, "Networks");
    expect(within(table).queryByText("Quantum networking")).not.toBeInTheDocument();
    expect(within(table).getByText("Mesh radio")).toBeInTheDocument();
  });

  it("shows a technology with its publications", async () => {
    const item = technologyDetail().items[0];
    mock({
      "GET /api/technologies/3": json(
        technologyDetail({
          name: "Quantum networking",
          description: "Secure links between quantum computers.",
          field: "Quantum",
          stage: "Prototype",
          msf_link: "Possible",
          publications: 3,
          items: [
            {
              ...item,
              title_english: "Quantum link trial in the city",
              listed_week: "2027-01-04",
            },
          ],
        }),
      ),
    });

    renderWithProviders(<TechnologyPage />, {
      route: "/technologies/3",
      path: "/technologies/:id",
    });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Quantum networking" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All technologies" })).toHaveAttribute(
      "href",
      "/technologies",
    );
    expect(screen.getByText("Secure links between quantum computers.")).toBeInTheDocument();
    expect(
      screen.getByText("Field: Quantum · Stage: Prototype · Link to MSF: Possible"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Publications (3)" }),
    ).toBeInTheDocument();

    const titleLink = screen.getByRole("link", { name: "Quantum link trial in the city" });
    expect(titleLink).toHaveAttribute("href", "https://example.org/quantum-link");
    expect(titleLink).toHaveAttribute("target", "_blank");
    expect(titleLink).toHaveAttribute("rel", "noreferrer");
    expect(
      screen.getByText("In English: Quantum link trial in the city"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Example Journal · United Kingdom · 3 Jan 2027"),
    ).toBeInTheDocument();
    expect(screen.getByText("A trial of a short quantum link.")).toBeInTheDocument();
    expect(screen.getByText("Score 72 of 100")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "On the list of 4 Jan 2027" })).toHaveAttribute(
      "href",
      "/?week=2027-01-04",
    );
    expect(screen.getByText("Showing the latest 100.")).toBeInTheDocument();
  });

  it("says which publications were not checked", async () => {
    const base = technologyDetail().items[0];
    mock({
      "GET /api/technologies/3": json(
        technologyDetail({
          description: null,
          msf_link: null,
          publications: 3,
          items: [
            {
              ...base,
              id: 1,
              title: "Not checked story",
              title_english: null,
              country: null,
              published_at: null,
              checked: false,
              listed_week: null,
            },
            {
              ...base,
              id: 2,
              title: "Checked but not listed",
              checked: true,
              listed_week: null,
            },
            { ...base, id: 3, title: "Listed story", checked: true, listed_week: "2027-01-04" },
          ],
        }),
      ),
    });

    renderWithProviders(<TechnologyPage />, {
      route: "/technologies/3",
      path: "/technologies/:id",
    });

    const notChecked = (
      await screen.findByRole("link", { name: "Not checked story" })
    ).closest("article") as HTMLElement;
    expect(within(notChecked).getByText("Not checked against its page")).toBeInTheDocument();
    expect(within(notChecked).getByText("Example Journal")).toBeInTheDocument();
    expect(within(notChecked).queryByText(/^In English:/)).not.toBeInTheDocument();
    expect(within(notChecked).queryByText(/United Kingdom/)).not.toBeInTheDocument();
    expect(within(notChecked).queryByText(/3 Jan 2027/)).not.toBeInTheDocument();

    const checkedNotListed = screen
      .getByRole("link", { name: "Checked but not listed" })
      .closest("article") as HTMLElement;
    expect(
      within(checkedNotListed).queryByText("Not checked against its page"),
    ).not.toBeInTheDocument();
    expect(within(checkedNotListed).queryByText(/^On the list of/)).not.toBeInTheDocument();

    const listed = screen
      .getByRole("link", { name: "Listed story" })
      .closest("article") as HTMLElement;
    expect(
      within(listed).getByRole("link", { name: "On the list of 4 Jan 2027" }),
    ).toHaveAttribute("href", "/?week=2027-01-04");
    expect(screen.getByText("Not described yet")).toBeInTheDocument();
    expect(
      screen.getByText("Field: Networks · Stage: Prototype · Link to MSF: Not labelled yet"),
    ).toBeInTheDocument();
  });

  it("shows the server's message for an unknown technology", async () => {
    mock({
      "GET /api/technologies/999": json({ detail: "Technology not found" }, 404),
    });

    renderWithProviders(<TechnologyPage />, {
      route: "/technologies/999",
      path: "/technologies/:id",
    });

    expect(await screen.findByText("Technology not found")).toBeInTheDocument();
  });

  it("lists sources and why one failed", async () => {
    mock({
      "GET /api/sources": json({
        sources: [
          source({ id: 1, name: "Example University", status: "working" }),
          source({
            id: 2,
            name: "Broken Feed",
            homepage: "https://broken.example",
            type: "News",
            country: "US",
            status: "failed",
            errors: ["Feed timed out", "HTTP 500"],
            last_new_at: null,
            note: null,
          }),
          source({ id: 3, name: "Quiet Journal", status: "quiet", note: "Monthly" }),
          source({
            id: 4,
            name: "Fresh Source",
            status: "not_read",
            last_new_at: null,
            note: "New feed",
          }),
        ],
      }),
    });

    renderWithProviders(<SourcesPage />, { route: "/sources" });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Sources" }),
    ).toBeInTheDocument();
    const table = await screen.findByRole("table");
    expect(screen.getByText("4 sources · 1 failed · 1 quiet")).toBeInTheDocument();

    const rows = within(table).getAllByRole("row");
    expect(within(rows[0]).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Source",
      "Type",
      "Country",
      "Status",
      "Last new item",
      "Note",
    ]);
    expect(rows.slice(1).map((row) => within(row).getByRole("link").textContent)).toEqual([
      "Example University",
      "Broken Feed",
      "Quiet Journal",
      "Fresh Source",
    ]);

    const working = within(rows[1]);
    const homeLink = working.getByRole("link", { name: "Example University" });
    expect(homeLink).toHaveAttribute("href", "https://example.edu");
    expect(homeLink).toHaveAttribute("target", "_blank");
    expect(homeLink).toHaveAttribute("rel", "noreferrer");
    expect(working.getByText("University")).toBeInTheDocument();
    expect(working.getByText("United Kingdom")).toBeInTheDocument();
    expect(working.getByText("Working")).toBeInTheDocument();
    expect(working.getByText("3 Jan 2027")).toBeInTheDocument();
    expect(working.getByText("—")).toBeInTheDocument();

    const failed = within(rows[2]);
    expect(failed.getByText("Failed")).toBeInTheDocument();
    expect(failed.getByText("Feed timed out")).toBeInTheDocument();
    expect(failed.getByText("HTTP 500")).toBeInTheDocument();
    expect(failed.getAllByText("—")).toHaveLength(2);
    expect(within(rows[3]).getByText("Quiet")).toBeInTheDocument();
    expect(within(rows[3]).getByText("Monthly")).toBeInTheDocument();
    expect(within(rows[4]).getByText("Not read yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Failed: could not be read in the last scan. Quiet: nothing new for 60 days.",
      ),
    ).toBeInTheDocument();
  });

  it("counts only what there is to count", async () => {
    mock({
      "GET /api/sources": json({
        sources: [
          source({ id: 1, name: "One", status: "working" }),
          source({ id: 2, name: "Two", status: "not_read" }),
        ],
      }),
    });

    renderWithProviders(<SourcesPage />, { route: "/sources" });

    const table = await screen.findByRole("table");
    expect(within(table).getByText("One")).toBeInTheDocument();
    expect(screen.getByText("2 sources")).toBeInTheDocument();
    expect(screen.queryByText(/0 failed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/0 quiet/)).not.toBeInTheDocument();
  });
});
