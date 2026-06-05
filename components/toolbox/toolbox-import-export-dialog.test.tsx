import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToolboxImportExportDialog } from './toolbox-import-export-dialog';
import { useToolboxStore } from '@/lib/stores/toolbox';
import { TOOLBOX_CONFIG_PAYLOAD_VERSION } from '@/lib/toolbox/import-export-schema';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key}:${Object.values(params).join(',')}` : key,
  }),
}));

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

jest.mock('@/lib/tauri', () => ({
  isTauri: () => false,
  toolboxWriteToolOutput: jest.fn(),
}));

const VALID_PAYLOAD = JSON.stringify({
  version: TOOLBOX_CONFIG_PAYLOAD_VERSION,
  exportedAt: '2026-06-04T00:00:00.000Z',
  favorites: ['builtin:a', 'builtin:b'],
});

// Radix TabsTrigger activates on mousedown in jsdom.
function clickTab(testid: string) {
  const trigger = screen.getByTestId(testid);
  fireEvent.mouseDown(trigger, { button: 0 });
  fireEvent.click(trigger);
}

describe('ToolboxImportExportDialog', () => {
  const onOpenChange = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useToolboxStore.setState({
      favorites: ['builtin:seed'],
      recentTools: [],
      toolUseCounts: {},
      toolPreferences: {},
      viewMode: 'grid',
    });
  });

  it('renders export preview JSON for the current store', () => {
    render(<ToolboxImportExportDialog open onOpenChange={onOpenChange} />);
    const preview = screen.getByTestId('toolbox-export-preview') as HTMLTextAreaElement;
    expect(preview.value).toContain('"builtin:seed"');
    expect(preview.value).toContain(`"version": ${TOOLBOX_CONFIG_PAYLOAD_VERSION}`);
  });

  it('updates export preview when a section is unchecked', () => {
    render(<ToolboxImportExportDialog open onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByLabelText('toolbox.importExport.sections.favorites'));
    const preview = screen.getByTestId('toolbox-export-preview') as HTMLTextAreaElement;
    expect(preview.value).not.toContain('"favorites"');
  });

  it('shows validation errors for invalid import text', () => {
    render(
      <ToolboxImportExportDialog open onOpenChange={onOpenChange} defaultTab="import" />,
    );
    fireEvent.change(screen.getByTestId('toolbox-import-textarea'), {
      target: { value: '{not json' },
    });
    expect(screen.getByTestId('toolbox-import-errors')).toHaveTextContent('invalid JSON');
    expect(screen.getByTestId('toolbox-import-apply')).toBeDisabled();
  });

  it('shows section summary for a valid payload', () => {
    render(
      <ToolboxImportExportDialog open onOpenChange={onOpenChange} defaultTab="import" />,
    );
    fireEvent.change(screen.getByTestId('toolbox-import-textarea'), {
      target: { value: VALID_PAYLOAD },
    });
    const summary = screen.getByTestId('toolbox-import-summary');
    expect(summary).toHaveTextContent('toolbox.importExport.sections.favorites (2)');
    expect(screen.getByTestId('toolbox-import-apply')).toBeEnabled();
  });

  it('applies the imported payload to the store and closes', async () => {
    render(
      <ToolboxImportExportDialog open onOpenChange={onOpenChange} defaultTab="import" />,
    );
    fireEvent.change(screen.getByTestId('toolbox-import-textarea'), {
      target: { value: VALID_PAYLOAD },
    });
    fireEvent.click(screen.getByTestId('toolbox-import-apply'));
    await waitFor(() => {
      expect(useToolboxStore.getState().favorites).toEqual(['builtin:a', 'builtin:b']);
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('switches between export and import tabs', () => {
    render(<ToolboxImportExportDialog open onOpenChange={onOpenChange} />);
    expect(screen.getByTestId('toolbox-export-preview')).toBeInTheDocument();
    clickTab('toolbox-ie-tab-import');
    expect(screen.getByTestId('toolbox-import-textarea')).toBeInTheDocument();
  });
});
