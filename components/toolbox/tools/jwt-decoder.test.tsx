import { fireEvent, render, screen } from '@testing-library/react';
import JwtDecoder from './jwt-decoder';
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
  // ToolTextArea (paste control) consumes useCopyToClipboard; the decoder now
  // consumes useKeyedCopyFeedback for per-section copy feedback.
  useCopyToClipboard: () => ({
    copied: false,
    error: null,
    copy: jest.fn(),
    paste: jest.fn().mockResolvedValue(''),
    clearError: jest.fn(),
  }),
  useKeyedCopyFeedback: () => ({
    copy: jest.fn(),
    copiedKey: null,
    isCopied: () => false,
    error: null,
    clearError: jest.fn(),
  }),
}));

function toBase64Url(value: object) {
  return Buffer.from(JSON.stringify(value)).toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

describe('JwtDecoder', () => {
  beforeEach(() => {
    useToolboxStore.setState({ pendingToolInput: null, toolPreferences: {} });
  });

  it('decodes a valid JWT into header and payload sections', () => {
    const token = [
      toBase64Url({ alg: 'HS256', typ: 'JWT' }),
      toBase64Url({ sub: 'user-1' }),
      'signature',
    ].join('.');

    render(<JwtDecoder />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.jwtDecoder.placeholder'), {
      target: { value: token },
    });
    fireEvent.click(screen.getByText('toolbox.tools.jwtDecoder.decode'));

    expect(screen.getAllByText('toolbox.tools.jwtDecoder.header').length).toBeGreaterThan(0);
    expect(screen.getAllByText('toolbox.tools.jwtDecoder.payload').length).toBeGreaterThan(0);
    expect(screen.getByText('user-1')).toBeInTheDocument();
  });

  it('shows validation feedback for invalid token input', () => {
    render(<JwtDecoder />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.jwtDecoder.placeholder'), {
      target: { value: 'not-a-token' },
    });
    fireEvent.click(screen.getByText('toolbox.tools.jwtDecoder.decode'));

    expect(screen.getByText('toolbox.tools.jwtDecoder.invalidToken')).toBeInTheDocument();
  });

  it('injects a forwarded token through the tool shell', () => {
    const token = [
      toBase64Url({ alg: 'HS256', typ: 'JWT' }),
      toBase64Url({ sub: 'user-9' }),
      'signature',
    ].join('.');

    useToolboxStore.setState({
      pendingToolInput: {
        targetToolId: 'builtin:jwt-decoder',
        payload: token,
        sourceToolId: null,
        ts: 1,
      },
    });

    render(
      <ToolShell tool={{ id: 'builtin:jwt-decoder' }}>
        <JwtDecoder />
      </ToolShell>,
    );

    expect(screen.getByPlaceholderText('toolbox.tools.jwtDecoder.placeholder')).toHaveValue(token);

    fireEvent.click(screen.getByText('toolbox.tools.jwtDecoder.decode'));
    expect(screen.getByText('user-9')).toBeInTheDocument();
  });
});
