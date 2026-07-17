import { fireEvent, render, screen } from '@testing-library/react';
import ColorContrastChecker from './color-contrast-checker';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key, locale: 'en' }),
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

describe('ColorContrastChecker', () => {
  it('computes a 21:1 ratio for black on white and passes every level', () => {
    render(<ColorContrastChecker />);

    const boxes = screen.getAllByRole('textbox');
    fireEvent.change(boxes[0], { target: { value: '#000000' } });
    fireEvent.change(boxes[1], { target: { value: '#ffffff' } });

    expect(screen.getByText('21.00')).toBeInTheDocument();
    expect(screen.getAllByText('toolbox.tools.colorContrastChecker.pass')).toHaveLength(4);
  });

  it('flags an invalid hex color', () => {
    render(<ColorContrastChecker />);

    const boxes = screen.getAllByRole('textbox');
    fireEvent.change(boxes[0], { target: { value: 'zzz' } });

    expect(screen.getByText('toolbox.tools.colorContrastChecker.invalidColor')).toBeInTheDocument();
  });
});
