import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ManifestWorkspaceDialog } from "./manifest-workspace-dialog";

const mockManifestPaths = jest.fn();
const mockManifestDump = jest.fn();
const mockManifestCheck = jest.fn();
const mockManifestApply = jest.fn();
const mockManifestCleanup = jest.fn();
const mockManifestUpdate = jest.fn();
const mockManifestLockRead = jest.fn();
const mockManifestListProfiles = jest.fn();
const mockManifestTrustStatus = jest.fn();
const mockManifestTrustGrant = jest.fn();
const mockManifestTrustRevoke = jest.fn();

jest.mock("@/lib/tauri", () => ({
  manifestPaths: (...args: unknown[]) => mockManifestPaths(...args),
  manifestDump: (...args: unknown[]) => mockManifestDump(...args),
  manifestCheck: (...args: unknown[]) => mockManifestCheck(...args),
  manifestApply: (...args: unknown[]) => mockManifestApply(...args),
  manifestCleanup: (...args: unknown[]) => mockManifestCleanup(...args),
  manifestUpdate: (...args: unknown[]) => mockManifestUpdate(...args),
  manifestLockRead: (...args: unknown[]) => mockManifestLockRead(...args),
  manifestListProfiles: (...args: unknown[]) => mockManifestListProfiles(...args),
  manifestTrustStatus: (...args: unknown[]) => mockManifestTrustStatus(...args),
  manifestTrustGrant: (...args: unknown[]) => mockManifestTrustGrant(...args),
  manifestTrustRevoke: (...args: unknown[]) => mockManifestTrustRevoke(...args),
}));

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

