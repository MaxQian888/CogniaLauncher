import { fireEvent, render, screen } from '@testing-library/react';
import UrlParser from './url-parser';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({ copied: false, error: null, copy: jest.fn(), paste: jest.fn().mockResolvedValue(''), clearError: jest.fn() }),
}));

describe('UrlParser', () => {
  it('parses a URL into its components and query parameters', () => {
    render(<UrlParser />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.urlParser.placeholder'), {
      target: { value: 'https://user:pass@example.com:8080/path/to/page?q=hello&lang=en#section' },
    });

    expect(screen.getByTestId('url-parser-hostname')).toHaveTextContent('example.com');
    expect(screen.getByTestId('url-parser-port')).toHaveTextContent('8080');
    expect(screen.getByTestId('url-parser-username')).toHaveTextContent('user');
    expect(screen.getByTestId('url-parser-hash')).toHaveTextContent('#section');
    expect(screen.getByText('hello')).toBeInTheDocument();
    expect(screen.getByText('lang')).toBeInTheDocument();
  });

  it('shows a validation message for an invalid URL', () => {
    render(<UrlParser />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.urlParser.placeholder'), {
      target: { value: 'not a valid url' },
    });

    expect(screen.getByText('toolbox.tools.urlParser.invalidUrl')).toBeInTheDocument();
  });
});
