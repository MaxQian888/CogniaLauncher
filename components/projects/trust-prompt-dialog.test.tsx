import { render, screen, fireEvent } from "@testing-library/react";
import { TrustPromptDialog } from "./trust-prompt-dialog";
import type { ProjectTrustPrompt } from "@/types/projects";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

function prompt(overrides: Partial<ProjectTrustPrompt> = {}): ProjectTrustPrompt {
  return {
    manifestPath: "D:/proj/cognia.toml",
    securityHash: "deadbeef",
    reason: "needs_confirm",
    commands: ["post_install: npm ci"],
    envKeys: ["NODE_ENV"],
    unsetKeys: [],
    templatedKeys: [],
    execKeys: [],
    dotenvFiles: [".env"],
    pathAdditions: ["./bin"],
    ...overrides,
  };
}

describe("TrustPromptDialog", () => {
  it("lists every part of the security surface", () => {
    render(
      <TrustPromptDialog
        open
        onOpenChange={jest.fn()}
        prompt={prompt()}
        onTrust={jest.fn()}
      />,
    );
    expect(screen.getByText("post_install: npm ci")).toBeInTheDocument();
    expect(screen.getByText("NODE_ENV")).toBeInTheDocument();
    expect(screen.getByText(".env")).toBeInTheDocument();
    expect(screen.getByText("./bin")).toBeInTheDocument();
    expect(screen.getByText("D:/proj/cognia.toml")).toBeInTheDocument();
  });

  it("invokes onTrust when the trust action is clicked", () => {
    const onTrust = jest.fn();
    render(
      <TrustPromptDialog
        open
        onOpenChange={jest.fn()}
        prompt={prompt()}
        onTrust={onTrust}
      />,
    );
    fireEvent.click(screen.getByText("projects.trust.trustAction"));
    expect(onTrust).toHaveBeenCalled();
  });

  it("highlights exec/templated/unset variables when present", () => {
    render(
      <TrustPromptDialog
        open
        onOpenChange={jest.fn()}
        prompt={prompt({
          execKeys: ["GIT_SHA"],
          templatedKeys: ["ROOT"],
          unsetKeys: ["LEGACY"],
        })}
        onTrust={jest.fn()}
      />,
    );
    expect(screen.getByText("projects.trust.execWarning")).toBeInTheDocument();
    expect(screen.getByText("GIT_SHA")).toBeInTheDocument();
    expect(screen.getByText("ROOT")).toBeInTheDocument();
    expect(screen.getByText("LEGACY")).toBeInTheDocument();
  });

  it("uses the changed description when the reason is changed", () => {
    render(
      <TrustPromptDialog
        open
        onOpenChange={jest.fn()}
        prompt={prompt({ reason: "changed" })}
        onTrust={jest.fn()}
      />,
    );
    expect(
      screen.getByText("projects.trust.reviewChangedDescription"),
    ).toBeInTheDocument();
  });
});
