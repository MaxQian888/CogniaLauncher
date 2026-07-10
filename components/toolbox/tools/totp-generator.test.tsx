import { createHmac, webcrypto } from 'node:crypto';
import { fireEvent, render, screen } from '@testing-library/react';
import TotpGenerator from './totp-generator';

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
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Decode(input: string): Buffer {
  const sanitized = input.toUpperCase().replace(/=+$/g, '');
  let bits = '';
  for (const char of sanitized) {
    bits += BASE32_ALPHABET.indexOf(char).toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

// Independent RFC 4226/6238 reference implementation (Node crypto) used only to
// derive the expected code for assertions — not shared with the component.
function expectedTotp(secretBase32: string, counter: number, digits: number): string {
  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const hmac = createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return (binCode % 10 ** digits).toString().padStart(digits, '0');
}

describe('TotpGenerator', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders the secret input and options', () => {
    render(<TotpGenerator />);

    expect(
      screen.getByPlaceholderText('toolbox.tools.totpGenerator.secretPlaceholder'),
    ).toBeInTheDocument();
  });

  it('shows an invalid-secret message for non-base32 input', async () => {
    installWebCrypto();
    render(<TotpGenerator />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.totpGenerator.secretPlaceholder'),
      { target: { value: 'not-valid-base32!!!' } },
    );

    expect(
      await screen.findByText('toolbox.tools.totpGenerator.invalidSecret'),
    ).toBeInTheDocument();
  });

  it('computes the correct TOTP code for a fixed 30s time window', async () => {
    installWebCrypto();
    jest.spyOn(Date, 'now').mockReturnValue(59_000); // T=59s -> counter 1 for period 30

    render(<TotpGenerator />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.totpGenerator.secretPlaceholder'),
      { target: { value: 'JBSWY3DPEHPK3PXP' } },
    );

    const expected = expectedTotp('JBSWY3DPEHPK3PXP', 1, 6);
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });
});
