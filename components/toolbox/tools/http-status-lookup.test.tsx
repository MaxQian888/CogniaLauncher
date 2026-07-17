import { fireEvent, render, screen } from '@testing-library/react';
import HttpStatusLookup from './http-status-lookup';
import { ToolShell } from '@/components/toolbox/tool-shell';
import { useToolboxStore } from '@/lib/stores/toolbox';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key, locale: 'en' }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/hooks/toolbox/use-toolbox', () => ({
  useToolbox: () => ({ allTools: [] }),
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

describe('HttpStatusLookup', () => {
  it('lists known status codes by class', () => {
    render(<HttpStatusLookup />);
    expect(screen.getByTestId('http-status-200')).toBeInTheDocument();
    expect(screen.getByText('Not Found')).toBeInTheDocument();
  });

  it('filters by code', () => {
    render(<HttpStatusLookup />);
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.httpStatusLookup.searchPlaceholder'),
      { target: { value: '418' } },
    );
    expect(screen.getByTestId('http-status-418')).toBeInTheDocument();
    expect(screen.queryByTestId('http-status-200')).toBeNull();
  });

  it('filters by reason phrase text', () => {
    render(<HttpStatusLookup />);
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.httpStatusLookup.searchPlaceholder'),
      { target: { value: 'timeout' } },
    );
    expect(screen.getByTestId('http-status-408')).toBeInTheDocument(); // Request Timeout
    expect(screen.getByTestId('http-status-504')).toBeInTheDocument(); // Gateway Timeout
  });

  it('shows an empty state when nothing matches', () => {
    render(<HttpStatusLookup />);
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.httpStatusLookup.searchPlaceholder'),
      { target: { value: 'zzzzz' } },
    );
    expect(screen.getByText('toolbox.tools.httpStatusLookup.noResults')).toBeInTheDocument();
  });

  it('injects a forwarded query via ToolShell', () => {
    useToolboxStore.setState({
      pendingToolInput: {
        targetToolId: 'builtin:http-status-lookup',
        payload: '404',
        sourceToolId: null,
        ts: 1,
      },
    });

    render(
      <ToolShell tool={{ id: 'builtin:http-status-lookup' }}>
        <HttpStatusLookup />
      </ToolShell>,
    );

    expect(
      screen.getByPlaceholderText('toolbox.tools.httpStatusLookup.searchPlaceholder'),
    ).toHaveValue('404');
    expect(screen.getByTestId('http-status-404')).toBeInTheDocument();
    expect(screen.queryByTestId('http-status-200')).toBeNull();
  });
});
