import { fireEvent, render, screen } from '@testing-library/react';
import NumberToWords from './number-to-words';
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

describe('NumberToWords', () => {
  beforeEach(() => {
    useToolboxStore.setState({ toolPreferences: {} });
  });

  it('spells an integer as English cardinal words', () => {
    render(<NumberToWords />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.numberToWords.placeholder'), {
      target: { value: '2024' },
    });

    expect(screen.getByText('two thousand twenty-four')).toBeInTheDocument();
  });

  it('shows a validation message for non-numeric input', () => {
    render(<NumberToWords />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.numberToWords.placeholder'), {
      target: { value: 'not a number' },
    });

    expect(screen.getByText('toolbox.tools.numberToWords.invalidNumber')).toBeInTheDocument();
  });
});
