import { fireEvent, render, screen } from '@testing-library/react';
import StringEscape from './string-escape';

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

describe('StringEscape', () => {
  it('escapes text into a JSON string literal by default', () => {
    render(<StringEscape />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.stringEscape.placeholder'), {
      target: { value: 'He said "hi"' },
    });
    expect(screen.getByDisplayValue('"He said \\"hi\\""')).toBeInTheDocument();
  });

  it('shows a validation message for malformed unescape input', () => {
    render(<StringEscape />);
    fireEvent.click(screen.getByText('toolbox.tools.stringEscape.directionUnescape'));
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.stringEscape.placeholder'), {
      target: { value: 'not valid json' },
    });
    expect(screen.getByText('toolbox.tools.stringEscape.invalidInput')).toBeInTheDocument();
  });
});
