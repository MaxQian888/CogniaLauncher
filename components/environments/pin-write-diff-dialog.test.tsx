import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PinWriteDiffDialog } from "./pin-write-diff-dialog";
import type { PinDiff } from "@/lib/tauri";

const t = (key: string) => key;

function diff(overrides: Partial<PinDiff> = {}): PinDiff {
  return {
    path: "D:\\proj\\.nvmrc",
    source: ".nvmrc",
    field: null,
    oldValue: "20.11.1",
    newValue: "20.12.2",
    oldContent: "20.11.1\n",
    newContent: "20.12.2\n",
    created: false,
    unchanged: false,
    ...overrides,
  };
}

describe("PinWriteDiffDialog", () => {
  it("renders the file path, value transition and content panes", () => {
    render(
      <PinWriteDiffDialog
        open
        onOpenChange={jest.fn()}
        diff={diff()}
        t={t}
      />,
    );
    expect(screen.getByText("D:\\proj\\.nvmrc")).toBeInTheDocument();
    // Old/new values appear in both the field summary and the content panes.
    expect(screen.getAllByText("20.11.1").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("20.12.2").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("environments.pin.diffBefore")).toBeInTheDocument();
    expect(screen.getByText("environments.pin.diffAfter")).toBeInTheDocument();
  });

  it("shows the dotted field for structured files", () => {
    render(
      <PinWriteDiffDialog
        open
        onOpenChange={jest.fn()}
        diff={diff({ field: "volta.node" })}
        t={t}
      />,
    );
    expect(screen.getByText("volta.node")).toBeInTheDocument();
  });

  it("marks created files and hides the before pane", () => {
    render(
      <PinWriteDiffDialog
        open
        onOpenChange={jest.fn()}
        diff={diff({ created: true, oldValue: null, oldContent: "" })}
        t={t}
      />,
    );
    expect(screen.getByText("environments.pin.diffCreated")).toBeInTheDocument();
    expect(screen.queryByText("environments.pin.diffBefore")).not.toBeInTheDocument();
    expect(screen.getByText("environments.pin.diffNoPrevious")).toBeInTheDocument();
  });

  it("marks unchanged diffs and hides the confirm button", () => {
    render(
      <PinWriteDiffDialog
        open
        onOpenChange={jest.fn()}
        diff={diff({ unchanged: true })}
        onConfirm={jest.fn()}
        t={t}
      />,
    );
    expect(screen.getByText("environments.pin.diffNoChanges")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "environments.pin.applyWrite" }),
    ).not.toBeInTheDocument();
  });

  it("confirms the write", async () => {
    const onConfirm = jest.fn();
    render(
      <PinWriteDiffDialog
        open
        onOpenChange={jest.fn()}
        diff={diff()}
        onConfirm={onConfirm}
        t={t}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "environments.pin.applyWrite" }),
    );
    expect(onConfirm).toHaveBeenCalled();
  });

  it("closes via the close button", async () => {
    const onOpenChange = jest.fn();
    render(
      <PinWriteDiffDialog open onOpenChange={onOpenChange} diff={diff()} t={t} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "common.close" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
