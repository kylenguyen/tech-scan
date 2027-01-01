import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { LoadingState } from "../components/common";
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
});
