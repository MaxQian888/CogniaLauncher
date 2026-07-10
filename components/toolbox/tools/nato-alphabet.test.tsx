import { fireEvent, render, screen } from '@testing-library/react';
import NatoAlphabet from './nato-alphabet';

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

describe('NatoAlphabet', () => {
  it('spells text using the NATO phonetic alphabet', () => {
    render(<NatoAlphabet />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.natoAlphabet.placeholder'), {
      target: { value: 'AB12' },
    });

    expect(screen.getByText('Alfa Bravo One Two')).toBeInTheDocument();
  });

  it('renders nothing for empty input', () => {
    render(<NatoAlphabet />);

    expect(screen.queryByText('toolbox.tools.natoAlphabet.result')).not.toBeInTheDocument();
  });
});
