import { fireEvent, render, screen } from '@testing-library/react';
import MathEvaluator from './math-evaluator';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({
    copied: false,
    error: null,
    copy: jest.fn(),
    paste: jest.fn().mockResolvedValue(''),
    clearError: jest.fn(),
  }),
}));

describe('MathEvaluator', () => {
  it('evaluates an expression using functions and the lowercase pi constant', () => {
    render(<MathEvaluator />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.mathEvaluator.placeholder'), {
      target: { value: 'sqrt(16) + round(pi)' },
    });

    expect(screen.getByText('7')).toBeInTheDocument();
  });

  it('shows a validation message for an unparseable expression', () => {
    render(<MathEvaluator />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.mathEvaluator.placeholder'), {
      target: { value: '2 +' },
    });

    expect(screen.getByText('toolbox.tools.mathEvaluator.invalidExpression')).toBeInTheDocument();
  });
});
