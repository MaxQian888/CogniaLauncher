import React from "react";
import { render, screen } from "@testing-library/react";
import { RegistrySection } from "./registry-section";
import { getSettingsBySection } from "@/lib/constants/settings-registry";

const t = (key: string, params?: Record<string, string | number>) =>
  params ? `${key}:${JSON.stringify(params)}` : key;

describe("RegistrySection", () => {
  const baseProps = {
    localConfig: {} as Record<string, string>,
    errors: {} as Record<string, string | null>,
    onChange: jest.fn(),
    t,
  };

  it("renders every auto row of the section", () => {
    render(<RegistrySection section="network" {...baseProps} />);

    expect(screen.getByLabelText("settings.timeout")).toBeInTheDocument();
    expect(screen.getByLabelText("settings.retries")).toBeInTheDocument();
    expect(screen.getByLabelText("settings.proxy")).toBeInTheDocument();
    expect(screen.getByLabelText("settings.noProxyGlobal")).toBeInTheDocument();
  });

  it("renders the full general section from the registry", () => {
    render(<RegistrySection section="general" {...baseProps} />);

    const autoRows = getSettingsBySection("general").filter(
      (s) => s.render !== "custom",
    );
    autoRows.forEach((def) => {
      const control = document.getElementById(def.focusId ?? "");
      expect(control).not.toBeNull();
    });
  });

  it("skips custom-rendered rows entirely", () => {
    render(<RegistrySection section="shortcuts" {...baseProps} />);

    // shortcuts.enabled is auto; the three recorder rows are custom.
    expect(screen.getByRole("switch")).toBeInTheDocument();
    expect(document.getElementById("shortcuts-toggle-window")).toBeNull();
  });

  it("separates rows with separators (n-1 separators for n rows)", () => {
    const { container } = render(<RegistrySection section="network" {...baseProps} />);
    const separators = container.querySelectorAll('[data-slot="separator"]');
    expect(separators).toHaveLength(3);
  });

  it("forwards values, errors and defaults into rows", () => {
    render(
      <RegistrySection
        section="network"
        {...baseProps}
        localConfig={{ "network.timeout": "60" }}
        originalConfig={{ "network.timeout": "30" }}
        errors={{ "network.retries": "Must be a number" }}
      />,
    );

    expect(screen.getByLabelText("settings.timeout")).toHaveValue(60);
    expect(screen.getByText("Must be a number")).toBeInTheDocument();
    // modified dot for the changed key
    expect(screen.getByLabelText("settings.modified")).toBeInTheDocument();
  });
});
