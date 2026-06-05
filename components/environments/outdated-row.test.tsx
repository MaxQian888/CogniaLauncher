import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OutdatedRow } from "./outdated-row";
import type { OutdatedReport } from "@/lib/tauri";

const t = (key: string, params?: Record<string, string | number>) =>
  params ? `${key}:${JSON.stringify(params)}` : key;

function report(overrides: Partial<OutdatedReport> = {}): OutdatedReport {
  return {
    envType: "node",
    providerId: "fnm",
    pinnedSpec: "20",
    pinSource: ".nvmrc",
    pinSourcePath: "D:\\proj\\.nvmrc",
    pinSourceType: "local",
    currentResolved: "20.11.1",
    newestMatching: "20.12.2",
    absoluteLatest: "22.2.0",
    isOutdatedMatching: true,
    isOutdatedBump: true,
    ...overrides,
  };
}

describe("OutdatedRow", () => {
  it("renders env type, pinned spec, source and targets", () => {
    render(<OutdatedRow report={report()} onUpgrade={jest.fn()} t={t} />);
    expect(screen.getByText("node")).toBeInTheDocument();
    expect(screen.getByText("20")).toBeInTheDocument();
    expect(screen.getByText(".nvmrc")).toBeInTheDocument();
    expect(screen.getByText("20.11.1")).toBeInTheDocument();
    expect(screen.getByText("20.12.2")).toBeInTheDocument();
  });

  it("fires upgrade with mode=upgrade", async () => {
    const onUpgrade = jest.fn();
    render(<OutdatedRow report={report()} onUpgrade={onUpgrade} t={t} />);
    await userEvent.click(
      screen.getByRole("button", { name: "environments.updates.upgrade" }),
    );
    expect(onUpgrade).toHaveBeenCalledWith(expect.objectContaining({ envType: "node" }), "upgrade");
  });

  it("fires upgrade with mode=bump", async () => {
    const onUpgrade = jest.fn();
    render(<OutdatedRow report={report()} onUpgrade={onUpgrade} t={t} />);
    await userEvent.click(
      screen.getByRole("button", { name: "environments.updates.bump" }),
    );
    expect(onUpgrade).toHaveBeenCalledWith(expect.anything(), "bump");
  });

  it("disables upgrade when not outdated within precision", () => {
    render(
      <OutdatedRow
        report={report({ isOutdatedMatching: false, newestMatching: "20.11.1" })}
        onUpgrade={jest.fn()}
        t={t}
      />,
    );
    expect(
      screen.getByRole("button", { name: "environments.updates.upgrade" }),
    ).toBeDisabled();
  });

  it("disables bump when already at the absolute latest", () => {
    render(
      <OutdatedRow
        report={report({
          isOutdatedBump: false,
          absoluteLatest: "20.11.1",
          currentResolved: "20.11.1",
        })}
        onUpgrade={jest.fn()}
        t={t}
      />,
    );
    expect(
      screen.getByRole("button", { name: "environments.updates.bump" }),
    ).toBeDisabled();
  });

  it("disables both actions while busy", () => {
    render(<OutdatedRow report={report()} onUpgrade={jest.fn()} busy t={t} />);
    expect(
      screen.getByRole("button", { name: "environments.updates.upgrade" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "environments.updates.bump" }),
    ).toBeDisabled();
  });

  it("shows the preview button only when a callback and pin source exist", async () => {
    const onPreview = jest.fn();
    const { rerender } = render(
      <OutdatedRow report={report()} onUpgrade={jest.fn()} onPreview={onPreview} t={t} />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "environments.updates.previewChanges" }),
    );
    expect(onPreview).toHaveBeenCalled();

    rerender(
      <OutdatedRow
        report={report({ pinSource: null, pinSourcePath: null })}
        onUpgrade={jest.fn()}
        onPreview={onPreview}
        t={t}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "environments.updates.previewChanges" }),
    ).not.toBeInTheDocument();
  });

  it("shows not-installed placeholder when the pin is missing", () => {
    render(
      <OutdatedRow
        report={report({ currentResolved: null })}
        onUpgrade={jest.fn()}
        t={t}
      />,
    );
    expect(
      screen.getByText("environments.updates.notInstalled"),
    ).toBeInTheDocument();
  });
});
