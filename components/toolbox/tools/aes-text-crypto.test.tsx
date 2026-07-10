import { webcrypto } from 'node:crypto';
import { TextEncoder, TextDecoder } from 'node:util';
import { fireEvent, render, screen } from '@testing-library/react';
import AesTextCrypto from './aes-text-crypto';
import { useToolboxStore } from '@/lib/stores/toolbox';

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
  if (typeof globalThis.TextDecoder === 'undefined') {
    globalThis.TextDecoder = TextDecoder as unknown as typeof globalThis.TextDecoder;
  }
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}

describe('AesTextCrypto', () => {
  beforeEach(() => {
    useToolboxStore.setState({ toolPreferences: {} });
  });

  it('renders the passphrase field and encrypt action by default', () => {
    render(<AesTextCrypto />);

    expect(
      screen.getByPlaceholderText('toolbox.tools.aesTextCrypto.passphrasePlaceholder'),
    ).toBeInTheDocument();
    expect(screen.getByText('toolbox.tools.aesTextCrypto.encryptButton')).toBeInTheDocument();
  });

  it('shows a Web Crypto unavailable message when subtle crypto is missing', async () => {
    render(<AesTextCrypto />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.aesTextCrypto.plaintextPlaceholder'),
      { target: { value: 'top secret message' } },
    );
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.aesTextCrypto.passphrasePlaceholder'),
      { target: { value: 'correct horse battery staple' } },
    );
    fireEvent.click(screen.getByText('toolbox.tools.aesTextCrypto.encryptButton'));

    expect(
      await screen.findByText('toolbox.tools.shared.webCryptoUnavailable'),
    ).toBeInTheDocument();
  });

  it('shows a malformed-input message for invalid ciphertext during decryption', async () => {
    installWebCrypto();
    useToolboxStore.setState({ toolPreferences: { 'aes-text-crypto': { direction: 'decrypt' } } });

    render(<AesTextCrypto />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.aesTextCrypto.ciphertextPlaceholder'),
      { target: { value: 'not-a-valid-base64-blob' } },
    );
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.aesTextCrypto.passphrasePlaceholder'),
      { target: { value: 'correct horse battery staple' } },
    );
    fireEvent.click(screen.getByText('toolbox.tools.aesTextCrypto.decryptButton'));

    expect(
      await screen.findByText('toolbox.tools.aesTextCrypto.malformedInput'),
    ).toBeInTheDocument();
  });

  it('round-trips plaintext through encrypt then decrypt with the same passphrase', async () => {
    installWebCrypto();

    const { unmount } = render(<AesTextCrypto />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.aesTextCrypto.plaintextPlaceholder'),
      { target: { value: 'top secret message' } },
    );
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.aesTextCrypto.passphrasePlaceholder'),
      { target: { value: 'correct horse battery staple' } },
    );
    fireEvent.click(screen.getByText('toolbox.tools.aesTextCrypto.encryptButton'));

    const ciphertext = await screen.findByText(/^[A-Za-z0-9+/=]{20,}$/);
    const encoded = ciphertext.textContent ?? '';
    expect(encoded.length).toBeGreaterThan(0);

    unmount();
    useToolboxStore.setState({ toolPreferences: { 'aes-text-crypto': { direction: 'decrypt' } } });
    render(<AesTextCrypto />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.aesTextCrypto.ciphertextPlaceholder'),
      { target: { value: encoded } },
    );
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.aesTextCrypto.passphrasePlaceholder'),
      { target: { value: 'correct horse battery staple' } },
    );
    fireEvent.click(screen.getByText('toolbox.tools.aesTextCrypto.decryptButton'));

    expect(await screen.findByText('top secret message')).toBeInTheDocument();
  });
});
