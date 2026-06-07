import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VirtualizedDataTable } from './virtualized-data-table';
import type { InstalledPackage } from '@/lib/tauri';

// jsdom has no layout: virtualize everything so all rows render.
jest.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 44,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        key: index,
        start: index * 44,
        size: 44,
      })),
    measureElement: () => {},
  }),
}));

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

const mockTogglePackageSelection = jest.fn();
const mockSetFocusedRowKey = jest.fn();
const mockOpenDetailSheet = jest.fn();

let mockStoreState: Record<string, unknown>;

function baseStoreState(): Record<string, unknown> {
  return {
    focusedRowKey: null,
    setFocusedRowKey: mockSetFocusedRowKey,
    selectedPackages: [] as string[],
    togglePackageSelection: mockTogglePackageSelection,
    openDetailSheet: mockOpenDetailSheet,
    packageDownloadProgress: {} as Record<string, unknown>,
  };
}

jest.mock('@/lib/stores/packages', () => ({
  usePackageStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector(mockStoreState),
}));

function installedPackage(name: string, provider = 'npm'): InstalledPackage {
  return {
    name,
    version: '1.0.0',
    provider,
    install_path: null,
    installed_at: null,
    size: null,
  } as unknown as InstalledPackage;
}

const baseProps = {
  packages: [installedPackage('typescript'), installedPackage('eslint')],
  type: 'installed' as const,
  pinnedPackages: [] as string[],
  bookmarkedPackages: [] as string[],
  installing: [] as string[],
};

describe('VirtualizedDataTable', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStoreState = baseStoreState();
  });

  it('renders virtualized rows', () => {
    render(<VirtualizedDataTable {...baseProps} />);
    expect(screen.getByTestId('table-row-npm:typescript')).toBeInTheDocument();
    expect(screen.getByTestId('table-row-npm:eslint')).toBeInTheDocument();
  });

  it('selection checkboxes toggle through the store', async () => {
    const user = userEvent.setup();
    render(<VirtualizedDataTable {...baseProps} selectable />);

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.length).toBeGreaterThanOrEqual(2);
    await user.click(checkboxes[0]);
    expect(mockTogglePackageSelection).toHaveBeenCalledWith('npm:typescript');
  });

  it('clicking a row focuses it and opens the detail sheet', async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    render(<VirtualizedDataTable {...baseProps} onSelect={onSelect} />);

    await user.click(screen.getByTestId('table-row-npm:typescript'));
    expect(mockSetFocusedRowKey).toHaveBeenCalledWith('npm:typescript');
    expect(onSelect).toHaveBeenCalled();
    expect(mockOpenDetailSheet).toHaveBeenCalledWith(
      expect.objectContaining({ packageName: 'typescript', provider: 'npm' }),
    );
  });

  it('shows the download-delegation progress chip when in flight', () => {
    mockStoreState.packageDownloadProgress = {
      'npm:typescript': {
        taskId: 't1',
        package: 'typescript',
        provider: 'npm',
        version: '1.0.0',
        percent: 42.4,
        downloadedBytes: 42,
        totalBytes: 100,
        speedBps: 1,
      },
    };
    render(<VirtualizedDataTable {...baseProps} />);
    expect(
      screen.getByTestId('table-download-progress-npm:typescript'),
    ).toHaveTextContent('42%');
    expect(
      screen.queryByTestId('table-download-progress-npm:eslint'),
    ).not.toBeInTheDocument();
  });
});
