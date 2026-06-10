import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ShellIntegrationPanel } from "./shell-integration-panel";
import type { HookInstallStatus } from "@/types/projects";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock("sonner", () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

const mockWriteClipboard = jest.fn();
jest.mock("@/lib/clipboard", () => ({
  writeClipboard: (...args: unknown[]) => mockWriteClipboard(...args),
}));

const mockDetect = jest.fn();
const mockInstall = jest.fn();
const mockUninstall = jest.fn();
const mockGenerate = jest.fn();
const mockDismiss = jest.fn();
let mockShellStatus: HookInstallStatus[] | null = null;
let mockDismissed = false;

jest.mock("@/hooks/projects", () => ({
  useShellIntegration: () => ({
    shellStatus: mockShellStatus,
    dismissed: mockDismissed,
    detect: mockDetect,
    install: mockInstall,
    uninstall: mockUninstall,
    generate: mockGenerate,
    dismiss: mockDismiss,
  }),
}));

function status(
  shell: string,
  installed: boolean,
  supported = true,
  note: string | null = null,
): HookInstallStatus {
  return { shell, configPath: null, installed, supported, note };
}

describe("ShellIntegrationPanel", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockShellStatus = null;
    mockDismissed = false;
  });

  it("detects shells on mount", async () => {
    render(<ShellIntegrationPanel />);
    await waitFor(() => expect(mockDetect).toHaveBeenCalled());
  });

  it("renders nothing when dismissed", () => {
    mockDismissed = true;
    const { container } = render(<ShellIntegrationPanel />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders the cmd-unsupported note for unsupported shells", () => {
    mockShellStatus = [status("cmd", false, false, "no hooks for cmd")];
    render(<ShellIntegrationPanel />);
    expect(screen.getByTestId("shell-row-cmd")).toHaveTextContent(
      "no hooks for cmd",
    );
  });

  it("installs an uninstalled shell", async () => {
    mockShellStatus = [status("bash", false)];
    render(<ShellIntegrationPanel />);
    await userEvent.click(screen.getByText("projects.shellIntegration.install"));
    expect(mockInstall).toHaveBeenCalledWith("bash");
  });

  it("uninstalls an installed shell", async () => {
    mockShellStatus = [status("zsh", true)];
    render(<ShellIntegrationPanel />);
    await userEvent.click(
      screen.getByText("projects.shellIntegration.uninstall"),
    );
    expect(mockUninstall).toHaveBeenCalledWith("zsh");
  });

  it("copies a generated snippet", async () => {
    mockShellStatus = [status("bash", false)];
    mockGenerate.mockResolvedValue({
      shell: "bash",
      snippet: "eval ...",
      markerBegin: "# >>>",
      markerEnd: "# <<<",
    });
    mockWriteClipboard.mockResolvedValue(undefined);
    render(<ShellIntegrationPanel />);
    await userEvent.click(
      screen.getByText("projects.shellIntegration.copySnippet"),
    );
    await waitFor(() =>
      expect(mockWriteClipboard).toHaveBeenCalledWith("eval ..."),
    );
  });

  it("toasts on clipboard copy failure", async () => {
    mockShellStatus = [status("bash", false)];
    mockGenerate.mockResolvedValue({
      shell: "bash",
      snippet: "eval ...",
      markerBegin: "# >>>",
      markerEnd: "# <<<",
    });
    mockWriteClipboard.mockRejectedValue(new Error("denied"));
    const { toast } = jest.requireMock("sonner");
    render(<ShellIntegrationPanel />);
    await userEvent.click(
      screen.getByText("projects.shellIntegration.copySnippet"),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });

  it("does not copy when generation yields nothing", async () => {
    mockShellStatus = [status("bash", false)];
    mockGenerate.mockResolvedValue(null);
    render(<ShellIntegrationPanel />);
    await userEvent.click(
      screen.getByText("projects.shellIntegration.copySnippet"),
    );
    await waitFor(() => expect(mockGenerate).toHaveBeenCalled());
    expect(mockWriteClipboard).not.toHaveBeenCalled();
  });

  it("dismisses the panel", async () => {
    mockShellStatus = [];
    render(<ShellIntegrationPanel />);
    await userEvent.click(
      screen.getByLabelText("projects.shellIntegration.dismiss"),
    );
    expect(mockDismiss).toHaveBeenCalled();
  });
});
