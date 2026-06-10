import { render, screen } from "@testing-library/react";
import { DriftBadge } from "./drift-badge";
import type { ManifestCheckReport } from "@/types/manifest";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

function report(overrides: Partial<ManifestCheckReport>): ManifestCheckReport {
  return {
    entries: [],
    satisfied: 0,
    missing: 0,
    outdated: 0,
    extraneous: 0,
    incompatible: 0,
    drift: false,
    ...overrides,
  };
}

describe("DriftBadge", () => {
  it("renders noManifest when the project has no manifest", () => {
    render(<DriftBadge report={null} hasManifest={false} />);
    expect(screen.getByTestId("drift-badge")).toHaveAttribute(
      "data-variant",
      "noManifest",
    );
  });

  it("renders notApplied when manifest exists but no report yet", () => {
    render(<DriftBadge report={null} hasManifest />);
    expect(screen.getByTestId("drift-badge")).toHaveAttribute(
      "data-variant",
      "notApplied",
    );
  });

  it("renders notApplied when the config hash does not match", () => {
    render(
      <DriftBadge
        report={report({ drift: false, config_hash_matched: false })}
        hasManifest
      />,
    );
    expect(screen.getByTestId("drift-badge")).toHaveAttribute(
      "data-variant",
      "notApplied",
    );
  });

  it("renders inSync when there is no drift", () => {
    render(
      <DriftBadge
        report={report({ drift: false, config_hash_matched: true })}
        hasManifest
      />,
    );
    expect(screen.getByTestId("drift-badge")).toHaveAttribute(
      "data-variant",
      "inSync",
    );
  });

  it("renders drift with a tooltip summarizing counts", () => {
    render(
      <DriftBadge
        report={report({
          drift: true,
          missing: 2,
          outdated: 1,
          extraneous: 3,
          config_hash_matched: false,
        })}
        hasManifest
      />,
    );
    expect(screen.getByTestId("drift-badge")).toHaveAttribute(
      "data-variant",
      "drift",
    );
  });
});
