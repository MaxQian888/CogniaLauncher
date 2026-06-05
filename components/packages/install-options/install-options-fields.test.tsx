import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { InstallOptionsFields } from "./install-options-fields";
import type { PackageInstallOptions } from "@/types/tauri";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

function Harness({
  initial = {},
  showOverridesSwitch = false,
  onChangeSpy,
}: {
  initial?: PackageInstallOptions;
  showOverridesSwitch?: boolean;
  onChangeSpy?: (value: PackageInstallOptions) => void;
}) {
  const [value, setValue] = useState<PackageInstallOptions>(initial);
  return (
    <InstallOptionsFields
      value={value}
      onChange={(next) => {
        setValue(next);
        onChangeSpy?.(next);
      }}
      showOverridesSwitch={showOverridesSwitch}
    />
  );
}

describe("InstallOptionsFields", () => {
  it("parses custom args as space-separated tokens", async () => {
    const user = userEvent.setup();
    const spy = jest.fn();
    render(<Harness onChangeSpy={spy} />);

    await user.type(
      screen.getByLabelText("packages.installOptionsArgsInstall"),
      "--legacy-peer-deps --no-fund",
    );

    const last = spy.mock.calls.at(-1)?.[0] as PackageInstallOptions;
    expect(last.custom_args_install).toEqual([
      "--legacy-peer-deps",
      "--no-fund",
    ]);
  });

  it("toggles boolean flags to true and back to inherit (null)", async () => {
    const user = userEvent.setup();
    const spy = jest.fn();
    render(<Harness onChangeSpy={spy} />);

    const prerelease = screen.getByLabelText(
      "packages.installOptionsPrerelease",
    );
    await user.click(prerelease);
    expect(
      (spy.mock.calls.at(-1)?.[0] as PackageInstallOptions).prerelease,
    ).toBe(true);

    await user.click(prerelease);
    expect(
      (spy.mock.calls.at(-1)?.[0] as PackageInstallOptions).prerelease,
    ).toBeNull();
  });

  it("shows the overrides switch only on the package layer", () => {
    const { rerender } = render(<Harness />);
    expect(
      screen.queryByLabelText("packages.installOptionsOverridesDefaults"),
    ).not.toBeInTheDocument();

    rerender(<Harness showOverridesSwitch />);
    expect(
      screen.getByLabelText("packages.installOptionsOverridesDefaults"),
    ).toBeInTheDocument();
  });

  it("prefills existing values", () => {
    render(
      <Harness
        initial={{
          version_preference: "5.4.5",
          custom_args_install: ["--save-exact"],
          prerelease: true,
        }}
      />,
    );
    expect(
      screen.getByLabelText("packages.installOptionsVersionPreference"),
    ).toHaveValue("5.4.5");
    expect(
      screen.getByLabelText("packages.installOptionsArgsInstall"),
    ).toHaveValue("--save-exact");
  });
});
