import { render, screen } from "@testing-library/react";
import { PinKindBadge } from "./pin-kind-badge";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

describe("PinKindBadge", () => {
  it.each(["pinning", "blocking", "gating"] as const)(
    "renders the %s kind",
    (kind) => {
      render(<PinKindBadge kind={kind} />);
      expect(screen.getByTestId(`pin-kind-badge-${kind}`)).toHaveTextContent(
        `packages.pinKind.${kind}`,
      );
    },
  );

  it("appends the gating pattern to the label", () => {
    render(<PinKindBadge kind="gating" gatedVersionPattern="1.2.*" />);
    expect(screen.getByTestId("pin-kind-badge-gating")).toHaveTextContent(
      "packages.pinKind.gating · 1.2.*",
    );
  });
});
