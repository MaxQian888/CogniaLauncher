import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CertificateDecoder from './certificate-decoder';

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
jest.mock('@/lib/tauri', () => ({
  isTauri: () => false,
  toolboxDecodeCertificate: jest.fn(),
  toolboxReadFileForTool: jest.fn(),
  toolboxResolvePath: jest.fn(),
}));

import { toolboxDecodeCertificate } from '@/lib/tauri';

const SAMPLE = {
  subject: 'CN=example.com',
  issuer: 'CN=Test CA',
  serialNumber: '01:02:03',
  version: 2,
  notBefore: '2024-01-01T00:00:00+00:00',
  notAfter: '2030-01-01T00:00:00+00:00',
  isExpired: false,
  isSelfSigned: false,
  signatureAlgorithm: 'sha256WithRSAEncryption',
  publicKeyAlgorithm: 'rsaEncryption',
  publicKeyBits: 2048,
  subjectAltNames: ['DNS:example.com'],
  keyUsage: ['Digital Signature'],
  fingerprintSha1: 'aabbcc',
  fingerprintSha256: 'ddeeff',
};

describe('CertificateDecoder', () => {
  it('decodes and displays certificate fields', async () => {
    (toolboxDecodeCertificate as jest.Mock).mockResolvedValue(SAMPLE);
    render(<CertificateDecoder />);
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.certificateDecoder.inputPlaceholder'),
      { target: { value: '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----' } },
    );
    fireEvent.click(screen.getByText('toolbox.tools.certificateDecoder.decode'));
    await waitFor(() => expect(screen.getByText('CN=example.com')).toBeInTheDocument());
    expect(screen.getByText('DNS:example.com')).toBeInTheDocument();
  });

  it('surfaces a validation message when decoding fails', async () => {
    (toolboxDecodeCertificate as jest.Mock).mockRejectedValue('malformed certificate');
    render(<CertificateDecoder />);
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.certificateDecoder.inputPlaceholder'),
      { target: { value: 'garbage' } },
    );
    fireEvent.click(screen.getByText('toolbox.tools.certificateDecoder.decode'));
    await waitFor(() => expect(screen.getByText('malformed certificate')).toBeInTheDocument());
  });
});
