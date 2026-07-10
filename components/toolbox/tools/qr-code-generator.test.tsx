import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import QrCodeGenerator from './qr-code-generator';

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
jest.mock('qrcode', () => ({
  __esModule: true,
  default: { toCanvas: jest.fn().mockResolvedValue(undefined) },
}));

describe('QrCodeGenerator', () => {
  it('exposes the download action after rendering a code', async () => {
    render(<QrCodeGenerator />);
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.qrCodeGenerator.inputPlaceholder'),
      { target: { value: 'https://example.com' } },
    );
    await waitFor(() =>
      expect(screen.getByText('toolbox.tools.qrCodeGenerator.download')).toBeInTheDocument(),
    );
  });

  it('shows a validation message for oversized input', async () => {
    render(<QrCodeGenerator />);
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.qrCodeGenerator.inputPlaceholder'),
      { target: { value: 'x'.repeat(2100) } },
    );
    await waitFor(() =>
      expect(screen.getByText(/toolbox\.tools\.qrCodeGenerator\.tooLong/)).toBeInTheDocument(),
    );
  });
});
