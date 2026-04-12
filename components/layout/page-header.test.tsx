import { render, screen } from "@testing-library/react";
import { PageHeader } from "./page-header";

describe("PageHeader", () => {
  it("renders title, description, meta and actions", () => {
    render(
      <PageHeader
        title="Dashboard"
        description="Overview"
        meta={<span data-testid="header-meta">Balanced Workbench · 7d</span>}
        actions={<button type="button">Refresh</button>}
      />,
    );

    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(screen.getByTestId("header-meta")).toBeInTheDocument();

    const toolbar = screen.getByRole("toolbar", { name: "page-header-actions" });
    expect(toolbar).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
  });

  it("omits optional containers when not provided", () => {
    render(<PageHeader title="Dashboard" />);

    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.queryByText("Overview")).not.toBeInTheDocument();
    expect(screen.queryByTestId("header-meta")).not.toBeInTheDocument();
    expect(screen.queryByRole("toolbar", { name: "page-header-actions" })).not.toBeInTheDocument();
  });

  it("applies custom className to the root container", () => {
    const { container } = render(
      <PageHeader title="Dashboard" className="page-header-custom" />,
    );

    expect(container.firstElementChild).toHaveClass("page-header-custom");
  });

  it("supports react nodes as title content", () => {
    render(
      <PageHeader
        title={
          <span data-testid="custom-title">
            <strong>Workbench</strong> Header
          </span>
        }
      />,
    );

    expect(screen.getByTestId("custom-title")).toBeInTheDocument();
    expect(screen.getByText("Workbench")).toBeInTheDocument();
  });
});
