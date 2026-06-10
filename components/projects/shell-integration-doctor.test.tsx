import { render, screen, waitFor } from "@testing-library/react";
import { ShellIntegrationDoctor } from "./shell-integration-doctor";
import type { ShellIntegrationReport } from "@/types/projects";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

const runDoctor = jest.fn();
jest.mock("@/hooks/projects", () => ({
  useShellIntegration: () => ({ runDoctor }),
}));

const report: ShellIntegrationReport = {
  overall: "warn",
  checks: [
    {
      id: "hook-installed",
      level: "ok",
      title: "Shell hook installed",
      detail: "Installed in: bash",
    },
    {
      id: "project-trust",
      level: "warn",
      title: "Untrusted tracked projects",
      detail: "Untrusted: D:/proj",
    },
  ],
};

describe("ShellIntegrationDoctor", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("runs diagnostics on mount and renders each check", async () => {
    runDoctor.mockResolvedValue(report);
    render(<ShellIntegrationDoctor />);
    await waitFor(() => {
      expect(screen.getByText("Shell hook installed")).toBeInTheDocument();
    });
    expect(screen.getByText("Untrusted tracked projects")).toBeInTheDocument();
    expect(screen.getByText("Untrusted: D:/proj")).toBeInTheDocument();
    expect(runDoctor).toHaveBeenCalled();
  });

  it("shows the running state when no report is available", async () => {
    runDoctor.mockResolvedValue(null);
    render(<ShellIntegrationDoctor />);
    await waitFor(() => expect(runDoctor).toHaveBeenCalled());
    expect(screen.getByText("projects.doctor.empty")).toBeInTheDocument();
  });
});
