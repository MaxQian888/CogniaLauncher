import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectsView } from "./projects-view";
import type { TrackedProject } from "@/types/projects";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

const mockIsTauri = jest.fn(() => true);
jest.mock("@/lib/tauri", () => ({
  isTauri: () => mockIsTauri(),
}));

jest.mock("./project-card", () => ({
  ProjectCard: ({
    project,
    onSelect,
    onRefresh,
    onRemove,
  }: {
    project: TrackedProject;
    onSelect: () => void;
    onRefresh: () => void;
    onRemove: () => void;
  }) => (
    <div data-testid="project-card">
      {project.name}
      <button data-testid={`select-${project.name}`} onClick={onSelect}>
        select
      </button>
      <button data-testid={`refresh-${project.name}`} onClick={onRefresh}>
        refresh
      </button>
      <button data-testid={`remove-${project.name}`} onClick={onRemove}>
        remove
      </button>
    </div>
  ),
}));

jest.mock("./shell-integration-panel", () => ({
  ShellIntegrationPanel: () => <div data-testid="shell-panel" />,
}));

jest.mock("./shell-integration-doctor", () => ({
  ShellIntegrationDoctor: () => <div data-testid="shell-doctor" />,
}));

const mockList = jest.fn();
const mockAdd = jest.fn();
const mockRemove = jest.fn();
const mockRefresh = jest.fn();
const mockSetActiveProject = jest.fn();
let mockProjects: TrackedProject[] = [];
let mockLoading = false;
let mockActivePath: string | null = null;

jest.mock("@/hooks/projects", () => ({
  useProjects: () => ({
    trackedProjects: mockProjects,
    activeProjectPath: mockActivePath,
    loading: mockLoading,
    refreshingPaths: {},
    list: mockList,
    add: mockAdd,
    remove: mockRemove,
    refresh: mockRefresh,
    setActiveProject: mockSetActiveProject,
  }),
}));

function makeProject(path: string, name: string): TrackedProject {
  return {
    path,
    name,
    detected: [],
    activeProfile: null,
    lastAppliedLockHash: null,
    hasManifest: false,
    addedAt: "2026-06-08T00:00:00Z",
    lastSeen: "2026-06-08T00:00:00Z",
  };
}

describe("ProjectsView", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsTauri.mockReturnValue(true);
    mockProjects = [];
    mockLoading = false;
    mockActivePath = null;
  });

  it("renders the desktop-only guard outside tauri", () => {
    mockIsTauri.mockReturnValue(false);
    render(<ProjectsView />);
    expect(screen.getByText("projects.desktopOnly")).toBeInTheDocument();
  });

  it("renders a loading skeleton on first load", () => {
    mockLoading = true;
    render(<ProjectsView />);
    expect(screen.queryByTestId("project-card")).not.toBeInTheDocument();
  });

  it("lists projects on mount", async () => {
    render(<ProjectsView />);
    await waitFor(() => expect(mockList).toHaveBeenCalled());
  });

  it("renders the empty state with no projects", () => {
    render(<ProjectsView />);
    expect(screen.getByText("projects.empty.title")).toBeInTheDocument();
  });

  it("renders project cards", () => {
    mockProjects = [makeProject("D:/a", "a"), makeProject("D:/b", "b")];
    render(<ProjectsView />);
    expect(screen.getAllByTestId("project-card")).toHaveLength(2);
  });

  it("shows the active project indicator", () => {
    mockProjects = [makeProject("D:/a", "a")];
    mockActivePath = "D:/a";
    render(<ProjectsView />);
    expect(
      screen.getByText("projects.card.activeProject"),
    ).toBeInTheDocument();
  });

  it("adds a project from the header button", async () => {
    render(<ProjectsView />);
    await userEvent.click(screen.getAllByText("projects.addProject")[0]);
    expect(mockAdd).toHaveBeenCalled();
  });

  it("adds a project from the empty state button", async () => {
    render(<ProjectsView />);
    // Empty-state add button (second occurrence after the header is hidden).
    const addButtons = screen.getAllByText("projects.addProject");
    await userEvent.click(addButtons[addButtons.length - 1]);
    expect(mockAdd).toHaveBeenCalled();
  });

  it("wires card callbacks to the hook", async () => {
    mockProjects = [makeProject("D:/a", "a")];
    render(<ProjectsView />);
    await userEvent.click(screen.getByTestId("select-a"));
    await userEvent.click(screen.getByTestId("refresh-a"));
    await userEvent.click(screen.getByTestId("remove-a"));
    expect(mockSetActiveProject).toHaveBeenCalledWith("D:/a");
    expect(mockRefresh).toHaveBeenCalledWith("D:/a");
    expect(mockRemove).toHaveBeenCalledWith("D:/a");
  });
});
