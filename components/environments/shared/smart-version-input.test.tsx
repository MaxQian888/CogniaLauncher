import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SmartVersionInput } from "./smart-version-input";

jest.mock("@/lib/tauri", () => ({
  isTauri: jest.fn(() => true),
  envResolveVersion: jest.fn(),
}));

import * as tauri from "@/lib/tauri";
import type { ResolvedVersion } from "@/lib/tauri";

const mockEnvResolveVersion = tauri.envResolveVersion as jest.MockedFunction<
  typeof tauri.envResolveVersion
>;

const t = (key: string, params?: Record<string, string | number>) =>
  params ? `${key}:${JSON.stringify(params)}` : key;

function resolvedValue(overrides: Partial<ResolvedVersion>): ResolvedVersion {
  return {
    input: "20",
    kind: "prefix",
    version: "20.12.2",
    candidates: [],
    isPrerelease: false,
    satisfiable: true,
    message: null,
    ...overrides,
  };
}

describe("SmartVersionInput", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders the input with the provided value", () => {
    render(
      <SmartVersionInput
        envType="node"
        value="20"
        onChange={jest.fn()}
        t={t}
      />,
    );
    expect(screen.getByDisplayValue("20")).toBeInTheDocument();
  });

  it("emits changes as the user types", async () => {
    const onChange = jest.fn();
    render(
      <SmartVersionInput
        envType="node"
        value=""
        onChange={onChange}
        t={t}
      />,
    );
    await userEvent.type(screen.getByRole("textbox"), "2");
    expect(onChange).toHaveBeenCalledWith("2");
  });

  it("shows the resolution preview spec → version", async () => {
    mockEnvResolveVersion.mockResolvedValue(resolvedValue({}));
    render(
      <SmartVersionInput
        envType="node"
        value="20"
        onChange={jest.fn()}
        t={t}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("20.12.2")).toBeInTheDocument();
    });
    expect(screen.getByText("20")).toBeInTheDocument();
  });

  it("shows the candidate count when other matches exist", async () => {
    mockEnvResolveVersion.mockResolvedValue(
      resolvedValue({ candidates: ["20.11.1", "20.10.0"] }),
    );
    render(
      <SmartVersionInput
        envType="node"
        value="20"
        onChange={jest.fn()}
        t={t}
      />,
    );
    await waitFor(() => {
      expect(
        screen.getByText('environments.spec.candidates:{"count":2}'),
      ).toBeInTheDocument();
    });
  });

  it("shows an unsatisfiable message", async () => {
    mockEnvResolveVersion.mockResolvedValue(
      resolvedValue({
        input: "99",
        version: null,
        satisfiable: false,
        message: "No version matching '99' found",
      }),
    );
    render(
      <SmartVersionInput
        envType="node"
        value="99"
        onChange={jest.fn()}
        t={t}
      />,
    );
    await waitFor(() => {
      expect(
        screen.getByText("No version matching '99' found"),
      ).toBeInTheDocument();
    });
  });

  it("hides the preview when input exactly echoes the resolution", async () => {
    mockEnvResolveVersion.mockResolvedValue(
      resolvedValue({ input: "20.12.2", kind: "exact", version: "20.12.2" }),
    );
    render(
      <SmartVersionInput
        envType="node"
        value="20.12.2"
        onChange={jest.fn()}
        t={t}
      />,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    // No arrow preview for exact echoes.
    expect(screen.queryByText("environments.spec.noMatch")).not.toBeInTheDocument();
  });

  it("notifies onResolved with satisfiable resolutions only", async () => {
    const onResolved = jest.fn();
    mockEnvResolveVersion.mockResolvedValue(resolvedValue({}));
    render(
      <SmartVersionInput
        envType="node"
        value="20"
        onChange={jest.fn()}
        onResolved={onResolved}
        t={t}
      />,
    );
    await waitFor(() => {
      expect(onResolved).toHaveBeenCalledWith(
        expect.objectContaining({ version: "20.12.2" }),
      );
    });
  });
});
