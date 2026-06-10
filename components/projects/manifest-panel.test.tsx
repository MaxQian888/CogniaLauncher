import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ManifestPanel } from "./manifest-panel";
import type {
  ManifestApplyReport,
  ManifestDocument,
} from "@/types/manifest";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock("@/components/packages/manifest/manifest-trust-dialog", () => ({
  ManifestTrustDialog: ({
    prompt,
    onConfirm,
    onCancel,
  }: {
    prompt: unknown | null;
    onConfirm: () => void;
    onCancel: () => void;
  }) =>
    prompt ? (
      <div>
        <button data-testid="trust-confirm" onClick={onConfirm}>
          trust
        </button>
        <button data-testid="trust-cancel" onClick={onCancel}>
          cancel
        </button>
      </div>
    ) : null,
}));

const doc: ManifestDocument = {
  manifest_version: 1,
  project: {},
  environments: {
    node: "20",
    python: { version: "3.12", provider: "pyenv" },
  },
  packages: [],
};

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

describe("ManifestPanel", () => {
  it("renders the environments table", () => {
    render(<ManifestPanel manifest={doc} onApply={jest.fn()} />);
    expect(screen.getByTestId("manifest-panel")).toBeInTheDocument();
    expect(screen.getByText("node")).toBeInTheDocument();
    expect(screen.getByText("20")).toBeInTheDocument();
    expect(screen.getByText("python")).toBeInTheDocument();
    expect(screen.getByText("pyenv")).toBeInTheDocument();
  });

  it("renders an empty state when there are no environments", () => {
    render(
      <ManifestPanel
        manifest={{ ...doc, environments: {} }}
        onApply={jest.fn()}
      />,
    );
    expect(screen.getByText("projects.manifest.empty")).toBeInTheDocument();
  });

  it("applies and renders the apply result", async () => {
    const onApply = jest
      .fn()
      .mockResolvedValue(makeReport({ environments_applied: ["node@20"] }));
    render(<ManifestPanel manifest={doc} onApply={onApply} />);
    await userEvent.click(screen.getByText("projects.apply"));
    await waitFor(() =>
      expect(screen.getByTestId("manifest-apply-result")).toBeInTheDocument(),
    );
    expect(onApply).toHaveBeenCalled();
  });

  it("shows the trust dialog when trust is required, then re-applies on confirm", async () => {
    const onApply = jest
      .fn()
      .mockResolvedValueOnce(
        makeReport({
          trust_required: {
            manifest_path: "D:/a/cognia.toml",
            hooks_hash: "abc",
            commands: ["echo hi"],
            reason: "untrusted",
          },
        }),
      )
      .mockResolvedValueOnce(makeReport({ environments_applied: ["node@20"] }));

    render(<ManifestPanel manifest={doc} onApply={onApply} />);
    await userEvent.click(screen.getByText("projects.apply"));
    const confirm = await screen.findByTestId("trust-confirm");
    await userEvent.click(confirm);
    await waitFor(() =>
      expect(screen.getByTestId("manifest-apply-result")).toBeInTheDocument(),
    );
    expect(onApply).toHaveBeenCalledTimes(2);
  });

  it("dismisses the trust dialog without re-applying on cancel", async () => {
    const onApply = jest.fn().mockResolvedValue(
      makeReport({
        trust_required: {
          manifest_path: "D:/a/cognia.toml",
          hooks_hash: "abc",
          commands: ["echo hi"],
          reason: "untrusted",
        },
      }),
    );
    render(<ManifestPanel manifest={doc} onApply={onApply} />);
    await userEvent.click(screen.getByText("projects.apply"));
    await userEvent.click(await screen.findByTestId("trust-cancel"));
    await waitFor(() =>
      expect(screen.queryByTestId("trust-cancel")).not.toBeInTheDocument(),
    );
    expect(onApply).toHaveBeenCalledTimes(1);
  });
});
