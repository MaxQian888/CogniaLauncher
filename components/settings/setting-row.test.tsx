import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { SettingRow, parseSwitchValue } from "./setting-row";
import type { SettingDefinition } from "@/types/settings";

const t = (key: string, params?: Record<string, string | number>) =>
  params ? `${key}:${JSON.stringify(params)}` : key;

const inputDef: SettingDefinition = {
  key: "general.parallel_downloads",
  focusId: "parallel-downloads",
  section: "general",
  labelKey: "settings.parallelDownloads",
  descKey: "settings.parallelDownloadsDesc",
  type: "input",
  inputType: "number",
  defaultValue: "4",
  validation: { min: 1, max: 16 },
};

const selectDef: SettingDefinition = {
  key: "general.resolve_strategy",
  focusId: "resolve-strategy",
  section: "general",
  labelKey: "settings.resolveStrategy",
  descKey: "settings.resolveStrategyDesc",
  type: "select",
  defaultValue: "latest",
  options: [
    { value: "latest", labelKey: "settings.resolveLatest" },
    { value: "minimal", labelKey: "settings.resolveMinimal" },
  ],
};

const switchOnDef: SettingDefinition = {
  key: "general.auto_update_metadata",
  focusId: "auto-update-metadata",
  section: "general",
  labelKey: "settings.autoUpdateMetadata",
  descKey: "settings.autoUpdateMetadataDesc",
  type: "switch",
  defaultValue: "true",
};

const switchOffDef: SettingDefinition = {
  key: "general.cache_monitor_external",
  focusId: "cache-monitor-external",
  section: "general",
  labelKey: "settings.cacheMonitorExternal",
  descKey: "settings.cacheMonitorExternalDesc",
  type: "switch",
  defaultValue: "false",
};

describe("parseSwitchValue", () => {
  it("matches the legacy `!== 'false'` semantics for default-on switches", () => {
    expect(parseSwitchValue(undefined, "true")).toBe(true);
    expect(parseSwitchValue("", "true")).toBe(true);
    expect(parseSwitchValue("true", "true")).toBe(true);
    expect(parseSwitchValue("false", "true")).toBe(false);
    expect(parseSwitchValue("garbage", "true")).toBe(true);
  });

  it("matches the legacy `=== 'true'` semantics for default-off switches", () => {
    expect(parseSwitchValue(undefined, "false")).toBe(false);
    expect(parseSwitchValue("", "false")).toBe(false);
    expect(parseSwitchValue("true", "false")).toBe(true);
    expect(parseSwitchValue("false", "false")).toBe(false);
    expect(parseSwitchValue("garbage", "false")).toBe(false);
  });
});

