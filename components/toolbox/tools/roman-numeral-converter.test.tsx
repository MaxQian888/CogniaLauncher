import { fireEvent, render, screen } from '@testing-library/react';
import RomanNumeralConverter from './roman-numeral-converter';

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

describe('RomanNumeralConverter', () => {
  it('converts an Arabic number to a Roman numeral', () => {
    render(<RomanNumeralConverter />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.romanNumeralConverter.placeholder'), {
      target: { value: '2024' },
    });

    expect(screen.getByText('MMXXIV')).toBeInTheDocument();
  });

  it('converts a Roman numeral back to an Arabic number', () => {
    render(<RomanNumeralConverter />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.romanNumeralConverter.placeholder'), {
      target: { value: 'MMXXIV' },
    });

    expect(screen.getByText('2024')).toBeInTheDocument();
  });

  it('shows a validation message for an out-of-range number', () => {
    render(<RomanNumeralConverter />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.romanNumeralConverter.placeholder'), {
      target: { value: '4000' },
    });

    expect(screen.getByText('toolbox.tools.romanNumeralConverter.outOfRange')).toBeInTheDocument();
  });
});
