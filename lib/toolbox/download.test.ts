import { downloadDataUrl, downloadTextFile, downloadViaBlob } from './download';

const isTauriMock = jest.fn(() => false);
const writeToolOutputMock = jest.fn();

jest.mock('@/lib/tauri', () => ({
  isTauri: () => isTauriMock(),
  toolboxWriteToolOutput: (...args: unknown[]) => writeToolOutputMock(...args),
}));

describe('toolbox download utilities', () => {
  let clickSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    isTauriMock.mockReturnValue(false);
    Object.defineProperty(URL, 'createObjectURL', {
      value: jest.fn(() => 'blob:mock'),
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: jest.fn(), writable: true });
    clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    clickSpy.mockRestore();
  });

  it('downloadViaBlob creates, clicks, and revokes a temporary object URL', () => {
    downloadViaBlob('{"a":1}', 'payload.json');

    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock');
    // The temporary anchor must not remain in the document.
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('downloadTextFile falls back to a Blob download on web and returns the file name', async () => {
    const result = await downloadTextFile('content', 'export.json');

    expect(result).toBe('export.json');
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(writeToolOutputMock).not.toHaveBeenCalled();
  });

  it('downloadTextFile uses the Blob fallback when the native dialog is unavailable on desktop', async () => {
    // isTauri true but @tauri-apps/plugin-dialog cannot be imported in jsdom,
    // so the desktop branch must fall through to the Blob path.
    isTauriMock.mockReturnValue(true);

    const result = await downloadTextFile('content', 'export.json');

    expect(result).toBe('export.json');
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('downloadDataUrl clicks a temporary anchor pointing at the given URL', () => {
    downloadDataUrl('data:image/png;base64,abc', 'image.png');

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a[download]')).toBeNull();
  });
});
