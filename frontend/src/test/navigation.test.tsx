import type { JSX } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { matchesWords, useFilters } from "../filters";
import { useScrollToHash, useScrollToTop } from "../scroll";

function HookPage() {
  useScrollToTop();
  useScrollToHash(true);
  const navigate = useNavigate();
  return (
    <div>
      <Link to="/b">Go to B</Link>
      <Link to="/a#target">Go to target</Link>
      <button type="button" onClick={() => void navigate(-1)}>Back</button>
      <div id="at-target" tabIndex={-1}>Target</div>
    </div>
  );
}

function FilterPage() {
  useScrollToTop();
  const filters = useFilters();
  const location = useLocation();
  return (
    <div>
      <input
        aria-label="Query"
        value={filters.get("q")}
        onChange={(event) => filters.set("q", event.target.value)}
      />
      <button type="button" onClick={() => filters.set("page", "2")}>Set page</button>
      <span data-testid="search">{location.search}</span>
    </div>
  );
}

function renderAt(route: string, element: JSX.Element) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path="*" element={element} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("navigation", () => {
  it("matches the start of every word", () => {
    expect(matchesWords("post-quantum encryption", "Post-quantum cryptography Encryption built on maths")).toBe(true);
    expect(matchesWords("crypto", "Post-quantum cryptography")).toBe(true);
    expect(matchesWords("", "x")).toBe(true);
    expect(matchesWords("ai", "Trains")).toBe(false);
    expect(matchesWords("quantum robots", "Quantum computing")).toBe(false);
  });

  it("opens a page at its top, but not on the first page or Back", async () => {
    const user = userEvent.setup();
    renderAt("/a", <HookPage />);

    expect(window.scrollTo).not.toHaveBeenCalled();

    await user.click(screen.getByRole("link", { name: "Go to B" }));
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
  });

  it("opens a page at the element its address names", async () => {
    const user = userEvent.setup();
    const first = renderAt("/b", <HookPage />);

    await user.click(screen.getByRole("link", { name: "Go to target" }));
    const target = document.getElementById("at-target");
    expect(target).toHaveFocus();
    expect(target?.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.getElementById("target")).toBeNull();
    expect(window.scrollTo).not.toHaveBeenCalled();
    first.unmount();
    vi.mocked(Element.prototype.scrollIntoView).mockClear();

    renderAt("/a#target", <HookPage />);
    const initialTarget = document.getElementById("at-target");
    expect(initialTarget).toHaveFocus();
    expect(initialTarget?.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("does not move the page while a filter changes", async () => {
    const user = userEvent.setup();
    renderAt("/a", <FilterPage />);

    const input = screen.getByLabelText("Query");
    await user.type(input, "ab");
    expect(input).toHaveValue("ab");
    expect(screen.getByTestId("search")).toHaveTextContent("?q=ab");

    await user.click(screen.getByRole("button", { name: "Set page" }));
    expect(screen.getByTestId("search")).toHaveTextContent("?q=ab&page=2");

    await user.clear(input);
    expect(input).toHaveValue("");
    expect(screen.getByTestId("search")).toHaveTextContent("?page=2");
    expect(screen.getByTestId("search").textContent).not.toContain("q=");
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
