import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToolCopyField } from './tool-copy-field';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

const writeClipboard = jest.fn().mockResolvedValue(undefined);
jest.mock('@/lib/clipboard', () => ({
  writeClipboard: (...args: unknown[]) => writeClipboard(...args),
  readClipboard: jest.fn(),
  writeClipboardImage: jest.fn(),
  readClipboardImage: jest.fn(),
  clearClipboard: jest.fn(),
}));

describe('ToolCopyField', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    writeClipboard.mockResolvedValue(undefined);
  });

  it('renders label and value', () => {
    render(<ToolCopyField label="SHA-256" value="abc123" data-testid="field" />);

    expect(screen.getByText('SHA-256')).toBeInTheDocument();
    expect(screen.getByText('abc123')).toBeInTheDocument();
  });

  it('copies the value and shows transient feedback', async () => {
    render(<ToolCopyField value="abc123" />);

    fireEvent.click(screen.getByRole('button', { name: /toolbox\.actions\.copy/ }));

    await waitFor(() => {
      expect(writeClipboard).toHaveBeenCalledWith('abc123');
      expect(screen.getByText('toolbox.actions.copied')).toBeInTheDocument();
    });
  });

  it('disables the copy button for an empty value', () => {
    render(<ToolCopyField value="" />);

    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('surfaces a recoverable clipboard error instead of throwing', async () => {
    writeClipboard.mockRejectedValueOnce(new Error('denied'));

    render(<ToolCopyField value="abc123" />);
    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(screen.getByText('denied')).toBeInTheDocument();
    });
    // Value remains rendered — the failure is recoverable.
    expect(screen.getByText('abc123')).toBeInTheDocument();
  });
});
