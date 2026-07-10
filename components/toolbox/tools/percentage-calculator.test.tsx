import { fireEvent, render, screen } from '@testing-library/react';
import PercentageCalculator from './percentage-calculator';
import { useToolboxStore } from '@/lib/stores/toolbox';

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

describe('PercentageCalculator', () => {
  beforeEach(() => {
    useToolboxStore.setState({ toolPreferences: {} });
  });

  it('computes X% of Y in the default mode', () => {
    render(<PercentageCalculator />);

    fireEvent.change(screen.getByLabelText('toolbox.tools.percentageCalculator.xLabel_ofY'), {
      target: { value: '50' },
    });
    fireEvent.change(screen.getByLabelText('toolbox.tools.percentageCalculator.yLabel_ofY'), {
      target: { value: '200' },
    });

    expect(screen.getByText('100')).toBeInTheDocument();
  });

  it('shows a validation message when dividing by zero in "what percent" mode', () => {
    render(<PercentageCalculator />);

    fireEvent.click(screen.getByText('toolbox.tools.percentageCalculator.mode_whatPercent'));
    fireEvent.change(screen.getByLabelText('toolbox.tools.percentageCalculator.xLabel_whatPercent'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('toolbox.tools.percentageCalculator.yLabel_whatPercent'), {
      target: { value: '0' },
    });

    expect(screen.getByText('toolbox.tools.percentageCalculator.divideByZero')).toBeInTheDocument();
  });
});
