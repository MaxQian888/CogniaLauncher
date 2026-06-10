import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectCard } from "./project-card";
import type { TrackedProject } from "@/types/projects";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

jest.mock("@/components/provider-management/provider-icon", () => ({
  LanguageIcon: () => <span data-testid="lang-icon" />,
}));

jest.mock("./project-profile-switcher", () => ({
  ProjectProfileSwitcher: () => <div data-testid="profile-switcher" />,
}));

jest.mock("./trust-badge", () => ({
  TrustBadge: () => <div data-testid="trust-badge" />,
}));

const mockApply = jest.fn();
const mockSyncLocalPins = jest.fn();
jest.mock("@/hooks/projects", () => ({
  useProjectManifest: () => ({
    drift: null,
    manifestDoc: null,
    apply: mockApply,
    syncLocalPins: mockSyncLocalPins,
  }),
}));

function makeProject(overrides: Partial<TrackedProject> = {}): TrackedProject {
  return {
    path: "D:/a",
    name: "my-project",
    detected: [
      { envType: "node", version: "20", source: ".nvmrc", sourceType: "local" },
    ],
    activeProfile: null,
    lastAppliedLockHash: null,
    hasManifest: true,
    addedAt: "2026-06-08T00:00:00Z",
    lastSeen: "2026-06-08T00:00:00Z",
    ...overrides,
  };
}

describe("ProjectCard", () => {
  const baseProps = {
    isActive: false,
    isRefreshing: false,
    onSelect: jest.fn(),
    onRefresh: jest.fn(),
    onRemove: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockApply.mockResolvedValue(null);
    mockSyncLocalPins.mockResolvedValue(null);
  });

  it("renders name, path and detected chips", () => {
    render(<ProjectCard project={makeProject()} {...baseProps} />);
    expect(screen.getByText("my-project")).toBeInTheDocument();
    expect(screen.getByText("D:/a")).toBeInTheDocument();
    expect(screen.getByText("node@20")).toBeInTheDocument();
  });

  it("marks the card active", () => {
    render(<ProjectCard project={makeProject()} {...baseProps} isActive />);
    expect(screen.getByTestId("project-card")).toHaveAttribute(
      "data-active",
      "true",
    );
  });

  it("selects the project when the header is clicked", async () => {
    const onSelect = jest.fn();
    render(
      <ProjectCard project={makeProject()} {...baseProps} onSelect={onSelect} />,
    );
    await userEvent.click(screen.getByTestId("project-card-select"));
    expect(onSelect).toHaveBeenCalled();
  });

  it("applies the manifest", async () => {
    render(<ProjectCard project={makeProject()} {...baseProps} />);
    await userEvent.click(screen.getByText("projects.apply"));
    await waitFor(() => expect(mockApply).toHaveBeenCalled());
  });

  it("disables apply when there is no manifest", () => {
    render(
      <ProjectCard
        project={makeProject({ hasManifest: false })}
        {...baseProps}
      />,
    );
    expect(screen.getByText("projects.apply").closest("button")).toBeDisabled();
  });

  it("refreshes the project", async () => {
    const onRefresh = jest.fn();
    render(
      <ProjectCard
        project={makeProject()}
        {...baseProps}
        onRefresh={onRefresh}
      />,
    );
    await userEvent.click(screen.getByText("projects.refresh"));
    expect(onRefresh).toHaveBeenCalled();
  });

  it("syncs local pins from the overflow menu", async () => {
    render(<ProjectCard project={makeProject()} {...baseProps} />);
    await userEvent.click(
      screen.getByLabelText("projects.card.moreActions"),
    );
    await userEvent.click(await screen.findByText("projects.syncLocalPins"));
    await waitFor(() => expect(mockSyncLocalPins).toHaveBeenCalled());
  });

  it("opens the manifest details dialog", async () => {
    render(<ProjectCard project={makeProject()} {...baseProps} />);
    expect(screen.queryByTestId("manifest-panel")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId("project-card-details"));
    expect(await screen.findByTestId("manifest-panel")).toBeInTheDocument();
  });

  it("removes the project after confirming", async () => {
    const onRemove = jest.fn();
    render(
      <ProjectCard project={makeProject()} {...baseProps} onRemove={onRemove} />,
    );
    await userEvent.click(
      screen.getByLabelText("projects.card.moreActions"),
    );
    await userEvent.click(await screen.findByText("projects.removeProject"));
    // Confirm dialog action.
    const confirmButtons = await screen.findAllByText(
      "projects.removeProject",
    );
    await userEvent.click(confirmButtons[confirmButtons.length - 1]);
    expect(onRemove).toHaveBeenCalled();
  });
});
