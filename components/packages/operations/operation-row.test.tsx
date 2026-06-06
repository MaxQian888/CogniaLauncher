import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OperationRow } from "./operation-row";
import type { Operation } from "@/types/operations";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

function op(overrides: Partial<Operation> = {}): Operation {
  return {
    id: "op-1",
    kind: "install",
    provider: "npm",
    package: "typescript",
    version: "5.4.5",
    global: true,
    force: false,
    install_options: {},
    status: "in_queue",
    error: null,
    resolved_version: null,
    attempts: [],
    created_at: "2026-06-05T00:00:00Z",
    updated_at: "2026-06-05T00:00:00Z",
    ...overrides,
  };
}

const handlers = {
  onCancel: jest.fn(),
  onRetry: jest.fn(),
  onPromote: jest.fn(),
  onDemote: jest.fn(),
};

describe("OperationRow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows reorder + cancel for queued operations", async () => {
    const user = userEvent.setup();
    render(<OperationRow operation={op()} {...handlers} />);

    await user.click(screen.getByTestId("operation-promote-op-1"));
    expect(handlers.onPromote).toHaveBeenCalledWith("op-1");
    await user.click(screen.getByTestId("operation-demote-op-1"));
    expect(handlers.onDemote).toHaveBeenCalledWith("op-1");
    await user.click(screen.getByTestId("operation-cancel-op-1"));
    expect(handlers.onCancel).toHaveBeenCalledWith("op-1");
  });

  it("shows progress while running, no reorder controls", () => {
    render(
      <OperationRow
        operation={op({ status: "running" })}
        progress={{
          operationId: "op-1",
          package: "typescript",
          stage: "downloading",
          progressPercent: 42,
          message: "fetching tarball",
          downloadedBytes: 42,
          totalBytes: 100,
        }}
        {...handlers}
      />,
    );

    expect(screen.queryByTestId("operation-promote-op-1")).not.toBeInTheDocument();
    expect(screen.getByTestId("operation-cancel-op-1")).toBeInTheDocument();
    expect(screen.getByText("fetching tarball")).toBeInTheDocument();
  });

  it("offers retry modes on failed operations", async () => {
    const user = userEvent.setup();
    render(
      <OperationRow
        operation={op({ status: "failed", error: "boom" })}
        {...handlers}
      />,
    );

    expect(screen.getByText("boom")).toBeInTheDocument();
    await user.click(screen.getByTestId("operation-retry-op-1"));
    await user.click(screen.getByTestId("retry-mode-retry_as_admin"));
    expect(handlers.onRetry).toHaveBeenCalledWith("op-1", "retry_as_admin");
  });

  it("renders a doctor hint for canceled operations", () => {
    render(<OperationRow operation={op({ status: "canceled" })} {...handlers} />);
    expect(
      screen.getByText("packages.operationCanceledHint"),
    ).toBeInTheDocument();
  });
});
