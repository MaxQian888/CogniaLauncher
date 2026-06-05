import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LogLevelToggleBar } from "./log-level-toggle-bar";
import type { LogLevel } from "@/types/log";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

const baseCounts: Record<LogLevel, number> = {
  trace: 3,
  debug: 12,
  info: 230,
  warn: 5,
  error: 1,
};

describe("LogLevelToggleBar", () => {
  it("renders all 5 level chips with counts", () => {
    render(
      <LogLevelToggleBar
        value={["info", "warn", "error"]}
        counts={baseCounts}
        onToggle={() => {}}
      />,
    );

    expect(screen.getByTestId("log-level-chip-trace")).toBeInTheDocument();
    expect(screen.getByTestId("log-level-chip-debug")).toBeInTheDocument();
    expect(screen.getByTestId("log-level-chip-info")).toBeInTheDocument();
    expect(screen.getByTestId("log-level-chip-warn")).toBeInTheDocument();
    expect(screen.getByTestId("log-level-chip-error")).toBeInTheDocument();
    // Each chip count rendered
    expect(screen.getByText("230")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
  });

  it("marks active levels via data-active attribute", () => {
    render(
      <LogLevelToggleBar
        value={["info", "error"]}
        counts={baseCounts}
        onToggle={() => {}}
      />,
    );
    expect(screen.getByTestId("log-level-chip-info")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getByTestId("log-level-chip-trace")).toHaveAttribute(
      "data-active",
      "false",
    );
  });

  it("calls onToggle when a chip is clicked", async () => {
    const user = userEvent.setup();
    const onToggle = jest.fn();
    render(
      <LogLevelToggleBar
        value={["info"]}
        counts={baseCounts}
        onToggle={onToggle}
      />,
    );

    await user.click(screen.getByTestId("log-level-chip-warn"));
    expect(onToggle).toHaveBeenCalledWith("warn");
  });

  it("hides per-chip counts when compact=true", () => {
    render(
      <LogLevelToggleBar
        value={["info"]}
        counts={baseCounts}
        onToggle={() => {}}
        compact
      />,
    );
    expect(screen.queryByText("230")).not.toBeInTheDocument();
    // labels still visible
    expect(screen.getByText("INF")).toBeInTheDocument();
  });
});
