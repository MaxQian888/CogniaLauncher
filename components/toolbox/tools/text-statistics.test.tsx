import { TextEncoder } from 'node:util';
import { fireEvent, render, screen, within } from '@testing-library/react';
import TextStatistics from './text-statistics';

if (typeof globalThis.TextEncoder === 'undefined') {
  globalThis.TextEncoder = TextEncoder as unknown as typeof globalThis.TextEncoder;
}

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

describe('TextStatistics', () => {
  it('computes live character, word, and sentence counts for the entered text', () => {
    render(<TextStatistics />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.textStatistics.placeholder'), {
      target: { value: 'Hi there. Bye!' },
    });
    expect(within(screen.getByTestId('stat-characters')).getByText('14')).toBeInTheDocument();
    expect(within(screen.getByTestId('stat-words')).getByText('3')).toBeInTheDocument();
    expect(within(screen.getByTestId('stat-sentences')).getByText('2')).toBeInTheDocument();
  });

  it('renders nothing until there is input', () => {
    render(<TextStatistics />);
    expect(screen.queryByText('toolbox.tools.textStatistics.results')).toBeNull();
  });
});
