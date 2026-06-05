import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsActionBar } from "./settings-action-bar";

const baseProps = {
  hasChanges: false,
  totalPendingChanges: 0,
  conflictCount: 0,
  failedSaveCount: 0,
  saving: false,
  canSave: false,
  canDiscard: false,
  onSave: jest.fn(),
  onDiscard: jest.fn(),
  t: (key: string, params?: Record<string, string | number>) => {
    if (params && typeof params.count === "number") {
      return `${key}:${params.count}`;
    }
    return key;
  },
};

describe("SettingsActionBar", () => {
  it("is hidden when there are no pending changes or conflicts", () => {
    const { container } = render(<SettingsActionBar {...baseProps} />);
    // aria-hidden="true" wipes the accessible name, so query by aria-label directly.
    const region = container.querySelector(
      '[aria-label="settings.actionBar.title"]',
    );
    expect(region).not.toBeNull();
    expect(region).toHaveAttribute("aria-hidden", "true");
    expect(region?.getAttribute("data-state")).toBe("closed");
  });

  it("opens when hasChanges is true and shows count + Save + Discard", () => {
    render(
      <SettingsActionBar
        {...baseProps}
        hasChanges
        totalPendingChanges={3}
        canSave
        canDiscard
      />,
    );
    const region = screen.getByRole("region", { name: "settings.actionBar.title" });
    expect(region).toHaveAttribute("aria-hidden", "false");
    expect(region.getAttribute("data-state")).toBe("open");
    expect(screen.getByText("settings.actionBar.unsavedCount:3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /settings\.actionBar\.discard/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /settings\.actionBar\.save/ })).toBeEnabled();
  });

  it("uses the singular key when exactly one change is pending", () => {
    render(
      <SettingsActionBar
        {...baseProps}
        hasChanges
        totalPendingChanges={1}
        canSave
        canDiscard
      />,
    );
    expect(screen.getByText("settings.actionBar.unsavedCountSingle")).toBeInTheDocument();
  });

  it("opens for conflicts even when no draft pending count", () => {
    render(
      <SettingsActionBar
        {...baseProps}
        conflictCount={2}
      />,
    );
    expect(
      screen.getByRole("region", { name: "settings.actionBar.title" }),
    ).toHaveAttribute("aria-hidden", "false");
    expect(screen.getByText("settings.actionBar.conflicts:2")).toBeInTheDocument();
  });

  it("opens for failed saves and disables save when canSave is false", () => {
    render(
      <SettingsActionBar
        {...baseProps}
        failedSaveCount={1}
        canSave={false}
      />,
    );
    expect(screen.getByText("settings.actionBar.failedSaves:1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /settings\.actionBar\.save/ })).toBeDisabled();
  });

  it("invokes onSave / onDiscard when the buttons are clicked", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    const onDiscard = jest.fn();
    render(
      <SettingsActionBar
        {...baseProps}
        hasChanges
        totalPendingChanges={2}
        canSave
        canDiscard
        onSave={onSave}
        onDiscard={onDiscard}
      />,
    );

    await user.click(screen.getByRole("button", { name: /settings\.actionBar\.save/ }));
    expect(onSave).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /settings\.actionBar\.discard/ }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it("shows a 'saving' label while saving is in flight", () => {
    render(
      <SettingsActionBar
        {...baseProps}
        hasChanges
        totalPendingChanges={1}
        saving
        canSave={false}
        canDiscard
      />,
    );
    expect(screen.getByText("settings.saving")).toBeInTheDocument();
  });
});
