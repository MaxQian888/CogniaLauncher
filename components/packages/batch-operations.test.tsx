import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BatchOperations } from "./batch-operations";
import type { BatchResult } from "@/lib/tauri";

const mockEnqueueInstall = jest.fn();
const mockEnqueueUninstall = jest.fn();
const mockEnqueueUpdate = jest.fn();

jest.mock("@/hooks/packages/use-operation-queue", () => ({
  useOperationQueue: () => ({
    enqueueInstall: (...args: unknown[]) => mockEnqueueInstall(...args),
    enqueueUninstall: (...args: unknown[]) => mockEnqueueUninstall(...args),
    enqueueUpdate: (...args: unknown[]) => mockEnqueueUpdate(...args),
  }),
}));

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      const translations: Record<string, string> = {
        "common.install": "Install",
        "common.uninstall": "Uninstall",
        "common.update": "Update",
        "common.cancel": "Cancel",
        "common.clear": "Clear",
        "packages.selected": `${params?.count ?? 0} selected`,
        "packages.dryRun": "Dry run",
        "packages.forceOption": "Force",
        "packages.globalInstallOption": "Global",
        "packages.batchPin": "Pin",
        "packages.processing": "Processing...",
        "packages.processingDesc": "Please wait",
        "packages.packagesLabel": "Packages",
        "packages.batchDescription": `${params?.action} ${params?.count} packages`,
        "packages.batchCompleted": `Completed in ${params?.time}s`,
        "packages.successful": "Successful",
        "packages.failed": "Failed",
        "packages.skipped": "Skipped",
        "packages.showDetails": "Show details",
        "packages.preview": "Preview",
        "packages.done": "Done",
        "packages.someOperationsFailed": "Some operations failed",
        "packages.operationsCanRetry": `${params?.count} can be retried`,
        "packages.retryFailed": "Retry Failed",
        "packages.retryPossible": "Recoverable",
      };
      return translations[key] || key;
    },
  }),
}));

const mockBatchResult: BatchResult = {
  successful: [
    {
      name: "package1",
      version: "1.0.0",
      action: "would_install",
      provider: "pip",
    },
    {
      name: "package2",
      version: "1.0.0",
      action: "would_install",
      provider: "pip",
    },
  ],
  failed: [],
  skipped: [],
  total_time_ms: 1500,
};

const defaultProps = {
  selectedPackages: ["package1", "package2"],
  onBatchInstall: jest.fn().mockResolvedValue(mockBatchResult),
  onBatchUninstall: jest.fn().mockResolvedValue(mockBatchResult),
  onBatchUpdate: jest.fn().mockResolvedValue(mockBatchResult),
  onClearSelection: jest.fn(),
};

