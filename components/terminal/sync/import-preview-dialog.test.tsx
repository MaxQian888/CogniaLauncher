import { render, screen, fireEvent } from '@testing-library/react';
import { ImportPreviewDialog } from './import-preview-dialog';
import type { SyncPreview } from '@/types/terminal';

const t = (key: string, params?: Record<string, string | number>) =>
  params ? `${key}:${JSON.stringify(params)}` : key;

function makePreview(overrides: Partial<SyncPreview> = {}): SyncPreview {
  return {
    sourceId: 'windows-terminal',
    configPath: 'C:/settings.json',
    toAdd: [
      {
        name: 'PowerShell',
        guid: '{g1}',
        kind: 'add',
        targetProfileId: null,
        source: 'windowsTerminal',
        summary: 'Add PowerShell',
      },
    ],
    toUpdate: [
      {
        name: 'Cmd',
        guid: '{g2}',
        kind: 'update',
        targetProfileId: 'p-2',
        source: 'windowsTerminal',
        summary: 'Update Cmd',
      },
    ],
    conflicts: [
      {
        name: 'Bash',
        guid: null,
        kind: 'conflict',
        targetProfileId: 'p-3',
        source: 'windowsTerminal',
        summary: 'Name conflict',
      },
    ],
    ...overrides,
  };
}

describe('ImportPreviewDialog', () => {
  it('renders add/update/conflict entries', () => {
    render(
      <ImportPreviewDialog
        open
        preview={makePreview()}
        loading={false}
        onApply={jest.fn()}
        onCancel={jest.fn()}
        t={t}
      />,
    );
    expect(screen.getByText('PowerShell')).toBeInTheDocument();
    expect(screen.getByText('Cmd')).toBeInTheDocument();
    expect(screen.getByText('Bash')).toBeInTheDocument();
  });

  it('default-selects add/update entries and applies their keys', () => {
    const onApply = jest.fn();
    render(
      <ImportPreviewDialog
        open
        preview={makePreview()}
        loading={false}
        onApply={onApply}
        onCancel={jest.fn()}
        t={t}
      />,
    );
    fireEvent.click(screen.getByText('terminal.syncApply'));
    // add (guid {g1}) + update (guid {g2}) selected by default; conflict not.
    expect(onApply).toHaveBeenCalledTimes(1);
    const selected = onApply.mock.calls[0][0];
    expect(selected).toEqual(expect.arrayContaining(['{g1}', '{g2}']));
    expect(selected).not.toContain('Bash');
  });

  it('shows empty state when there is nothing to import', () => {
    render(
      <ImportPreviewDialog
        open
        preview={makePreview({ toAdd: [], toUpdate: [], conflicts: [] })}
        loading={false}
        onApply={jest.fn()}
        onCancel={jest.fn()}
        t={t}
      />,
    );
    expect(screen.getByText('terminal.syncNoChanges')).toBeInTheDocument();
  });

  it('invokes onCancel', () => {
    const onCancel = jest.fn();
    render(
      <ImportPreviewDialog
        open
        preview={makePreview()}
        loading={false}
        onApply={jest.fn()}
        onCancel={onCancel}
        t={t}
      />,
    );
    fireEvent.click(screen.getByText('terminal.syncCancel'));
    expect(onCancel).toHaveBeenCalled();
  });
});
