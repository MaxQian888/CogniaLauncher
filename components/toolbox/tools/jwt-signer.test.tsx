import { webcrypto } from 'node:crypto';
import { TextEncoder } from 'node:util';
import { fireEvent, render, screen } from '@testing-library/react';
import JwtSigner from './jwt-signer';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key, locale: 'en' }),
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

describe('JwtSigner', () => {
  it('signs an HS256 token with three base64url parts', async () => {
    installWebCrypto();
    render(<JwtSigner />);

    const boxes = screen.getAllByRole('textbox');
    fireEvent.change(boxes[0], { target: { value: '{"sub":"abc","name":"Ada"}' } });
    fireEvent.change(boxes[1], { target: { value: 'top-secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'toolbox.tools.jwtSigner.sign' }));

    const tokenNode = await screen.findByTitle(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(tokenNode.textContent?.split('.')).toHaveLength(3);
  });

  it('requires a secret for HMAC algorithms', async () => {
    installWebCrypto();
    render(<JwtSigner />);

    const boxes = screen.getAllByRole('textbox');
    fireEvent.change(boxes[0], { target: { value: '{}' } });
    fireEvent.click(screen.getByRole('button', { name: 'toolbox.tools.jwtSigner.sign' }));

    expect(await screen.findByText('toolbox.tools.jwtSigner.secretRequired')).toBeInTheDocument();
  });

  it('rejects an invalid JSON payload', async () => {
    installWebCrypto();
    render(<JwtSigner />);

    const boxes = screen.getAllByRole('textbox');
    fireEvent.change(boxes[0], { target: { value: 'not-json' } });
    fireEvent.change(boxes[1], { target: { value: 'top-secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'toolbox.tools.jwtSigner.sign' }));

    expect(await screen.findByText('toolbox.tools.jwtSigner.invalidPayload')).toBeInTheDocument();
  });
});
