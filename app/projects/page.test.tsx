import { render, screen } from "@testing-library/react";
import ProjectsPage from "./page";

jest.mock("@/components/projects", () => ({
  ProjectsView: () => <div data-testid="projects-view" />,
}));

describe("ProjectsPage", () => {
  it("renders the ProjectsView", () => {
    render(<ProjectsPage />);
    expect(screen.getByTestId("projects-view")).toBeInTheDocument();
  });
});
