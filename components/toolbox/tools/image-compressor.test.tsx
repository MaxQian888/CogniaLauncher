import { fireEvent, render, screen } from '@testing-library/react';
import ImageCompressor from './image-compressor';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

// jsdom has no real image decoder — fire onload on the next microtask so the
// component's compression effect runs, like a real (instant) image decode.
class MockImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  naturalWidth = 10;
  naturalHeight = 10;
  private _src = '';
  set src(value: string) {
    this._src = value;
    Promise.resolve().then(() => this.onload?.());
  }
  get src() {
    return this._src;
  }
}

function pickFile(file: File) {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

describe('ImageCompressor', () => {
  let toBlobImpl: (cb: (blob: Blob | null) => void) => void;

  beforeEach(() => {
    toBlobImpl = (cb) => cb(new Blob(['x'])); // 1-byte compressed result
    (global as unknown as { Image: typeof MockImage }).Image = MockImage;
    global.URL.createObjectURL = jest.fn(() => 'blob:mock');
    global.URL.revokeObjectURL = jest.fn();
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: () => ({ drawImage: jest.fn() }),
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      value: (cb: (blob: Blob | null) => void) => toBlobImpl(cb),
    });
  });

  it('shows compressed size and savings after picking an image', async () => {
    render(<ImageCompressor />);
    pickFile(new File(['x'.repeat(4000)], 'photo.png', { type: 'image/png' }));

    expect(
      await screen.findByText('toolbox.tools.imageCompressor.savings'),
    ).toBeInTheDocument();
    // Original + compressed KB readouts are rendered directly (not via t params).
    expect(screen.getAllByText(/KB/).length).toBeGreaterThanOrEqual(2);
  });

  it('shows an error when encoding produces no blob', async () => {
    toBlobImpl = (cb) => cb(null);
    render(<ImageCompressor />);
    pickFile(new File(['x'.repeat(4000)], 'photo.png', { type: 'image/png' }));

    expect(
      await screen.findByText('toolbox.tools.imageCompressor.compressError'),
    ).toBeInTheDocument();
  });

  it('reports canvas encoding as unsupported when toBlob is missing', () => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      value: undefined,
    });
    render(<ImageCompressor />);

    expect(
      screen.getByText('toolbox.tools.imageCompressor.unsupported'),
    ).toBeInTheDocument();
  });
});