jest.mock("sonner", () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

const samplePaths = {
  manifest_path: "D:/state/cognia.global.toml",
  lock_path: "D:/state/cognia.global.lock",
  manifest_exists: true,
  lock_exists: true,
};

describe("ManifestWorkspaceDialog", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockManifestPaths.mockResolvedValue(samplePaths);
    mockManifestListProfiles.mockResolvedValue([]);
  });

  it("opens from the trigger and resolves scope paths", async () => {
    const user = userEvent.setup();
    render(<ManifestWorkspaceDialog />);

    await user.click(screen.getByTestId("manifest-workspace-trigger"));
    await waitFor(() => {
      expect(screen.getByTestId("manifest-workspace-dialog")).toBeInTheDocument();
    });
    expect(mockManifestPaths).toHaveBeenCalledWith({ kind: "global" });
    expect(screen.getByText(/cognia\.global\.toml/)).toBeInTheDocument();
  });

  it("runs a check and renders the status table", async () => {
    mockManifestCheck.mockResolvedValue({
      entries: [
        {
          name: "typescript",
          provider: "npm",
          required_version: "5.4.5",
          installed_version: null,
          locked_version: null,
          status: "missing",
          optional: false,
        },
        {
          name: "ripgrep",
          provider: "cargo",
          required_version: null,
          installed_version: "14.1.0",
          locked_version: null,
          status: "satisfied",
          optional: false,
        },
      ],
      satisfied: 1,
      missing: 1,
      outdated: 0,
      extraneous: 0,
      incompatible: 0,
      drift: true,
    });

    const user = userEvent.setup();
    render(<ManifestWorkspaceDialog />);
    await user.click(screen.getByTestId("manifest-workspace-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("manifest-check")).toBeEnabled();
    });
    await user.click(screen.getByTestId("manifest-check"));

    await waitFor(() => {
      expect(screen.getByText("typescript")).toBeInTheDocument();
    });
    expect(screen.getByText("ripgrep")).toBeInTheDocument();
    expect(
      screen.getByText("packages.manifest.status.missing"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("packages.manifest.status.satisfied"),
    ).toBeInTheDocument();
  });

  it("cleanup force stays disabled until a preview lists candidates", async () => {
    mockManifestCleanup.mockResolvedValue({
      candidates: [{ name: "stray", version: "1.0.0", provider: "npm" }],
      removed: [],
      errors: [],
      dry_run: true,
    });

    const user = userEvent.setup();
    render(<ManifestWorkspaceDialog />);
    await user.click(screen.getByTestId("manifest-workspace-trigger"));
    await user.click(screen.getByRole("tab", { name: /tabCleanup/ }));

    const forceButton = screen.getByTestId("manifest-cleanup-force");
    expect(forceButton).toBeDisabled();

    await user.click(screen.getByTestId("manifest-cleanup-dry"));
    await waitFor(() => {
      expect(screen.getByText("stray")).toBeInTheDocument();
    });
    expect(forceButton).toBeEnabled();
    expect(mockManifestCleanup).toHaveBeenCalledWith(
      { kind: "global" },
      { force: false },
    );
  });

  it("shows the profile selector only when the manifest declares profiles", async () => {
    const user = userEvent.setup();

    // No profiles -> no selector.
    const { unmount } = render(<ManifestWorkspaceDialog />);
    await user.click(screen.getByTestId("manifest-workspace-trigger"));
    await waitFor(() => {
      expect(screen.getByTestId("manifest-workspace-dialog")).toBeInTheDocument();
    });
    expect(
      screen.queryByTestId("manifest-profile-select"),
    ).not.toBeInTheDocument();
    unmount();

    // Declared profiles -> selector appears.
    mockManifestListProfiles.mockResolvedValue(["ci", "dev"]);
    render(<ManifestWorkspaceDialog />);
    await user.click(screen.getByTestId("manifest-workspace-trigger"));
    await waitFor(() => {
      expect(screen.getByTestId("manifest-profile-select")).toBeInTheDocument();
    });
  });

  it("forwards the frozen toggle to apply and renders drift + verification failures", async () => {
    mockManifestApply.mockResolvedValue({
      planned: [],
      result: null,
      environments_applied: [],
      environment_errors: [],
      environments_skipped: [],
      hook_outcomes: [],
      hook_failure: null,
      config_hash_matched: false,
      verifications: [
        {
          name: "typescript",
          provider: "npm",
          expected_version: "5.4.5",
          actual_version: "5.5.0",
          expected_sha256: null,
          actual_sha256: null,
          kind: "version_pinned",
          ok: false,
          reason: "locked 5.4.5 but provider realized 5.5.0",
        },
      ],
      frozen: true,
      lock_written: false,
      dry_run: false,
    });

    const user = userEvent.setup();
    render(<ManifestWorkspaceDialog />);
    await user.click(screen.getByTestId("manifest-workspace-trigger"));
    await user.click(screen.getByRole("tab", { name: /tabApply/ }));
    await waitFor(() => {
      expect(screen.getByTestId("manifest-apply")).toBeEnabled();
    });

    await user.click(screen.getByTestId("manifest-frozen"));
    await user.click(screen.getByTestId("manifest-apply"));

    await waitFor(() => {
      expect(mockManifestApply).toHaveBeenCalledWith(
        { kind: "global" },
        expect.objectContaining({ frozen: true, update: false }),
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId("manifest-apply-drift")).toBeInTheDocument();
    });
    expect(
      screen.getByTestId("manifest-verification-failure"),
    ).toBeInTheDocument();
  });

  it("renders the drift banner on check reports with a hash mismatch", async () => {
    mockManifestCheck.mockResolvedValue({
      entries: [],
      satisfied: 0,
      missing: 0,
      outdated: 0,
      extraneous: 0,
      incompatible: 0,
      drift: false,
      config_hash_matched: false,
    });

    const user = userEvent.setup();
    render(<ManifestWorkspaceDialog />);
    await user.click(screen.getByTestId("manifest-workspace-trigger"));
    await waitFor(() => {
      expect(screen.getByTestId("manifest-check")).toBeEnabled();
    });
    await user.click(screen.getByTestId("manifest-check"));

    await waitFor(() => {
      expect(screen.getByTestId("manifest-check-drift")).toBeInTheDocument();
    });
  });

  it("interrupts apply with the trust dialog and re-applies after a grant", async () => {
    const trustPrompt = {
      manifest_path: "D:/proj/cognia.toml",
      hooks_hash: "hash123",
      commands: ["post_install: npm ci"],
      reason: "untrusted",
    };
    const successReport = {
      planned: [],
      result: null,
      environments_applied: [],
      environment_errors: [],
      environments_skipped: [],
      hook_outcomes: [],
      hook_failure: null,
      lock_written: false,
      dry_run: false,
    };
    // First apply: interrupted by the trust gate. Second: succeeds.
    mockManifestApply
      .mockResolvedValueOnce({ ...successReport, trust_required: trustPrompt })
      .mockResolvedValueOnce(successReport);
    mockManifestTrustGrant.mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(<ManifestWorkspaceDialog />);
    await user.click(screen.getByTestId("manifest-workspace-trigger"));
    await user.click(screen.getByRole("tab", { name: /tabApply/ }));
    await waitFor(() => {
      expect(screen.getByTestId("manifest-apply")).toBeEnabled();
    });
    await user.click(screen.getByTestId("manifest-apply"));

    // Trust dialog lists the hook commands.
    await waitFor(() => {
      expect(screen.getByTestId("manifest-trust-dialog")).toBeInTheDocument();
    });
    expect(screen.getByText("post_install: npm ci")).toBeInTheDocument();

    // Confirming grants trust and re-runs the interrupted apply.
    await user.click(screen.getByTestId("manifest-trust-confirm"));
    await waitFor(() => {
      expect(mockManifestTrustGrant).toHaveBeenCalledWith(
        { kind: "global" },
        "hash123",
      );
    });
    await waitFor(() => {
      expect(mockManifestApply).toHaveBeenCalledTimes(2);
    });
    expect(
      screen.queryByTestId("manifest-trust-dialog"),
    ).not.toBeInTheDocument();
  });

  it("cancelling the trust dialog does not grant or re-apply", async () => {
    mockManifestApply.mockResolvedValue({
      planned: [],
      result: null,
      environments_applied: [],
      environment_errors: [],
      environments_skipped: [],
      trust_required: {
        manifest_path: "D:/proj/cognia.toml",
        hooks_hash: "hash123",
        commands: ["post_install: npm ci"],
        reason: "changed",
      },
      hook_outcomes: [],
      hook_failure: null,
      lock_written: false,
      dry_run: false,
    });

    const user = userEvent.setup();
    render(<ManifestWorkspaceDialog />);
    await user.click(screen.getByTestId("manifest-workspace-trigger"));
    await user.click(screen.getByRole("tab", { name: /tabApply/ }));
    await waitFor(() => {
      expect(screen.getByTestId("manifest-apply")).toBeEnabled();
    });
    await user.click(screen.getByTestId("manifest-apply"));

    await waitFor(() => {
      expect(screen.getByTestId("manifest-trust-dialog")).toBeInTheDocument();
    });
    await user.click(screen.getByTestId("manifest-trust-cancel"));

    expect(mockManifestTrustGrant).not.toHaveBeenCalled();
    expect(mockManifestApply).toHaveBeenCalledTimes(1);
  });

  it("renders lock entries with checksum provenance badges", async () => {
    mockManifestLockRead.mockResolvedValue({
      lockfile_version: 1,
      generated_at: "2026-06-06T00:00:00Z",
      generated_by: "CogniaLauncher/0.1.0",
      environments: {},
      packages: [
        {
          name: "typescript",
          version: "5.4.5",
          provider: "npm",
          checksum: { sha256: "abc" },
          checksum_source: "api",
          resolved_at: "2026-06-06T00:00:00Z",
        },
        {
          name: "stray",
          version: "1.0.0",
          provider: "winget",
          checksum: null,
          resolved_at: "2026-06-06T00:00:00Z",
        },
      ],
    });

    const user = userEvent.setup();
    render(<ManifestWorkspaceDialog />);
    await user.click(screen.getByTestId("manifest-workspace-trigger"));
    await user.click(screen.getByRole("tab", { name: /tabLock/ }));
    await user.click(screen.getByTestId("manifest-lock-read"));

    await waitFor(() => {
      expect(screen.getByText("typescript")).toBeInTheDocument();
    });
    // Verified checksum shows its source; absent checksum is stated honestly.
    expect(screen.getByText("api")).toBeInTheDocument();
    expect(screen.getByText("packages.manifest.noChecksum")).toBeInTheDocument();
  });
});
