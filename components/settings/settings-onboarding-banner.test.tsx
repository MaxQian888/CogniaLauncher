import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsOnboardingBanner } from "./settings-onboarding-banner";
import { useOnboardingStore } from "@/lib/stores/onboarding";

const t = (key: string) => key;

function setStore(partial: Partial<ReturnType<typeof useOnboardingStore.getState>>) {
  useOnboardingStore.setState(partial as never);
}

describe("SettingsOnboardingBanner", () => {
  beforeEach(() => {
    // Reset to a clean, never-started onboarding before each test.
    useOnboardingStore.setState({
      mode: null,
      completed: false,
      skipped: false,
      sessionState: "idle",
      canResume: false,
      tourCompleted: false,
      bannerDismissedAt: null,
    } as never);
  });

  it("renders nothing while onboarding has never started (idle, never visited)", () => {
    const { container } = render(<SettingsOnboardingBanner t={t} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing once the user has completed onboarding", () => {
    setStore({ completed: true });
    const { container } = render(<SettingsOnboardingBanner t={t} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing once the banner has been dismissed", () => {
    setStore({
      completed: false,
      skipped: false,
      sessionState: "paused",
      canResume: true,
      bannerDismissedAt: Date.now(),
    });
    const { container } = render(<SettingsOnboardingBanner t={t} />);
    expect(container.firstChild).toBeNull();
  });

  it("shows the resume CTA when there's a paused session that can resume", () => {
    setStore({
      mode: "quick",
      completed: false,
      skipped: false,
      sessionState: "paused",
      canResume: true,
      bannerDismissedAt: null,
    });
    render(<SettingsOnboardingBanner t={t} />);
    // The resume CTA reuses the existing settings.onboardingResume key.
    expect(
      screen.getByRole("button", { name: "settings.onboardingResume" }),
    ).toBeInTheDocument();
  });

  it("invokes dismissBanner when the dismiss button is clicked", async () => {
    setStore({
      mode: "quick",
      completed: false,
      skipped: false,
      sessionState: "paused",
      canResume: true,
      bannerDismissedAt: null,
    });
    const user = userEvent.setup();
    render(<SettingsOnboardingBanner t={t} />);

    await user.click(
      screen.getByRole("button", { name: "settings.onboardingBanner.dismiss" }),
    );

    expect(useOnboardingStore.getState().bannerDismissedAt).not.toBeNull();
  });
});
