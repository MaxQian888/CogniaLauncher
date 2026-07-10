import { webcrypto } from 'node:crypto';
import { fireEvent, render, screen } from '@testing-library/react';
import RsaKeypairGenerator from './rsa-keypair-generator';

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

describe('RsaKeypairGenerator', () => {
  it('renders the generate action and options', () => {
    render(<RsaKeypairGenerator />);

    expect(screen.getByText('toolbox.tools.rsaKeypairGenerator.generate')).toBeInTheDocument();
    expect(screen.getByText('toolbox.tools.rsaKeypairGenerator.modulusBits')).toBeInTheDocument();
  });

  it('shows a Web Crypto unavailable message when subtle crypto is missing', async () => {
    render(<RsaKeypairGenerator />);

    fireEvent.click(screen.getByText('toolbox.tools.rsaKeypairGenerator.generate'));

    expect(
      await screen.findByText('toolbox.tools.shared.webCryptoUnavailable'),
    ).toBeInTheDocument();
  });

  it('generates a PEM-encoded public/private key pair', async () => {
    installWebCrypto();

    render(<RsaKeypairGenerator />);

    fireEvent.click(screen.getByText('toolbox.tools.rsaKeypairGenerator.generate'));

    expect(await screen.findByText(/BEGIN PUBLIC KEY/)).toBeInTheDocument();
    expect(screen.getByText(/BEGIN PRIVATE KEY/)).toBeInTheDocument();
  }, 15000);
});
