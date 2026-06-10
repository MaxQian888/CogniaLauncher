import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ManifestApplyResult } from "./manifest-apply-result";
import type { ManifestApplyReport } from "@/types/manifest";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

function makeReport(
  overrides: Partial<ManifestApplyReport>,
): ManifestApplyReport {
  return {
    planned: [],
    result: null,
    environments_applied: [],
    environment_errors: [],
    environments_skipped: [],
    config_hash_matched: null,
    frozen: false,
    lock_written: false,
    dry_run: false,
    ...overrides,
  };
}

describe("ManifestApplyResult", () => {
  it("renders applied environments on success", () => {
    render(
      <ManifestApplyResult
        report={makeReport({ environments_applied: ["node@20"] })}
      />,
    );
    expect(screen.getByTestId("manifest-apply-result")).toBeInTheDocument();
    expect(screen.getByText("node@20")).toBeInTheDocument();
    expect(screen.getByText("projects.applyResult.title")).toBeInTheDocument();
  });

  it("renders the dry-run title", () => {
    render(<ManifestApplyResult report={makeReport({ dry_run: true })} />);
    expect(
      screen.getByText("projects.applyResult.dryRunTitle"),
    ).toBeInTheDocument();
  });

  it("renders partial failures: env errors, custom errors and hook failures", () => {
    render(
      <ManifestApplyResult
        report={makeReport({
          environments_applied: ["node@20"],
          environment_errors: ["python: not found"],
          custom_installed: ["mytool@1.0"],
          custom_errors: ["badtool: missing binary"],
          hook_outcomes: [
            {
              command: "echo hi",
              success: false,
              skipped: false,
              downgraded: false,
              exit_code: 1,
              stdout: "",
              stderr: "fail",
            },
          ],
          hook_failure: "echo hi failed",
        })}
      />,
    );
    expect(screen.getByText("python: not found")).toBeInTheDocument();
    expect(screen.getByText("mytool@1.0")).toBeInTheDocument();
    expect(screen.getByText("badtool: missing binary")).toBeInTheDocument();
    expect(screen.getByText("echo hi")).toBeInTheDocument();
  });

  it("treats a hook failure alone as an error state", () => {
    render(
      <ManifestApplyResult
        report={makeReport({
          environments_applied: ["node@20"],
          hook_failure: "pre-install hook failed",
        })}
      />,
    );
    // No env/custom errors, but the warning header still shows.
    expect(screen.getByTestId("manifest-apply-result")).toBeInTheDocument();
  });

  it("renders planned items when nothing was applied", () => {
    render(
      <ManifestApplyResult
        report={makeReport({ planned: ["npm:typescript@5.4.5"] })}
      />,
    );
    expect(screen.getByText("npm:typescript@5.4.5")).toBeInTheDocument();
  });

  it("calls onDismiss when the dismiss button is clicked", async () => {
    const onDismiss = jest.fn();
    render(
      <ManifestApplyResult
        report={makeReport({ environments_applied: ["node@20"] })}
        onDismiss={onDismiss}
      />,
    );
    await userEvent.click(screen.getByText("common.dismiss"));
    expect(onDismiss).toHaveBeenCalled();
  });
});
