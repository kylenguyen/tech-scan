import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import {
  capitalise,
  LoadingState,
  PILLAR_FULL_NAMES,
  PillarBadge,
  PillarBadges,
  pillarOptionLabel,
  QUOTE_FIELD_NAMES,
  quoteFieldName,
} from "../components/common";
import {
  AnswerBadge,
  Button,
  buttonClass,
  Kbd,
  KpiCard,
  LabelBadge,
  PageHeader,
  RiskBadge,
  ScoreBar,
  ScoreBars,
} from "../components/ui";

function renderUi(ui: ReactNode) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

type BadgeElement = HTMLElement & { variant?: string; outlined?: boolean };

function badgeIn(container: HTMLElement): BadgeElement {
  const badge = container.querySelector("sgds-badge");
  expect(badge).not.toBeNull();
  return badge as BadgeElement;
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

  it("Kbd renders a kbd element", () => {
    const { getByText } = renderUi(<Kbd>Enter</Kbd>);
    const kbd = getByText("Enter");
    expect(kbd.tagName).toBe("KBD");
    expect(kbd).toHaveClass("ts-kbd");
  });

  it("PageHeader renders title, subtitle and actions", () => {
    const full = renderUi(
      <PageHeader title="Library" subtitle="All initiatives" actions={<Button>New</Button>} />,
    );
    expect(full.getByRole("heading", { level: 1, name: "Library" })).toBeInTheDocument();
    expect(full.container.querySelector(".ts-page-subtitle")?.textContent).toBe("All initiatives");
    const actions = full.container.querySelector(".ts-page-actions");
    expect(actions?.querySelector("button")).not.toBeNull();
    expect(actions?.textContent).toBe("New");
    full.unmount();

    const bare = renderUi(<PageHeader title="Library" />);
    expect(bare.container.querySelector(".ts-page-subtitle")).toBeNull();
    expect(bare.container.querySelector(".ts-page-actions")).toBeNull();
  });

  it("KpiCard renders a link, an anchor or a plain card", () => {
    const linked = renderUi(
      <KpiCard title="To review" value="7" meta="2 hours" to="/review" />,
    );
    const link = linked.getByRole("link");
    expect(link).toHaveAttribute("href", "/review");
    expect(link).toHaveClass("ts-card", "ts-kpi", "ts-kpi--link");
    expect(linked.getByText("To review")).toBeInTheDocument();
    expect(linked.getByText("7")).toBeInTheDocument();
    expect(linked.getByText("2 hours")).toBeInTheDocument();
    linked.unmount();

    const anchored = renderUi(<KpiCard title="Updates" value="3" to="#updates" />);
    const anchor = anchored.container.querySelector("a");
    expect(anchor).not.toBeNull();
    expect(anchor).toHaveAttribute("href", "#updates");
    anchored.unmount();

    const plain = renderUi(<KpiCard title="Shortlisted" value="4" />);
    expect(plain.container.querySelector("a")).toBeNull();
    expect(plain.getByText("Shortlisted")).toBeInTheDocument();
    expect(plain.getByText("4")).toBeInTheDocument();
  });

  it("LabelBadge shows suggested labels outlined", () => {
    const normal = renderUi(<LabelBadge code="shortlist" name="Shortlist" />);
    const badge = badgeIn(normal.container);
    expect(badge.textContent).toBe("Shortlist");
    expect(badge.variant).toBe("success");
    expect(badge.outlined).toBe(false);
    normal.unmount();

    const suggested = renderUi(<LabelBadge code="file" name="Shortlist" suggested />);
    const suggestedBadge = badgeIn(suggested.container);
    expect(suggestedBadge.textContent).toBe("Suggested: Shortlist");
    expect(suggestedBadge.variant).toBe("info");
    expect(suggestedBadge.outlined).toBe(true);
    suggested.unmount();

    const unknown = renderUi(<LabelBadge code="something" name="Something" />);
    expect(badgeIn(unknown.container).variant).toBe("neutral");
  });

  it("RiskBadge colours by level", () => {
    const cases: [string, string, string][] = [
      ["low", "success", "Risk: Low"],
      ["medium", "warning", "Risk: Medium"],
      ["high", "danger", "Risk: High"],
      ["other", "neutral", "Risk: Other"],
    ];
    for (const [level, variant, text] of cases) {
      const view = renderUi(<RiskBadge level={level} />);
      const badge = badgeIn(view.container);
      expect(badge.variant).toBe(variant);
      expect(badge.textContent).toBe(text);
      view.unmount();
    }
  });

  it("AnswerBadge maps answers", () => {
    const cases: ["yes" | "partly" | "no" | "unknown", string, string][] = [
      ["yes", "success", "Yes"],
      ["partly", "warning", "Partly"],
      ["no", "danger", "No"],
      ["unknown", "neutral", "Unknown"],
    ];
    for (const [answer, variant, text] of cases) {
      const view = renderUi(<AnswerBadge answer={answer} />);
      const badge = badgeIn(view.container);
      expect(badge.variant).toBe(variant);
      expect(badge.textContent).toBe(text);
      view.unmount();
    }
  });

  it("ScoreBar sizes the fill and formats the value", () => {
    const four = renderUi(<ScoreBar label="Relevance" value={4} />);
    const fillFour = four.container.querySelector(".ts-score-fill") as HTMLElement;
    expect(fillFour.style.width).toBe("80%");
    expect(four.container.querySelector(".ts-score-value")?.textContent).toBe("4");
    expect(four.container.querySelector(".ts-score-reason")).toBeNull();
    four.unmount();

    const half = renderUi(<ScoreBar label="Relevance" value={2.5} />);
    const fillHalf = half.container.querySelector(".ts-score-fill") as HTMLElement;
    expect(fillHalf.style.width).toBe("50%");
    expect(half.container.querySelector(".ts-score-value")?.textContent).toBe("2.5");
    half.unmount();

    const empty = renderUi(<ScoreBar label="Relevance" value={null} />);
    const fillEmpty = empty.container.querySelector(".ts-score-fill") as HTMLElement;
    expect(fillEmpty.style.width).toBe("0%");
    expect(empty.container.querySelector(".ts-score-value")?.textContent).toBe("—");
    empty.unmount();

    const reasoned = renderUi(
      <ScoreBar label="Relevance" value={3} reason="Directly serves families" />,
    );
    expect(reasoned.container.querySelector(".ts-score-reason")?.textContent).toBe(
      "Directly serves families",
    );
  });

  it("ScoreBars shows priority and five bars in order", () => {
    const view = renderUi(
      <ScoreBars
        scores={{ relevance: 5, novelty: 4, evidence: 3, maturity: 3, transferability: 4 }}
        priority={4.25}
      />,
    );
    expect(view.container.querySelector(".ts-scores-priority")?.textContent).toBe(
      "Priority 4.3",
    );
    const labels = Array.from(view.container.querySelectorAll(".ts-score-label")).map(
      (label) => label.textContent,
    );
    expect(labels).toEqual([
      "Relevance",
      "Novelty",
      "Evidence",
      "Maturity",
      "Transferability",
    ]);
    view.unmount();

    const noPriority = renderUi(<ScoreBars scores={{}} priority={null} />);
    expect(noPriority.container.querySelector(".ts-scores-priority")?.textContent).toContain("—");
  });

  it("PillarBadge keeps its text and adds the full name as a tooltip", () => {
    const view = renderUi(<PillarBadge code="B" />);
    const badge = badgeIn(view.container);
    expect(badge.textContent).toBe("B · Professionals");
    expect(badge.getAttribute("title")).toBe("Pillar B: Social service professionals");
    expect(badge.className).toBe("ts-pillar-badge");
    view.unmount();

    const group = renderUi(<PillarBadges codes={["A", "C"]} />);
    const wrapper = group.container.querySelectorAll(".ts-badges");
    expect(wrapper).toHaveLength(1);
    expect(wrapper[0].querySelectorAll("sgds-badge")).toHaveLength(2);
  });

  it("helpers format pillar options, quote fields and capitals", () => {
    expect(PILLAR_FULL_NAMES).toEqual({
      A: "Families and society",
      B: "Social service professionals",
      C: "Ecosystem",
    });
    expect(QUOTE_FIELD_NAMES.outcomes_claimed).toBe("Outcomes claimed");
    expect(pillarOptionLabel("A", "Families and society")).toBe("A · Families and society");
    expect(quoteFieldName("outcomes_claimed")).toBe("Outcomes claimed");
    expect(quoteFieldName("zzz")).toBe("zzz");
    expect(capitalise("medium")).toBe("Medium");
    expect(capitalise("")).toBe("");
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
