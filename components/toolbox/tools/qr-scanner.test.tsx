import { fireEvent, render, screen } from '@testing-library/react';
import QrScanner from './qr-scanner';

// jsqr is decoded via a virtual mock so the test is self-contained regardless of
// whether the package is installed.
jest.mock('jsqr', () => ({ __esModule: true, default: jest.fn() }), { virtual: true });
const jsqrModule = jest.requireMock('jsqr') as { default: jest.Mock };

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({
    copied: false,
    error: null,
    copy: jest.fn(),
    paste: jest.fn().mockResolvedValue(''),
    pasteImage: jest.fn().mockResolvedValue(null),
    clearError: jest.fn(),
  }),
}));

class MockImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  naturalWidth = 8;
  naturalHeight = 8;
  private _src = '';
  set src(value: string) {
    this._src = value;
    Promise.resolve().then(() => this.onload?.());
  }
  get src() {
    return this._src;
  }
}

function pickFile() {
  const file = new File(['qr'], 'code.png', { type: 'image/png' });
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

describe('QrScanner', () => {
  beforeEach(() => {
    jsqrModule.default.mockReset();
    (global as unknown as { Image: typeof MockImage }).Image = MockImage;
    global.URL.createObjectURL = jest.fn(() => 'blob:mock');
    global.URL.revokeObjectURL = jest.fn();
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: () => ({
        drawImage: jest.fn(),
        getImageData: () => ({ data: new Uint8ClampedArray(8 * 8 * 4), width: 8, height: 8 }),
      }),
    });
  });

  it('shows the decoded content when a QR code is found', async () => {
    jsqrModule.default.mockReturnValue({ data: 'decoded!' });
    render(<QrScanner />);
    pickFile();

    expect(await screen.findByDisplayValue('decoded!')).toBeInTheDocument();
  });

  it('reports when no QR code is present in the image', async () => {
    jsqrModule.default.mockReturnValue(null);
    render(<QrScanner />);
    pickFile();

    expect(
      await screen.findByText('toolbox.tools.qrScanner.noQrFound'),
    ).toBeInTheDocument();
  });
});
