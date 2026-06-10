import { fireEvent, render, screen } from '@testing-library/react';
import ChmodCalculator from './chmod-calculator';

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

describe('ChmodCalculator', () => {
  it('shows the default 755 symbolic permissions', () => {
    render(<ChmodCalculator />);
    expect(screen.getByText('rwxr-xr-x')).toBeInTheDocument();
  });

  it('recomputes when a permission bit is toggled', () => {
    render(<ChmodCalculator />);
    // turn off owner execute -> rw-r-xr-x
    fireEvent.click(screen.getByTestId('chmod-owner-x'));
    expect(screen.getByText('rw-r-xr-x')).toBeInTheDocument();
  });

  it('parses an octal value into permission bits', () => {
    render(<ChmodCalculator />);
    fireEvent.change(screen.getByPlaceholderText('755'), { target: { value: '777' } });
    expect(screen.getByText('rwxrwxrwx')).toBeInTheDocument();
  });

  it('applies the setuid special bit (s in owner execute)', () => {
    render(<ChmodCalculator />);
    fireEvent.click(screen.getByTestId('chmod-special-setuid'));
    expect(screen.getByText('rwsr-xr-x')).toBeInTheDocument();
  });

  it('rejects an invalid octal value', () => {
    render(<ChmodCalculator />);
    fireEvent.change(screen.getByPlaceholderText('755'), { target: { value: '99' } });
    expect(screen.getByText('toolbox.tools.chmodCalculator.invalidOctal')).toBeInTheDocument();
  });
});
