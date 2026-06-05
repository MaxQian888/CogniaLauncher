import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PinDialog, isValidGatingPattern } from "./pin-dialog";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

describe("isValidGatingPattern", () => {
  it("accepts wildcard version patterns", () => {
    expect(isValidGatingPattern("1.2.*")).toBe(true);
    expect(isValidGatingPattern("1.*")).toBe(true);
    expect(isValidGatingPattern("1.2.3")).toBe(true);
    expect(isValidGatingPattern("1.x")).toBe(true);
  });

  it("rejects malformed patterns", () => {
    expect(isValidGatingPattern("")).toBe(false);
    expect(isValidGatingPattern("1..2")).toBe(false);
    expect(isValidGatingPattern("a.b")).toBe(false);
    expect(isValidGatingPattern("1.2-beta")).toBe(false);
  });
});

describe("PinDialog", () => {
  const baseProps = {
    open: true,
    onOpenChange: jest.fn(),
    packageName: "typescript",
    provider: "npm",
    onSubmit: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders the three pin kinds", () => {
    render(<PinDialog {...baseProps} />);
    expect(screen.getByText("packages.pinKind.pinning")).toBeInTheDocument();
    expect(screen.getByText("packages.pinKind.blocking")).toBeInTheDocument();
    expect(screen.getByText("packages.pinKind.gating")).toBeInTheDocument();
  });

  it("submits a provider-scoped soft pin by default", async () => {
    const user = userEvent.setup();
    render(<PinDialog {...baseProps} />);

    await user.click(screen.getByTestId("pin-submit-button"));

    await waitFor(() => {
      expect(baseProps.onSubmit).toHaveBeenCalledWith({
        name: "npm:typescript",
        kind: "pinning",
        gatedVersionPattern: undefined,
        note: undefined,
      });
    });
  });

  it("requires a valid pattern before a gating pin can be submitted", async () => {
    const user = userEvent.setup();
    render(<PinDialog {...baseProps} />);

    await user.click(screen.getByLabelText(/packages\.pinKind\.gating/));
    const submit = screen.getByTestId("pin-submit-button");
    expect(submit).toBeDisabled();

    await user.type(screen.getByTestId("gating-pattern-input"), "1.2.*");
    expect(submit).toBeEnabled();

    await user.click(submit);
    await waitFor(() => {
      expect(baseProps.onSubmit).toHaveBeenCalledWith({
        name: "npm:typescript",
        kind: "gating",
        gatedVersionPattern: "1.2.*",
        note: undefined,
      });
    });
  });

  it("shows the remove action only when an existing pin is provided", () => {
    const { rerender } = render(<PinDialog {...baseProps} />);
    expect(screen.queryByTestId("pin-remove-button")).not.toBeInTheDocument();

    rerender(
      <PinDialog {...baseProps} initialKind="blocking" onRemove={jest.fn()} />,
    );
    expect(screen.getByTestId("pin-remove-button")).toBeInTheDocument();
  });
});
