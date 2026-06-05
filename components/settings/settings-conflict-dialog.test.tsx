import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { SettingsConflictDialog } from "./settings-conflict-dialog";
import type { ConfigConflictEntry } from "@/types/settings";

const t = (key: string, params?: Record<string, string | number>) =>
  params ? `${key}:${JSON.stringify(params)}` : key;

const conflicts: ConfigConflictEntry[] = [
  {
    key: "network.timeout",
    section: "network",
    labelKey: "settings.timeout",
    draftValue: "60",
    baselineValue: "45",
  },
  {
    key: "general.parallel_downloads",
    section: "general",
    labelKey: "settings.parallelDownloads",
    draftValue: "8",
    baselineValue: "",
  },
];

describe("SettingsConflictDialog", () => {
  const baseProps = {
    open: true,
    conflicts,
    onResolveOne: jest.fn(),
    onResolveAll: jest.fn(),
    onClose: jest.fn(),
    t,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders a row per conflict with both values and the setting label", () => {
    render(<SettingsConflictDialog {...baseProps} />);

    expect(screen.getByText("settings.conflictDialogTitle")).toBeInTheDocument();
    expect(screen.getByText("settings.timeout")).toBeInTheDocument();
    expect(screen.getByText("60")).toBeInTheDocument();
    expect(screen.getByText("45")).toBeInTheDocument();
  });

  it("falls back to the raw config key when no label is registered", () => {
    render(
      <SettingsConflictDialog
        {...baseProps}
        conflicts={[{ ...conflicts[0], labelKey: undefined }]}
      />,
    );
    expect(screen.getByText("network.timeout")).toBeInTheDocument();
  });

  it("shows an empty-value placeholder for blank values", () => {
    render(<SettingsConflictDialog {...baseProps} />);
    expect(screen.getByText("settings.conflictEmptyValue")).toBeInTheDocument();
  });

  it("per-row keep-mine and take-theirs invoke onResolveOne with the key", () => {
    render(<SettingsConflictDialog {...baseProps} />);

    const keepButtons = screen.getAllByRole("button", {
      name: "settings.conflictKeepMine",
    });
    fireEvent.click(keepButtons[0]);
    expect(baseProps.onResolveOne).toHaveBeenCalledWith(
      "network.timeout",
      "keep-mine",
    );

    const takeButtons = screen.getAllByRole("button", {
      name: "settings.conflictTakeTheirs",
    });
    fireEvent.click(takeButtons[1]);
    expect(baseProps.onResolveOne).toHaveBeenCalledWith(
      "general.parallel_downloads",
      "take-theirs",
    );
  });

  it("bulk actions invoke onResolveAll", () => {
    render(<SettingsConflictDialog {...baseProps} />);

    fireEvent.click(
      screen.getByRole("button", { name: "settings.conflictKeepAllMine" }),
    );
    expect(baseProps.onResolveAll).toHaveBeenCalledWith("keep-mine");

    fireEvent.click(
      screen.getByRole("button", { name: "settings.conflictTakeAllTheirs" }),
    );
    expect(baseProps.onResolveAll).toHaveBeenCalledWith("take-theirs");
  });

  it("renders nothing when closed", () => {
    render(<SettingsConflictDialog {...baseProps} open={false} />);
    expect(
      screen.queryByText("settings.conflictDialogTitle"),
    ).not.toBeInTheDocument();
  });
});
