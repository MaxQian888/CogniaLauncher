import { fireEvent, render, screen } from '@testing-library/react';
import ImageBase64Converter from './image-base64-converter';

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

describe('ImageBase64Converter', () => {
  it('renders the file selector in the default encode direction', () => {
    render(<ImageBase64Converter />);
    expect(
      screen.getByText('toolbox.tools.imageBase64Converter.selectFile'),
    ).toBeInTheDocument();
  });

  it('reads a selected image file into a data URI', async () => {
    render(<ImageBase64Converter />);
    const file = new File(['hello'], 'pic.png', { type: 'image/png' });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
    const textarea = await screen.findByDisplayValue(/^data:/);
    expect(textarea).toBeInTheDocument();
  });
});
