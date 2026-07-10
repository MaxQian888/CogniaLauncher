import { createHmac, webcrypto } from 'node:crypto';
import { TextEncoder } from 'node:util';
import { fireEvent, render, screen } from '@testing-library/react';
import HmacGenerator from './hmac-generator';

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

function installWebCrypto() {
  if (typeof globalThis.TextEncoder === 'undefined') {
    globalThis.TextEncoder = TextEncoder as unknown as typeof globalThis.TextEncoder;
  }
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}

describe('HmacGenerator', () => {
  it('renders the message input and options', () => {
    render(<HmacGenerator />);

    expect(
      screen.getByPlaceholderText('toolbox.tools.hmacGenerator.messagePlaceholder'),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText('toolbox.tools.hmacGenerator.secretKeyPlaceholder'),
    ).toBeInTheDocument();
  });

  it('shows a validation message when Web Crypto is unavailable', () => {
    render(<HmacGenerator />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.hmacGenerator.messagePlaceholder'),
      { target: { value: 'hello world' } },
    );
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.hmacGenerator.secretKeyPlaceholder'),
      { target: { value: 'secret-key' } },
    );

    expect(screen.getByText('toolbox.tools.shared.webCryptoUnavailable')).toBeInTheDocument();
  });

  it('computes the HMAC-SHA256 hex digest once Web Crypto is available', async () => {
    installWebCrypto();
    const expected = createHmac('sha256', 'secret-key').update('hello world').digest('hex');

    render(<HmacGenerator />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.hmacGenerator.messagePlaceholder'),
      { target: { value: 'hello world' } },
    );
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.hmacGenerator.secretKeyPlaceholder'),
      { target: { value: 'secret-key' } },
    );

    expect(await screen.findByText(expected)).toBeInTheDocument();
  });
});
