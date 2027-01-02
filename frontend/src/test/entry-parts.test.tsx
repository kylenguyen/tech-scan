import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CopyButton } from "../components/CopyButton";
import { ScoreHelp } from "../components/ScoreHelp";
import { dateText, entryText } from "../entry-text";
import { listEntry } from "./scan-fixtures";
import { renderWithProviders } from "./utils";

describe("entry parts", () => {
  it("copies every part of an entry", () => {
    const entry = listEntry({ title_english: "English title", notes: ["Company announcement"] });
    expect(entryText(entry)).toBe(
      "Quantum link trial in the city\n" +
        "In English: English title\n" +
        "Example Journal, 3 Jan 2027\n" +
        "https://example.org/quantum-link\n" +
        "What is new: It links two quantum computers across the city.\n" +
        "Main limit: Needs a direct line of sight.\n" +
        "Note: Company announcement",
    );
  });

  it("says what an entry lacks", () => {
    const entry = listEntry({ published_at: null, main_limit: null });
    const lines = entryText(entry).split("\n");
    expect(lines).toContain("Example Journal, no date found");
    expect(lines).toContain("Main limit: none found on its page");
    expect(lines.some((line) => line.startsWith("In English:"))).toBe(false);
    expect(lines.some((line) => line.startsWith("Note:"))).toBe(false);

    const found = listEntry({ date_kind: "found" });
    expect(dateText(found)).toBe("found 3 Jan 2027");
  });

  it("copies and says so", async () => {
    const user = userEvent.setup();
    const text = "Quantum link trial in the city";
    const first = renderWithProviders(<CopyButton text={text} label="Copy entry" />);
    const button = first.getByRole("button", { name: "Copy entry" });
    expect(button).toHaveTextContent("Copy for email");
    await user.click(button);
    expect(await navigator.clipboard.readText()).toBe(text);
    expect(first.getByRole("status")).toHaveTextContent("Copied");
    first.unmount();

    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    const second = renderWithProviders(<CopyButton text={text} label="Copy entry" />);
    await user.click(second.getByRole("button", { name: "Copy entry" }));
    expect(second.getByRole("status")).toHaveTextContent(
      "Could not copy. Select the text instead.",
    );
    second.unmount();
  });

  it("explains the score and the stages", () => {
    const { getByText } = renderWithProviders(<ScoreHelp />);
    expect(getByText("What the score and stages mean")).toBeInTheDocument();
    expect(getByText("Movement, up to 30 points")).toBeInTheDocument();
    expect(getByText("Stages, from earliest to latest")).toBeInTheDocument();
  });
});
