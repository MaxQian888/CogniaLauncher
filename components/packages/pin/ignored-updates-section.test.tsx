import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IgnoredUpdatesSection } from "./ignored-updates-section";
import type { IgnoredUpdate } from "@/types/tauri";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

const entries: IgnoredUpdate[] = [
  {
    provider: "npm",
    package: "left-pad",
    ignored_version: "2.0.0",
    created_at: "2026-06-05T00:00:00Z",
  },
  {
    provider: "",
    package: "moment",
    ignored_version: "*",
    created_at: "2026-06-05T00:00:00Z",
  },
];

describe("IgnoredUpdatesSection", () => {
  it("renders nothing when the list is empty", () => {
    const { container } = render(
      <IgnoredUpdatesSection ignoredUpdates={[]} onUnignore={jest.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("lists entries with version or whole-package badges", () => {
    render(
      <IgnoredUpdatesSection ignoredUpdates={entries} onUnignore={jest.fn()} />,
    );
    expect(screen.getByText("left-pad")).toBeInTheDocument();
    expect(screen.getByText("2.0.0")).toBeInTheDocument();
    expect(screen.getByText("packages.ignoredVersionAll")).toBeInTheDocument();
  });

  it("unignores with the scoped name and version", async () => {
    const user = userEvent.setup();
    const onUnignore = jest.fn();
    render(
      <IgnoredUpdatesSection ignoredUpdates={entries} onUnignore={onUnignore} />,
    );

    await user.click(screen.getByTestId("unignore-left-pad"));
    expect(onUnignore).toHaveBeenCalledWith("npm:left-pad", "2.0.0");

    await user.click(screen.getByTestId("unignore-moment"));
    expect(onUnignore).toHaveBeenCalledWith("moment", "*");
  });
});
