import { render, screen } from "@testing-library/react";
import { DetectedVersionBadge } from "./detected-version-badge";

describe("DetectedVersionBadge", () => {
  const mockT = (key: string) => {
    const translations: Record<string, string> = {
      "environments.detected": "Detected",
    };
    return translations[key] || key;
  };

  const defaultProps = {
    version: "18.0.0",
    source: "nvmrc",
    t: mockT,
  };

  it("renders full badge with version and source", () => {
    render(<DetectedVersionBadge {...defaultProps} />);
    expect(screen.getByText(/Detected.*18\.0\.0.*\(nvmrc\)/)).toBeInTheDocument();
  });

  it("renders compact badge without source", () => {
    render(<DetectedVersionBadge {...defaultProps} compact />);
    const badge = screen.getByText(/Detected.*18\.0\.0/);
    expect(badge).toBeInTheDocument();
    expect(badge.textContent).not.toContain("(nvmrc)");
  });

  it("replaces underscores in source with spaces", () => {
    render(
      <DetectedVersionBadge {...defaultProps} source="tool_versions_file" />,
    );
    expect(screen.getByText(/tool versions file/)).toBeInTheDocument();
  });

  it("preserves provider-specific manifest source labels", () => {
    render(
      <DetectedVersionBadge
        {...defaultProps}
        version="vcpkg manifest"
        source="vcpkg.json"
        sourceType="manifest"
      />,
    );
    expect(screen.getByText(/vcpkg manifest.*\(vcpkg\.json\)/)).toBeInTheDocument();
  });

  it("renders Scan icon in full mode", () => {
    const { container } = render(<DetectedVersionBadge {...defaultProps} />);
    // Scan icon is rendered as an svg with lucide class
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("renders source icon in compact mode", () => {
    const { container } = render(
      <DetectedVersionBadge {...defaultProps} compact />,
    );
    // Compact mode now shows a source-type icon (Scan by default) for parity
    // with full mode so the source kind is visually distinguishable everywhere.
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  function lucideIconClassNames(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll("svg"))
      .flatMap((svg) => Array.from(svg.classList))
      .filter((cls) => cls.startsWith("lucide-"));
  }

  it("uses a manifest/json icon when sourceType is manifest", () => {
    const { container } = render(
      <DetectedVersionBadge
        {...defaultProps}
        sourceType="manifest"
        source="package.json"
      />,
    );
    const classes = lucideIconClassNames(container);
    // lucide-react renames FileJson → file-braces in newer versions; accept either.
    expect(
      classes.some((c) => /file.*(json|braces)/i.test(c)),
    ).toBe(true);
  });

  it("uses a globe icon when sourceType is global", () => {
    const { container } = render(
      <DetectedVersionBadge
        {...defaultProps}
        sourceType="global"
        source="default"
      />,
    );
    const classes = lucideIconClassNames(container);
    expect(classes.some((c) => /globe/i.test(c))).toBe(true);
  });

  it("uses a file/code icon when sourceType is local", () => {
    const { container } = render(
      <DetectedVersionBadge
        {...defaultProps}
        sourceType="local"
        source=".nvmrc"
      />,
    );
    const classes = lucideIconClassNames(container);
    expect(classes.some((c) => /file.*code/i.test(c))).toBe(true);
  });

  it("renders with detection candidates without error", () => {
    render(
      <DetectedVersionBadge
        {...defaultProps}
        source="nvmrc"
        sourceType="local"
        candidates={[
          { source: "nvmrc", version: "18.0.0", source_path: null, source_type: "local" },
          {
            source: "package.json (engines.node)",
            version: "^18",
            source_path: null,
            source_type: "manifest",
          },
        ]}
      />,
    );
    // Selected source remains the visible badge label.
    expect(screen.getByText(/Detected.*18\.0\.0.*\(nvmrc\)/)).toBeInTheDocument();
  });

  it("renders compact badge with candidates without error", () => {
    render(
      <DetectedVersionBadge
        {...defaultProps}
        compact
        candidates={[
          { source: "nvmrc", version: "18.0.0", source_path: null, source_type: "local" },
          { source: "other", version: "19", source_path: null, source_type: "manifest" },
        ]}
      />,
    );
    // Compact mode wraps the badge in a span inside the tooltip trigger, so the
    // text appears on both the span and the badge — assert at least one match.
    expect(screen.getAllByText(/Detected.*18\.0\.0/).length).toBeGreaterThan(0);
  });

  it("shows mismatch warning when current version is not compatible", () => {
    render(
      <DetectedVersionBadge
        {...defaultProps}
        currentVersion="10.0.0"
        version="1"
      />,
    );
    expect(screen.getByText("environments.versionMismatch")).toBeInTheDocument();
  });

  it("does not show mismatch warning for v-prefix compatible versions", () => {
    render(
      <DetectedVersionBadge
        {...defaultProps}
        currentVersion="20.10.0"
        version="v20.10.0"
      />,
    );
    expect(
      screen.queryByText("environments.versionMismatch"),
    ).not.toBeInTheDocument();
  });
});
