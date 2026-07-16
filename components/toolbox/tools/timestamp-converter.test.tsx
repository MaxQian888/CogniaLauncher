import { fireEvent, render, screen } from '@testing-library/react';
import TimestampConverter from './timestamp-converter';
import { ToolShell } from '@/components/toolbox/tool-shell';
import { useToolboxStore } from '@/lib/stores/toolbox';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string) => key,
    locale: 'en',
  }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/hooks/toolbox/use-toolbox', () => ({
  useToolbox: () => ({ allTools: [] }),
}));

jest.mock('@/hooks/shared/use-clipboard', () => ({
  useKeyedCopyFeedback: () => ({
    copy: jest.fn(),
    copiedKey: null,
    isCopied: () => false,
    error: null,
    clearError: jest.fn(),
  }),
}));

describe('TimestampConverter', () => {
  beforeEach(() => {
    useToolboxStore.setState({ toolPreferences: {} });
  });

  it('renders output formats for a valid unix timestamp', () => {
    render(<TimestampConverter />);

    fireEvent.change(screen.getByPlaceholderText('1709136000'), {
      target: { value: '1700000000' },
    });

    expect(screen.getAllByText('toolbox.tools.timestampConverter.formatIso').length).toBeGreaterThan(0);
    expect(screen.getAllByText('toolbox.tools.timestampConverter.formatUnixSeconds').length).toBeGreaterThan(0);
  });

  it('shows validation feedback for invalid timestamp input', () => {
    render(<TimestampConverter />);

    fireEvent.change(screen.getByPlaceholderText('1709136000'), {
      target: { value: 'abc' },
    });

    expect(screen.getByText('toolbox.tools.timestampConverter.invalidTimestamp')).toBeInTheDocument();
  });

  it('persists preferred timezone and primary format across renders', () => {
    const { unmount } = render(<TimestampConverter />);

    fireEvent.click(screen.getByRole('button', { name: 'toolbox.tools.timestampConverter.timezoneUtc' }));
    fireEvent.click(screen.getByRole('button', { name: 'toolbox.tools.timestampConverter.formatLocal' }));

    expect(useToolboxStore.getState().toolPreferences['timestamp-converter']).toEqual(
      expect.objectContaining({ timezone: 'utc', primaryFormat: 'local' }),
    );

    unmount();
    render(<TimestampConverter />);

    expect(
      screen.getByRole('button', { name: 'toolbox.tools.timestampConverter.timezoneUtc' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: 'toolbox.tools.timestampConverter.formatLocal' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('injects a forwarded timestamp via ToolShell', () => {
    useToolboxStore.setState({
      pendingToolInput: {
        targetToolId: 'builtin:timestamp-converter',
        payload: '1700000000',
        sourceToolId: null,
        ts: 1,
      },
    });

    render(
      <ToolShell tool={{ id: 'builtin:timestamp-converter' }}>
        <TimestampConverter />
      </ToolShell>,
    );

    expect(screen.getByPlaceholderText('1709136000')).toHaveValue('1700000000');
  });
});
