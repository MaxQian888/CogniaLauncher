import { render, screen } from "@testing-library/react";
import { TrustBadge } from "./trust-badge";
import type { ProjectTrustInfo } from "@/types/projects";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock("./trust-prompt-dialog", () => ({
  TrustPromptDialog: () => <div data-testid="trust-prompt-dialog" />,
}));

let trustState: Record<string, ProjectTrustInfo> = {};
const refreshTrust = jest.fn();
const trust = jest.fn();
const revokeTrust = jest.fn();

jest.mock("@/lib/stores/project", () => ({
  useProjectStore: (selector: (s: unknown) => unknown) =>
    selector({ trustByPath: trustState }),
}));

jest.mock("@/hooks/projects", () => ({
  useProjectTrust: () => ({ trustByPath: trustState, refreshTrust, trust, revokeTrust }),
}));

describe("TrustBadge", () => {
  beforeEach(() => {
    trustState = {};
    jest.clearAllMocks();
  });

  it("renders nothing when there is no manifest or no security surface", () => {
    trustState = { "D:/a": { status: "no_manifest", prompt: null } };
    const { container } = render(<TrustBadge projectPath="D:/a" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when status is unknown (not yet loaded)", () => {
    const { container } = render(<TrustBadge projectPath="D:/a" />);
    expect(container).toBeEmptyDOMElement();
    // Trust is re-evaluated on mount.
    expect(refreshTrust).toHaveBeenCalledWith("D:/a");
  });

  it("shows the trusted badge when trusted", () => {
    trustState = { "D:/a": { status: "trusted", prompt: null } };
    render(<TrustBadge projectPath="D:/a" />);
    expect(screen.getByTestId("trust-badge-trusted")).toBeInTheDocument();
  });

  it("shows the untrusted button when needs_confirm", () => {
    trustState = {
      "D:/a": {
        status: "needs_confirm",
        prompt: {
          manifestPath: "D:/a/cognia.toml",
          securityHash: "x",
          reason: "needs_confirm",
          commands: [],
          envKeys: ["FOO"],
          unsetKeys: [],
          templatedKeys: [],
          execKeys: [],
          dotenvFiles: [],
          pathAdditions: [],
        },
      },
    };
    render(<TrustBadge projectPath="D:/a" />);
    expect(screen.getByTestId("trust-badge-untrusted")).toBeInTheDocument();
  });
});
