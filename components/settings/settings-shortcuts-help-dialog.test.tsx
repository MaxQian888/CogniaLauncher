import { render, screen } from "@testing-library/react";
import { SettingsShortcutsHelpDialog } from "./settings-shortcuts-help-dialog";

const t = (key: string) => key;

describe("SettingsShortcutsHelpDialog", () => {
  it("does not render content when closed", () => {
    render(<SettingsShortcutsHelpDialog open={false} onOpenChange={jest.fn()} t={t} />);
    expect(screen.queryByText("settings.shortcutsHelp.title")).toBeNull();
  });

  it("renders all shortcut rows when open", () => {
    render(<SettingsShortcutsHelpDialog open onOpenChange={jest.fn()} t={t} />);

    expect(screen.getByText("settings.shortcutsHelp.title")).toBeInTheDocument();
    expect(screen.getByText("settings.shortcutsHelp.save")).toBeInTheDocument();
    expect(screen.getByText("settings.shortcutsHelp.reset")).toBeInTheDocument();
    expect(screen.getByText("settings.shortcutsHelp.escape")).toBeInTheDocument();
    expect(screen.getByText("settings.shortcutsHelp.search")).toBeInTheDocument();
    expect(screen.getByText("settings.shortcutsHelp.navigate")).toBeInTheDocument();
    expect(screen.getByText("settings.shortcutsHelp.jumpFirstLast")).toBeInTheDocument();
    expect(screen.getByText("settings.shortcutsHelp.showHelp")).toBeInTheDocument();
  });

  it("includes the key glyphs themselves", () => {
    render(<SettingsShortcutsHelpDialog open onOpenChange={jest.fn()} t={t} />);
    expect(screen.getByText("S")).toBeInTheDocument();
    expect(screen.getByText("Esc")).toBeInTheDocument();
    expect(screen.getByText("/")).toBeInTheDocument();
    expect(screen.getByText("?")).toBeInTheDocument();
    expect(screen.getByText("Home")).toBeInTheDocument();
    expect(screen.getByText("End")).toBeInTheDocument();
  });
});
