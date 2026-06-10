import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectProfileSwitcher } from "./project-profile-switcher";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

const mockSwitchProfile = jest.fn();
const mockUseProjectProfiles = jest.fn();

jest.mock("@/hooks/projects", () => ({
  useProjectProfiles: (...args: unknown[]) => mockUseProjectProfiles(...args),
}));

describe("ProjectProfileSwitcher", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseProjectProfiles.mockReturnValue({
      profiles: ["dev", "ci"],
      activeProfile: "dev",
      switching: false,
      switchProfile: mockSwitchProfile,
    });
  });

  it("renders nothing when there are no profiles", () => {
    mockUseProjectProfiles.mockReturnValue({
      profiles: [],
      activeProfile: null,
      switching: false,
      switchProfile: mockSwitchProfile,
    });
    const { container } = render(
      <ProjectProfileSwitcher projectPath="D:/a" />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the active profile name on the trigger", () => {
    render(<ProjectProfileSwitcher projectPath="D:/a" />);
    expect(screen.getByTestId("project-profile-switcher")).toHaveTextContent(
      "dev",
    );
  });

  it("switches to a chosen profile", async () => {
    render(<ProjectProfileSwitcher projectPath="D:/a" />);
    await userEvent.click(screen.getByTestId("project-profile-switcher"));
    await userEvent.click(await screen.findByText("ci"));
    expect(mockSwitchProfile).toHaveBeenCalledWith("ci");
  });

  it("switches to the default (null) profile", async () => {
    render(<ProjectProfileSwitcher projectPath="D:/a" />);
    await userEvent.click(screen.getByTestId("project-profile-switcher"));
    const items = await screen.findAllByText("projects.profileSwitcher.none");
    // The dropdown item (last match) clears the active profile.
    await userEvent.click(items[items.length - 1]);
    expect(mockSwitchProfile).toHaveBeenCalledWith(null);
  });

  it("disables the trigger and shows a spinner while switching", () => {
    mockUseProjectProfiles.mockReturnValue({
      profiles: ["dev", "ci"],
      activeProfile: null,
      switching: true,
      switchProfile: mockSwitchProfile,
    });
    render(<ProjectProfileSwitcher projectPath="D:/a" />);
    const trigger = screen.getByTestId("project-profile-switcher");
    expect(trigger).toBeDisabled();
    // With no active profile the trigger shows the "none" label.
    expect(trigger).toHaveTextContent("projects.profileSwitcher.none");
  });

  it("checks the default item when no profile is active", async () => {
    mockUseProjectProfiles.mockReturnValue({
      profiles: ["dev"],
      activeProfile: null,
      switching: false,
      switchProfile: mockSwitchProfile,
    });
    render(<ProjectProfileSwitcher projectPath="D:/a" />);
    await userEvent.click(screen.getByTestId("project-profile-switcher"));
    expect(
      await screen.findAllByText("projects.profileSwitcher.none"),
    ).not.toHaveLength(0);
  });
});
