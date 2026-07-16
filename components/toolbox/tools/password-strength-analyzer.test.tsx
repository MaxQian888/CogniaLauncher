import { fireEvent, render, screen } from '@testing-library/react';
import PasswordStrengthAnalyzer from './password-strength-analyzer';

// Uses the real zxcvbn-ts estimator (no mock) so scoring assertions are meaningful.
jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

function typePassword(value: string) {
  fireEvent.change(screen.getByLabelText('toolbox.tools.passwordStrengthAnalyzer.input'), {
    target: { value },
  });
}

describe('PasswordStrengthAnalyzer', () => {
  it('scores a common password as weak with a warning', () => {
    render(<PasswordStrengthAnalyzer />);
    typePassword('password');

    const weak =
      screen.queryByText('toolbox.tools.passwordStrengthAnalyzer.score0') ??
      screen.queryByText('toolbox.tools.passwordStrengthAnalyzer.score1');
    expect(weak).not.toBeNull();
    expect(
      screen.getByText('toolbox.tools.passwordStrengthAnalyzer.warning'),
    ).toBeInTheDocument();
  });

  it('scores a long random password as strong', () => {
    render(<PasswordStrengthAnalyzer />);
    typePassword('7xQ!v9Lm2Zp$Rb4Tn8Wk');

    const strong =
      screen.queryByText('toolbox.tools.passwordStrengthAnalyzer.score4') ??
      screen.queryByText('toolbox.tools.passwordStrengthAnalyzer.score3');
    expect(strong).not.toBeNull();
  });

  it('renders no strength meter for an empty password', () => {
    render(<PasswordStrengthAnalyzer />);

    expect(screen.queryByTestId('pw-strength-analysis')).not.toBeInTheDocument();
  });
});
