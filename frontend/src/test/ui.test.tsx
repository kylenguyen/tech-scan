import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import { errorText, LoadingState, QueryState, usePageTitle } from "../components/common";
import { Button, buttonClass, Notice, PageHeader } from "../components/ui";

function renderUi(ui: ReactNode) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe("ui components", () => {
  it("Button defaults to an outline button of type button", () => {
    const first = renderUi(<Button>Go</Button>);
    const defaultButton = first.getByRole("button", { name: "Go" });
    expect(defaultButton).toHaveAttribute("type", "button");
    expect(defaultButton).toHaveClass("ts-btn", "ts-btn--outline");
    expect(defaultButton.className).toBe("ts-btn ts-btn--outline");
    first.unmount();

    const second = renderUi(
      <Button variant="primary" type="submit" className="x">
        Go
      </Button>,
    );
    const primaryButton = second.getByRole("button", { name: "Go" });
    expect(primaryButton).toHaveAttribute("type", "submit");
    expect(primaryButton.className).toBe("ts-btn ts-btn--primary x");
  });

  it("buttonClass returns the variant classes", () => {
    expect(buttonClass()).toBe("ts-btn ts-btn--outline");
    expect(buttonClass("ghost")).toBe("ts-btn ts-btn--ghost");
  });

  it("PageHeader renders title, subtitle and actions", () => {
    const full = renderUi(
      <PageHeader title="Library" subtitle="All technologies" actions={<Button>New</Button>} />,
    );
    expect(full.getByRole("heading", { level: 1, name: "Library" })).toBeInTheDocument();
    expect(full.container.querySelector(".ts-page-subtitle")?.textContent).toBe("All technologies");
    const actions = full.container.querySelector(".ts-page-actions");
    expect(actions?.querySelector("button")).not.toBeNull();
    expect(actions?.textContent).toBe("New");
    full.unmount();

    const bare = renderUi(<PageHeader title="Library" />);
    expect(bare.container.querySelector(".ts-page-subtitle")).toBeNull();
    expect(bare.container.querySelector(".ts-page-actions")).toBeNull();
  });

  it("Notice is an alert only for errors", () => {
    const info = renderUi(<Notice>Heads up</Notice>);
    const infoNotice = info.getByText("Heads up");
    expect(infoNotice.className).toBe("ts-notice");
    expect(infoNotice).not.toHaveAttribute("role");
    info.unmount();

    const error = renderUi(<Notice variant="error">Broken</Notice>);
    const errorNotice = error.getByText("Broken");
    expect(errorNotice).toHaveAttribute("role", "alert");
    expect(errorNotice.className).toBe("ts-notice ts-notice--error");
  });

  it("LoadingState shows a skeleton with hidden text", () => {
    const { container, queryByRole } = renderUi(<LoadingState />);
    const loading = container.querySelector(".ts-loading");
    expect(loading).not.toBeNull();
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(loading?.textContent).toContain("Loading");
    expect(container.querySelector("sgds-skeleton")).not.toBeNull();
    expect(queryByRole("status")).toBeNull();
  });

  it("errorText says what happened in plain words", () => {
    expect(errorText(new ApiError(500, "Internal Server Error"))).toBe(
      "Something went wrong in Tech Scan. It was not caused by anything you did.",
    );
    expect(errorText(new ApiError(404, "No list"))).toBe("No list");
    expect(errorText(new TypeError("Failed to fetch"))).toBe(
      "Tech Scan cannot be reached. Check your connection.",
    );
  });

  it("QueryState shows loading, then a way to try again", async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();

    const loading = renderUi(
      <QueryState query={{ error: null, isFetching: true, refetch }} />,
    );
    expect(loading.getByText("Loading…")).toBeInTheDocument();
    loading.unmount();

    const error = new TypeError("Failed to fetch");
    const failed = renderUi(
      <QueryState query={{ error, isFetching: false, refetch }} />,
    );
    expect(
      failed.getByText("Tech Scan cannot be reached. Check your connection."),
    ).toBeInTheDocument();
    await user.click(failed.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalledTimes(1);
    failed.unmount();

    const retrying = renderUi(
      <QueryState query={{ error, isFetching: true, refetch }} />,
    );
    expect(retrying.getByText("Loading…")).toBeInTheDocument();
  });

  it("QueryState offers another page when there is nothing to show", () => {
    const { getByText, getByRole, queryByRole } = renderUi(
      <QueryState
        query={{
          error: new ApiError(404, "x"),
          isFetching: false,
          refetch: vi.fn(),
        }}
        notFound={{ message: "No such week.", to: "/", label: "Open the newest list" }}
      />,
    );
    expect(getByText("No such week.")).toBeInTheDocument();
    expect(getByRole("link", { name: "Open the newest list" })).toHaveAttribute("href", "/");
    expect(queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("usePageTitle names the browser tab", () => {
    function TitleProbe() {
      usePageTitle("Sources");
      return <div />;
    }
    renderUi(<TitleProbe />);
    expect(document.title).toBe("Sources · Tech Scan");
  });
});