describe("BatchOperations", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEnqueueInstall.mockResolvedValue([{ id: "op-1" }]);
    mockEnqueueUninstall.mockResolvedValue([{ id: "op-2" }]);
    mockEnqueueUpdate.mockResolvedValue([{ id: "op-3" }]);
  });

  it("renders floating action bar when packages are selected", () => {
    render(<BatchOperations {...defaultProps} />);

    expect(screen.getByText("2 selected")).toBeInTheDocument();
    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBeGreaterThan(0);
  });

  it("does not render when no packages selected", () => {
    render(<BatchOperations {...defaultProps} selectedPackages={[]} />);

    expect(screen.queryByText("selected")).not.toBeInTheDocument();
  });

  it("opens install dialog when Install button is clicked", async () => {
    const user = userEvent.setup();
    render(<BatchOperations {...defaultProps} />);

    await user.click(screen.getByRole("button", { name: /^install$/i }));

    expect(screen.getByText("Install Packages")).toBeInTheDocument();
    expect(screen.getByText("package1")).toBeInTheDocument();
    expect(screen.getByText("package2")).toBeInTheDocument();

    const dialog = screen.getByRole("dialog");
    const scrollArea = dialog.querySelector('[data-slot="scroll-area"]');
    expect(scrollArea).toBeInTheDocument();
    expect(scrollArea).toHaveClass("max-h-[40dvh]");
    expect(scrollArea).not.toHaveClass("h-[200px]");
  });

  it("shows dry run, force and global options for install", async () => {
    const user = userEvent.setup();
    render(<BatchOperations {...defaultProps} />);

    await user.click(screen.getByRole("button", { name: /^install$/i }));

    expect(screen.getByLabelText("Dry run")).toBeInTheDocument();
    expect(screen.getByLabelText("Force")).toBeInTheDocument();
    expect(screen.getByLabelText("Global")).toBeInTheDocument();
    // Per-batch parallelism is superseded by the queue-level setting.
    expect(screen.queryByLabelText("Parallel")).not.toBeInTheDocument();
  });

  it("enqueues live installs into the operation queue and clears selection", async () => {
    const user = userEvent.setup();
    render(<BatchOperations {...defaultProps} />);

    await user.click(screen.getByRole("button", { name: /^install$/i }));

    const dialogInstallButton = screen
      .getAllByRole("button", { name: /install/i })
      .find((btn) => btn.closest('[role="dialog"]'));
    await user.click(dialogInstallButton!);

    await waitFor(() => {
      expect(mockEnqueueInstall).toHaveBeenCalledWith(
        ["package1", "package2"],
        { global: true, force: false },
      );
    });
    expect(defaultProps.onBatchInstall).not.toHaveBeenCalled();
    expect(defaultProps.onClearSelection).toHaveBeenCalled();
  });

  it("enqueues uninstalls with the force flag", async () => {
    const user = userEvent.setup();
    render(<BatchOperations {...defaultProps} />);

    await user.click(screen.getByRole("button", { name: /uninstall/i }));
    const dialogButton = screen
      .getAllByRole("button", { name: /uninstall/i })
      .find((btn) => btn.closest('[role="dialog"]'));
    await user.click(dialogButton!);

    await waitFor(() => {
      expect(mockEnqueueUninstall).toHaveBeenCalledWith(
        ["package1", "package2"],
        { force: false },
      );
    });
  });

  it("runs dry-run installs through the legacy preview path", async () => {
    const user = userEvent.setup();
    render(<BatchOperations {...defaultProps} />);

    await user.click(screen.getByRole("button", { name: /^install$/i }));
    await user.click(screen.getByLabelText("Dry run"));

    const previewButton = screen.getByRole("button", { name: /preview/i });
    await user.click(previewButton);

    await waitFor(() => {
      expect(defaultProps.onBatchInstall).toHaveBeenCalledWith(
        ["package1", "package2"],
        { dryRun: true, force: false, global: true },
      );
    });
    // Preview result panel renders (2 successful entries)
    await waitFor(() => {
      expect(screen.getByText("Successful")).toBeInTheDocument();
    });
    expect(mockEnqueueInstall).not.toHaveBeenCalled();
  });

  it("clears selection on clear button click", async () => {
    const user = userEvent.setup();
    render(<BatchOperations {...defaultProps} />);

    await user.click(screen.getByRole("button", { name: /clear/i }));

    expect(defaultProps.onClearSelection).toHaveBeenCalledTimes(1);
  });

  it("opens uninstall dialog with correct title", async () => {
    const user = userEvent.setup();
    render(<BatchOperations {...defaultProps} />);

    await user.click(screen.getByRole("button", { name: /uninstall/i }));

    expect(screen.getByText("Uninstall Packages")).toBeInTheDocument();
  });

  it("shows the batch pin action only when onBatchPin is provided", async () => {
    const onBatchPin = jest.fn();
    const { rerender } = render(<BatchOperations {...defaultProps} />);
    expect(screen.queryByTestId("batch-pin-button")).not.toBeInTheDocument();

    rerender(<BatchOperations {...defaultProps} onBatchPin={onBatchPin} />);
    const user = userEvent.setup();
    await user.click(screen.getByTestId("batch-pin-button"));
    expect(onBatchPin).toHaveBeenCalledWith(["package1", "package2"]);
  });

  it("parses provider from package spec correctly", async () => {
    const user = userEvent.setup();
    render(
      <BatchOperations
        {...defaultProps}
        selectedPackages={["pip:numpy", "conda:pandas"]}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^install$/i }));

    expect(screen.getByText("numpy")).toBeInTheDocument();
    expect(screen.getByText("pip")).toBeInTheDocument();
    expect(screen.getByText("pandas")).toBeInTheDocument();
    expect(screen.getByText("conda")).toBeInTheDocument();
  });

  it("toggles dry run and force checkboxes in dialog", async () => {
    const user = userEvent.setup();
    render(<BatchOperations {...defaultProps} />);
    await user.click(screen.getByRole("button", { name: /^install$/i }));

    const dryRunCheckbox = screen.getByLabelText("Dry run");
    await user.click(dryRunCheckbox);
    const forceCheckbox = screen.getByLabelText("Force");
    await user.click(forceCheckbox);

    expect(dryRunCheckbox).toBeInTheDocument();
    expect(forceCheckbox).toBeInTheDocument();
  });
});