describe("SettingRow", () => {
  it("renders an input row and forwards changes with the config key", () => {
    const onChange = jest.fn();
    render(
      <SettingRow def={inputDef} value="4" onChange={onChange} t={t} />,
    );

    const input = screen.getByLabelText("settings.parallelDownloads");
    expect(input).toHaveAttribute("id", "parallel-downloads");
    expect(input).toHaveAttribute("type", "number");
    expect(input).toHaveAttribute("min", "1");
    expect(input).toHaveAttribute("max", "16");

    fireEvent.change(input, { target: { value: "8" } });
    expect(onChange).toHaveBeenCalledWith("general.parallel_downloads", "8");
  });

  it("falls back to the default when the config value is unset (legacy `||` semantics)", () => {
    render(<SettingRow def={inputDef} value={undefined} onChange={jest.fn()} t={t} />);
    expect(screen.getByLabelText("settings.parallelDownloads")).toHaveValue(4);
  });

  it("renders a select row with i18n-resolved option labels", () => {
    const onChange = jest.fn();
    render(<SettingRow def={selectDef} value="minimal" onChange={onChange} t={t} />);

    const trigger = screen.getByRole("combobox", { name: "settings.resolveStrategy" });
    expect(trigger).toHaveTextContent("settings.resolveMinimal");
  });

  it("renders default-on switches checked when unset and forwards toggles as strings", () => {
    const onChange = jest.fn();
    render(<SettingRow def={switchOnDef} value={undefined} onChange={onChange} t={t} />);

    const toggle = screen.getByRole("switch", { name: "settings.autoUpdateMetadata" });
    expect(toggle).toBeChecked();

    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith("general.auto_update_metadata", "false");
  });

  it("renders default-off switches unchecked when unset", () => {
    render(
      <SettingRow def={switchOffDef} value={undefined} onChange={jest.fn()} t={t} />,
    );
    expect(
      screen.getByRole("switch", { name: "settings.cacheMonitorExternal" }),
    ).not.toBeChecked();
  });

  it("shows the modified indicator when the draft differs from the saved baseline", () => {
    render(
      <SettingRow
        def={inputDef}
        value="8"
        originalValue="4"
        onChange={jest.fn()}
        t={t}
      />,
    );
    expect(screen.getByLabelText("settings.modified")).toBeInTheDocument();
  });

  it("does not show the modified indicator for untouched absent keys", () => {
    render(
      <SettingRow
        def={inputDef}
        value={undefined}
        originalValue={undefined}
        onChange={jest.fn()}
        t={t}
      />,
    );
    expect(screen.queryByLabelText("settings.modified")).not.toBeInTheDocument();
  });

  it("offers reset-to-default when the value differs from the default", () => {
    const onResetToDefault = jest.fn();
    render(
      <SettingRow
        def={inputDef}
        value="8"
        onChange={jest.fn()}
        onResetToDefault={onResetToDefault}
        t={t}
      />,
    );

    const reset = screen.getByRole("button", { name: "settings.resetToDefault" });
    fireEvent.click(reset);
    expect(onResetToDefault).toHaveBeenCalledWith("general.parallel_downloads");
  });

  it("hides reset-to-default when the value already equals the default", () => {
    render(
      <SettingRow
        def={inputDef}
        value="4"
        onChange={jest.fn()}
        onResetToDefault={jest.fn()}
        t={t}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "settings.resetToDefault" }),
    ).not.toBeInTheDocument();
  });

  it("shows the default value as muted helper text when the value differs", () => {
    render(<SettingRow def={inputDef} value="8" onChange={jest.fn()} t={t} />);
    expect(
      screen.getByText('settings.defaultLabel:{"value":"4"}'),
    ).toBeInTheDocument();
  });

  it("resolves the select default through its option label for helper text", () => {
    render(<SettingRow def={selectDef} value="minimal" onChange={jest.fn()} t={t} />);
    expect(
      screen.getByText('settings.defaultLabel:{"value":"settings.resolveLatest"}'),
    ).toBeInTheDocument();
  });

  it("prefers the runtime defaults overlay over the registry default", () => {
    render(
      <SettingRow
        def={inputDef}
        value="8"
        defaultValue="6"
        onChange={jest.fn()}
        t={t}
      />,
    );
    expect(
      screen.getByText('settings.defaultLabel:{"value":"6"}'),
    ).toBeInTheDocument();
  });

  it("renders see-also chips that navigate to related settings", () => {
    const onNavigateRelated = jest.fn();
    const def: SettingDefinition = {
      ...inputDef,
      relatedKeys: ["network.timeout"],
    };
    render(
      <SettingRow
        def={def}
        value="4"
        onChange={jest.fn()}
        onNavigateRelated={onNavigateRelated}
        t={t}
      />,
    );

    const chip = screen.getByRole("button", { name: "settings.timeout" });
    fireEvent.click(chip);
    expect(onNavigateRelated).toHaveBeenCalledWith("network.timeout");
  });

  it("surfaces validation errors on input rows", () => {
    render(
      <SettingRow
        def={inputDef}
        value="99"
        error="Maximum value is 16"
        onChange={jest.fn()}
        t={t}
      />,
    );
    expect(screen.getByText("Maximum value is 16")).toBeInTheDocument();
  });

  it("refuses to render custom-rendered definitions", () => {
    const def: SettingDefinition = { ...inputDef, render: "custom" };
    const { container } = render(
      <SettingRow def={def} value="4" onChange={jest.fn()} t={t} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
