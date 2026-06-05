import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsSearch } from "./settings-search";
import type { UseSettingsSearchReturn } from "@/hooks/settings/use-settings-search";

const mockT = (key: string, params?: Record<string, string | number>) => {
  const translations: Record<string, string> = {
    "settings.search.placeholder": "Search settings...",
    "settings.search.label": "Search settings",
    "settings.search.clear": "Clear search",
    "settings.search.results": "Search results",
    "settings.search.noResults": "No settings found matching your search",
    "settings.search.advanced": "Advanced",
    "settings.general": "General",
    "settings.parallelDownloads": "Parallel Downloads",
    "settings.parallelDownloadsDesc": "Number of concurrent downloads",
    "settings.advancedSetting": "Advanced Setting",
    "settings.advancedSettingDesc": "An advanced toggle",
  };
  if (params && typeof params.count === "number") {
    return `${translations[key] ?? key}:${params.count}`;
  }
  return translations[key] ?? key;
};

const createMockSearch = (
  overrides: Partial<UseSettingsSearchReturn> = {},
): UseSettingsSearchReturn => ({
  query: "",
  setQuery: jest.fn(),
  results: [],
  matchingSections: new Set(),
  matchingSectionDefinitions: [],
  isSearching: false,
  clearSearch: jest.fn(),
  totalResults: 0,
  highlightText: (text: string) => [{ text, highlighted: false }],
  ...overrides,
});

describe("SettingsSearch", () => {
  it("renders search input with placeholder", () => {
    const search = createMockSearch();
    render(<SettingsSearch search={search} t={mockT} />);

    expect(
      screen.getByPlaceholderText("Search settings..."),
    ).toBeInTheDocument();
  });

  it("calls setQuery when typing in input", async () => {
    const user = userEvent.setup();
    const setQuery = jest.fn();
    const search = createMockSearch({ setQuery });

    render(<SettingsSearch search={search} t={mockT} />);

    const input = screen.getByPlaceholderText("Search settings...");
    await user.type(input, "proxy");

    expect(setQuery).toHaveBeenCalled();
  });

  it("shows clear button when searching", () => {
    const search = createMockSearch({
      query: "test",
      isSearching: true,
    });

    render(<SettingsSearch search={search} t={mockT} />);

    expect(screen.getByLabelText("Clear search")).toBeInTheDocument();
  });

  it("calls clearSearch when clear button is clicked", () => {
    const clearSearch = jest.fn();
    const search = createMockSearch({
      query: "test",
      isSearching: true,
      clearSearch,
    });

    render(<SettingsSearch search={search} t={mockT} />);

    // userEvent enforces pointer-events, but the dialog overlay disables them
    // on the underlying page. fireEvent skips that check, which is what we
    // want here — the X button is still wired up.
    fireEvent.click(screen.getByLabelText("Clear search"));

    expect(clearSearch).toHaveBeenCalled();
  });

  it("opens the cmdk dialog and shows results when searching", () => {
    const search = createMockSearch({
      query: "parallel",
      isSearching: true,
      totalResults: 1,
      results: [
        {
          setting: {
            key: "general.parallel_downloads",
            section: "general",
            labelKey: "settings.parallelDownloads",
            descKey: "settings.parallelDownloadsDesc",
            type: "input",
          },
          matchedIn: ["label"],
        },
      ],
    });

    render(<SettingsSearch search={search} t={mockT} />);

    // The result label is rendered inside the dialog (cmdk command list).
    expect(screen.getByText("Parallel Downloads")).toBeInTheDocument();
  });

  it("shows no results message when no matches found", () => {
    const search = createMockSearch({
      query: "nonexistent",
      isSearching: true,
      totalResults: 0,
      results: [],
    });

    render(<SettingsSearch search={search} t={mockT} />);

    expect(
      screen.getByText("No settings found matching your search"),
    ).toBeInTheDocument();
  });

  it("calls onNavigateToSetting when result is clicked", async () => {
    const user = userEvent.setup();
    const onNavigateToSetting = jest.fn();
    const search = createMockSearch({
      query: "parallel",
      isSearching: true,
      totalResults: 1,
      results: [
        {
          setting: {
            key: "general.parallel_downloads",
            section: "general",
            labelKey: "settings.parallelDownloads",
            descKey: "settings.parallelDownloadsDesc",
            type: "input",
          },
          matchedIn: ["label"],
        },
      ],
    });

    render(
      <SettingsSearch
        search={search}
        onNavigateToSetting={onNavigateToSetting}
        t={mockT}
      />,
    );

    await user.click(screen.getByText("Parallel Downloads"));

    expect(onNavigateToSetting).toHaveBeenCalledWith(
      "general",
      "general.parallel_downloads",
      undefined,
    );
  });

  it("passes focusId when search result defines a focus target", async () => {
    const user = userEvent.setup();
    const onNavigateToSetting = jest.fn();
    const search = createMockSearch({
      query: "parallel",
      isSearching: true,
      totalResults: 1,
      results: [
        {
          setting: {
            key: "general.parallel_downloads",
            section: "general",
            labelKey: "settings.parallelDownloads",
            descKey: "settings.parallelDownloadsDesc",
            type: "input",
            focusId: "parallel-downloads",
          },
          matchedIn: ["label"],
        },
      ],
    });

    render(
      <SettingsSearch
        search={search}
        onNavigateToSetting={onNavigateToSetting}
        t={mockT}
      />,
    );

    await user.click(screen.getByText("Parallel Downloads"));

    expect(onNavigateToSetting).toHaveBeenCalledWith(
      "general",
      "general.parallel_downloads",
      "parallel-downloads",
    );
  });

  it("opens the dialog on '/' keyboard shortcut", () => {
    const search = createMockSearch();
    render(<SettingsSearch search={search} t={mockT} />);

    fireEvent.keyDown(document, { key: "/" });

    // After '/' is pressed, the cmdk dialog mounts. The dialog uses radix's
    // implementation which renders to a portal — we look for the dialog input.
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
  });

  it("renders all results without truncation, grouped by section", () => {
    const results = Array(12)
      .fill(null)
      .map((_, i) => ({
        setting: {
          key: `general.setting_${i}`,
          section: "general" as const,
          labelKey: `settings.setting${i}`,
          descKey: `settings.setting${i}Desc`,
          type: "input" as const,
        },
        matchedIn: ["label" as const],
      }));

    const search = createMockSearch({
      query: "test",
      isSearching: true,
      totalResults: 12,
      results,
    });

    render(<SettingsSearch search={search} t={mockT} />);

    // All 12 items render (no 8-cap). Match label-only (not the description
    // which has the same prefix + "Desc"). The group heading "General" appears once.
    expect(screen.getAllByText(/^settings\.setting\d+$/)).toHaveLength(12);
    expect(screen.getAllByText("General")).toHaveLength(1);
  });

  it("shows advanced badge for advanced settings", () => {
    const search = createMockSearch({
      query: "test",
      isSearching: true,
      totalResults: 1,
      results: [
        {
          setting: {
            key: "general.advanced_setting",
            section: "general",
            labelKey: "settings.advancedSetting",
            descKey: "settings.advancedSettingDesc",
            type: "input",
            advanced: true,
          },
          matchedIn: ["label"],
        },
      ],
    });

    render(<SettingsSearch search={search} t={mockT} />);

    expect(screen.getByText("Advanced")).toBeInTheDocument();
  });
});
