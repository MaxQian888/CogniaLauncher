import { fireEvent, render, screen } from '@testing-library/react';
import MimeTypeLookup from './mime-type-lookup';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({ copied: false, error: null, copy: jest.fn(), paste: jest.fn().mockResolvedValue(''), clearError: jest.fn() }),
}));

describe('MimeTypeLookup', () => {
  it('finds a MIME type by file extension', () => {
    render(<MimeTypeLookup />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.mimeTypeLookup.searchPlaceholder'), {
      target: { value: 'png' },
    });

    expect(screen.getByTestId('mime-row-png')).toHaveTextContent('image/png');
  });

  it('finds matching extensions by MIME type query', () => {
    render(<MimeTypeLookup />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.mimeTypeLookup.searchPlaceholder'), {
      target: { value: 'application/json' },
    });

    expect(screen.getByTestId('mime-row-json')).toBeInTheDocument();
  });

  it('shows an empty state when nothing matches', () => {
    render(<MimeTypeLookup />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.mimeTypeLookup.searchPlaceholder'), {
      target: { value: 'zzznotreal' },
    });

    expect(screen.getByText('toolbox.tools.mimeTypeLookup.noResults')).toBeInTheDocument();
  });

  it('renders nothing when the query is empty', () => {
    render(<MimeTypeLookup />);
    expect(screen.queryByTestId('mime-row-png')).toBeNull();
  });
});
