import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import GzipConverter from './gzip-converter';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key} ${JSON.stringify(values)}` : key,
  }),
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

const globalWithStreams = globalThis as {
  CompressionStream?: unknown;
  DecompressionStream?: unknown;
};

function stubCompressionStreams() {
  globalWithStreams.CompressionStream = class {};
  globalWithStreams.DecompressionStream = class {};
}

afterEach(() => {
  delete globalWithStreams.CompressionStream;
  delete globalWithStreams.DecompressionStream;
});

describe('GzipConverter', () => {
  it('renders and surfaces the unsupported message when CompressionStream is absent', () => {
    render(<GzipConverter />);

    expect(screen.getByText('toolbox.tools.gzipConverter.unsupported')).toBeInTheDocument();
  });

  it('shows invalidBase64 feedback when decompressing malformed Base64', async () => {
    stubCompressionStreams();
    render(<GzipConverter />);

    fireEvent.click(screen.getByText('toolbox.tools.gzipConverter.modeDecompress'));
    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'not valid base64 !!!' },
    });

    await waitFor(() =>
      expect(screen.getByText('toolbox.tools.gzipConverter.invalidBase64')).toBeInTheDocument(),
    );
  });

  it('guards against oversized input', () => {
    stubCompressionStreams();
    render(<GzipConverter />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'a'.repeat(TOOLBOX_LIMITS.converterChars + 1) },
    });

    expect(
      screen.getByText(/toolbox\.tools\.shared\.inputTooLarge/),
    ).toBeInTheDocument();
  });
});
