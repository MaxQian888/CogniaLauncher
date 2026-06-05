import { act, render, screen } from "@testing-library/react";
import { LogActivityIndicator } from "./log-activity-indicator";
import { useLogStore } from "@/lib/stores/log";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

describe("LogActivityIndicator", () => {
  beforeEach(() => {
    // Reset store state between tests
    useLogStore.setState({
      logs: [],
      paused: false,
      _logCounts: { trace: 0, debug: 0, info: 0, warn: 0, error: 0 },
    });
  });

  it("renders with idle state when no logs", () => {
    render(<LogActivityIndicator />);
    const node = screen.getByTestId("log-activity-indicator");
    expect(node).toHaveAttribute("data-status", "idle");
    expect(node).toHaveTextContent("logs.activityIdle");
  });

  it("flips to paused state when store is paused", () => {
    useLogStore.setState({ paused: true });
    render(<LogActivityIndicator />);
    const node = screen.getByTestId("log-activity-indicator");
    expect(node).toHaveAttribute("data-status", "paused");
    expect(node).toHaveTextContent("logs.activityPaused");
  });

  it("flips to receiving state when new logs arrive", () => {
    jest.useFakeTimers();
    try {
      render(<LogActivityIndicator />);
      act(() => {
        useLogStore.getState().addLog({
          timestamp: Date.now(),
          level: "info",
          message: "first",
          target: "test",
        });
      });
      // give the effect a tick to register timestamp
      act(() => {
        jest.advanceTimersByTime(600);
      });
      expect(screen.getByTestId("log-activity-indicator")).toHaveAttribute(
        "data-status",
        "receiving",
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it("supports hiding the text label", () => {
    render(<LogActivityIndicator showLabel={false} />);
    const node = screen.getByTestId("log-activity-indicator");
    expect(node).not.toHaveTextContent("logs.activityIdle");
  });
});
