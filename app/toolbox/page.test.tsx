import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ToolboxPage from './page';
import { useKeyboardShortcuts } from '@/hooks/shared/use-keyboard-shortcuts';

let mockIsDesktop = true;
let mockFetchPlugins = jest.fn();
const mockPush = jest.fn();
const createTool = (index: number) => ({
  id: `builtin:tool-${index}`,
  name: `Tool ${index}`,
  description: `Tool description ${index}`,
  icon: 'Wrench',
  category: 'developer',
  keywords: [],
  isBuiltIn: true,
  isNew: false,
  isBeta: false,
});
const createToolboxState = (overrides: Record<string, unknown> = {}) => ({
  filteredTools: [],
  allTools: [],
  excludedTools: [],
  categoryToolCounts: new Map<string, number>(),
  totalToolCount: 0,
  newToolsCount: 0,
  builtInCount: 0,
  pluginCount: 0,
  recentSevenDayCount: 0,
  dynamicCategories: [],
  isDesktop: mockIsDesktop,
  favorites: [],
  recentTools: [],
  recentToolEntries: [],
  recentTimestampMap: new Map<string, number>(),
  mostUsedCount: 0,
  toolUseCounts: {},
  assistancePanels: {
    history: { collapsed: false, hidden: false },
    featured: { collapsed: false, hidden: false },
  },
  viewMode: 'grid' as const,
  selectedCategory: 'all' as const,
  chipFilter: 'all' as const,
  searchQuery: '',
  activeToolId: null,
  hoveredToolId: null,
  toggleFavorite: jest.fn(),
  addRecent: jest.fn(),
  clearRecentTools: jest.fn(),
  clearFavorites: jest.fn(),
  setViewMode: jest.fn(),
  setCategory: jest.fn(),
  setChipFilter: jest.fn(),
  setSearchQuery: jest.fn(),
  setActiveToolId: jest.fn(),
  setHoveredToolId: jest.fn(),
  setAssistancePanelCollapsed: jest.fn(),
  hideAssistancePanel: jest.fn(),
  restoreAssistancePanel: jest.fn(),
  restoreAllAssistancePanels: jest.fn(),
  ...overrides,
});
let mockToolboxState = createToolboxState();

const createSelectionState = (overrides: Record<string, unknown> = {}) => ({
  isSelecting: false,
  selectedToolIds: [] as string[],
  enterSelection: jest.fn(),
  exitSelection: jest.fn(),
  toggleSelected: jest.fn(),
  selectAll: jest.fn(),
  clearSelection: jest.fn(),
  bulkFavorite: jest.fn(),
  bulkUnfavorite: jest.fn(),
  bulkExportSelection: jest.fn(),
  ...overrides,
});
let mockSelectionState = createSelectionState();

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock('@/hooks/shared/use-keyboard-shortcuts', () => ({
  useKeyboardShortcuts: jest.fn(),
}));

jest.mock('@/hooks/plugins/use-plugins', () => ({
  usePlugins: () => ({
    fetchPlugins: mockFetchPlugins,
  }),
}));

jest.mock('@/hooks/toolbox/use-toolbox', () => ({
  useToolbox: () => mockToolboxState,
}));

jest.mock('@/hooks/toolbox/use-toolbox-selection', () => ({
  useToolboxSelection: () => mockSelectionState,
}));

jest.mock('@/hooks/toolbox/use-toolbox-recommendations', () => ({
  useToolboxRecommendations: () => ({
    similar: jest.fn(() => []),
    mostUsed: jest.fn(() => []),
    newest: jest.fn(() => []),
  }),
}));

jest.mock('@/components/layout/page-header', () => ({
  PageHeader: ({
    title,
    description,
    actions,
  }: {
    title: string;
    description?: string;
    actions?: React.ReactNode;
  }) => (
    <header>
      <h1>{title}</h1>
      <p>{description}</p>
      {actions}
    </header>
  ),
}));

jest.mock('@/components/toolbox', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  const ToolSearchBar = ReactModule.forwardRef(
    (
      {
        value,
      }: {
        value: string;
      },
      ref: React.ForwardedRef<{ focus: () => void }>,
    ) => {
      ReactModule.useImperativeHandle(ref, () => ({
        focus: () => undefined,
      }));
      return <input value={value} readOnly />;
    },
  );
  ToolSearchBar.displayName = 'ToolSearchBar';

  return {
    ToolGrid: ({
      tools,
      onOpen,
      onOpenFullPage,
    }: {
      tools: Array<{ id: string }>;
      onOpen: (id: string) => void;
      onOpenFullPage?: (id: string) => void;
    }) => (
      <div data-testid="tool-grid" data-tool-count={tools.length}>
        {tools.length > 0 && (
          <>
            <button
              type="button"
              data-testid="open-first-tool"
              onClick={() => onOpen(tools[0].id)}
            >
              open first tool
            </button>
            <button
              type="button"
              data-testid="open-first-tool-full"
              onClick={() => onOpenFullPage?.(tools[0].id)}
            >
              open first tool full page
            </button>
          </>
        )}
      </div>
    ),
    ToolCategoryNav: () => <div data-testid="category-nav" />,
    ToolSearchBar,
    ToolEmptyState: ({ type }: { type: string }) => (
      <div data-testid="empty-state" data-empty-type={type} />
    ),
  };
});

jest.mock('@/components/toolbox/tool-mobile-category-nav', () => ({
  ToolMobileCategoryNav: () => <div data-testid="mobile-nav" />,
}));

jest.mock('@/components/toolbox/tool-detail-panel', () => ({
  ToolDetailPanel: ({
    tool,
    open,
  }: {
    tool: { id: string } | null;
    open: boolean;
  }) => (
    <div data-testid="detail-panel" data-open={open} data-tool-id={tool?.id ?? ''} />
  ),
}));

jest.mock('@/components/toolbox/toolbox-kpi-strip', () => ({
  ToolboxKpiStrip: (props: { totalTools: number; onJumpFavorites?: () => void }) => (
    <div data-testid="kpi-strip" data-total={props.totalTools}>
      <button
        type="button"
        data-testid="kpi-jump-favorites"
        onClick={props.onJumpFavorites}
      >
        jump favorites
      </button>
    </div>
  ),
}));

jest.mock('@/components/toolbox/toolbox-chip-filter', () => ({
  ToolboxChipFilter: (props: {
    chipFilter: string;
    onChipFilterChange: (next: string) => void;
  }) => (
    <div data-testid="chip-filter" data-chip={props.chipFilter}>
      <button
        type="button"
        data-testid="chip-set-new"
        onClick={() => props.onChipFilterChange('new')}
      >
        set new
      </button>
    </div>
  ),
}));

jest.mock('@/components/toolbox/toolbox-side-panel', () => ({
  ToolboxSidePanel: (props: { onOpenPreview?: (id: string) => void }) => (
    <div data-testid="side-panel">
      <button
        type="button"
        data-testid="side-panel-open-preview"
        onClick={() => props.onOpenPreview?.('builtin:tool-1')}
      >
        preview from side panel
      </button>
    </div>
  ),
}));

jest.mock('@/components/toolbox/toolbox-batch-toolbar', () => ({
  ToolboxBatchToolbar: ({ visibleToolIds }: { visibleToolIds: string[] }) => (
    <div data-testid="batch-toolbar" data-visible-count={visibleToolIds.length} />
  ),
}));

jest.mock('@/components/toolbox/toolbox-import-export-dialog', () => ({
  ToolboxImportExportDialog: ({
    open,
    defaultTab,
  }: {
    open: boolean;
    defaultTab?: string;
  }) => (
    <div data-testid="import-export-dialog" data-open={open} data-tab={defaultTab} />
  ),
}));

jest.mock('@/components/ui/keyboard-help-dialog', () => ({
  KeyboardHelpDialog: ({ open }: { open: boolean }) => (
    <div data-testid="keyboard-help-dialog" data-open={open} />
  ),
}));

jest.mock('next/link', () => {
  const MockLink = ({ children, ...props }: { children: React.ReactNode; href: string }) => (
    <a {...props}>{children}</a>
  );
  MockLink.displayName = 'MockLink';
  return MockLink;
});

describe('ToolboxPage plugin bootstrap', () => {
  beforeEach(() => {
    mockIsDesktop = true;
    mockFetchPlugins = jest.fn();
    mockToolboxState = createToolboxState();
    mockSelectionState = createSelectionState();
    jest.clearAllMocks();
  });

  it('fetches plugins only once on desktop across rerenders', () => {
    const firstFetch = jest.fn();
    const secondFetch = jest.fn();
    mockFetchPlugins = firstFetch;

    const { rerender } = render(<ToolboxPage />);
    expect(firstFetch).toHaveBeenCalledTimes(1);

    mockFetchPlugins = secondFetch;
    rerender(<ToolboxPage />);

    expect(firstFetch).toHaveBeenCalledTimes(1);
    expect(secondFetch).not.toHaveBeenCalled();
  });

  it('does not auto-fetch plugins outside desktop mode', () => {
    mockIsDesktop = false;
    mockToolboxState = createToolboxState({ isDesktop: false });
    render(<ToolboxPage />);
    expect(mockFetchPlugins).not.toHaveBeenCalled();
  });

  it('registers the search shortcut with locale-driven description metadata', () => {
    render(<ToolboxPage />);

    expect(useKeyboardShortcuts).toHaveBeenCalledWith(
      expect.objectContaining({
        shortcuts: expect.arrayContaining([
          expect.objectContaining({
            key: '/',
            description: 'Focus search',
          }),
        ]),
      }),
    );
  });

  it('registers roving navigation and action shortcuts', () => {
    render(<ToolboxPage />);

    const registered = (useKeyboardShortcuts as jest.Mock).mock.calls[0][0].shortcuts;
    const keys = registered.map((s: { key: string; ctrlKey?: boolean }) =>
      s.ctrlKey ? `ctrl+${s.key}` : s.key,
    );
    expect(keys).toEqual(
      expect.arrayContaining([
        '/',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Enter',
        'ctrl+Enter',
        'f',
        'Escape',
        '?',
        '1',
        '9',
        'ctrl+a',
      ]),
    );
  });

  it('keeps page container non-scrollable and list container scrollable', () => {
    render(<ToolboxPage />);

    const pageRoot = screen.getByTestId('toolbox-page-root');
    const contentShell = screen.getByTestId('toolbox-content-shell');
    const listScrollArea = screen.getByTestId('toolbox-list-scroll-area');

    expect(pageRoot.className).toContain('h-full');
    expect(pageRoot.className).toContain('overflow-hidden');
    expect(pageRoot.className).not.toContain('overflow-y-auto');

    expect(contentShell.className).toContain('min-h-0');
    expect(contentShell.className).toContain('overflow-hidden');

    expect(listScrollArea.className).toContain('min-h-0');
    expect(listScrollArea.className).toContain('overflow-y-auto');
  });

  it('uses dense toolbar clusters for header actions to keep controls aligned', () => {
    render(<ToolboxPage />);

    const headerToolbar = screen.getByTestId('toolbox-header-toolbar');
    const marketGroup = screen.getByTestId('toolbox-header-market-group');
    const pluginsGroup = screen.getByTestId('toolbox-header-plugins-group');
    const viewGroup = screen.getByTestId('toolbox-header-view-group');
    const gridToggle = screen.getByLabelText('toolbox.viewMode.grid');
    const listToggle = screen.getByLabelText('toolbox.viewMode.list');

    expect(headerToolbar.className).toContain('flex-wrap');
    expect(marketGroup).toHaveAttribute('data-slot', 'toolbar-cluster');
    expect(pluginsGroup).toHaveAttribute('data-slot', 'toolbar-cluster');
    expect(viewGroup).toHaveAttribute('data-slot', 'toolbar-cluster');
    expect(gridToggle.className).toContain('h-9');
    expect(gridToggle.className).toContain('w-9');
    expect(listToggle.className).toContain('h-9');
    expect(listToggle.className).toContain('w-9');
  });

  it('keeps empty state reachable inside the list scroll area', () => {
    mockToolboxState = createToolboxState({ selectedCategory: 'favorites' });
    render(<ToolboxPage />);

    const listScrollArea = screen.getByTestId('toolbox-list-scroll-area');
    const emptyState = screen.getByTestId('empty-state');

    expect(emptyState).toBeInTheDocument();
    expect(emptyState).toHaveAttribute('data-empty-type', 'no-favorites');
    expect(listScrollArea).toContainElement(emptyState);
  });

  it('keeps long tool lists inside the dedicated list scroll area', () => {
    const manyTools = Array.from({ length: 120 }, (_, index) => createTool(index + 1));
    mockToolboxState = createToolboxState({
      filteredTools: manyTools,
      allTools: manyTools,
      totalToolCount: manyTools.length,
      categoryToolCounts: new Map([['developer', manyTools.length]]),
    });

    render(<ToolboxPage />);

    const listScrollArea = screen.getByTestId('toolbox-list-scroll-area');
    const toolGrid = screen.getByTestId('tool-grid');

    expect(toolGrid).toHaveAttribute('data-tool-count', String(manyTools.length));
    expect(listScrollArea.className).toContain('overflow-y-auto');
    expect(screen.queryByTestId('empty-state')).not.toBeInTheDocument();
  });

  it('opens the side preview panel when a tool card is clicked', () => {
    mockToolboxState = createToolboxState({
      filteredTools: [createTool(1)],
      allTools: [createTool(1)],
    });
    render(<ToolboxPage />);

    expect(screen.getByTestId('detail-panel')).toHaveAttribute('data-open', 'false');

    fireEvent.click(screen.getByTestId('open-first-tool'));

    const panel = screen.getByTestId('detail-panel');
    expect(panel).toHaveAttribute('data-open', 'true');
    expect(panel).toHaveAttribute('data-tool-id', 'builtin:tool-1');
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('navigates to the full detail route on double-click open', () => {
    mockToolboxState = createToolboxState({
      filteredTools: [createTool(1)],
      allTools: [createTool(1)],
    });
    render(<ToolboxPage />);

    fireEvent.click(screen.getByTestId('open-first-tool-full'));

    expect(mockPush).toHaveBeenCalledWith('/toolbox/tool?id=builtin%3Atool-1');
  });

  it('renders the new layout sections: KPI strip, chip filter, side panel, batch toolbar', () => {
    mockToolboxState = createToolboxState({ totalToolCount: 17 });
    render(<ToolboxPage />);

    expect(screen.getByTestId('kpi-strip')).toHaveAttribute('data-total', '17');
    expect(screen.getByTestId('chip-filter')).toBeInTheDocument();
    expect(screen.getByTestId('side-panel')).toBeInTheDocument();
    expect(screen.getByTestId('batch-toolbar')).toBeInTheDocument();
    expect(screen.getByTestId('keyboard-help-dialog')).toHaveAttribute('data-open', 'false');
  });

  it('KPI favorites jump sets the favorites category and resets chip filter', () => {
    const setCategory = jest.fn();
    const setChipFilter = jest.fn();
    mockToolboxState = createToolboxState({ setCategory, setChipFilter });
    render(<ToolboxPage />);

    fireEvent.click(screen.getByTestId('kpi-jump-favorites'));

    expect(setCategory).toHaveBeenCalledWith('favorites');
    expect(setChipFilter).toHaveBeenCalledWith('all');
  });

  it('chip filter change is forwarded to the store', () => {
    const setChipFilter = jest.fn();
    mockToolboxState = createToolboxState({ setChipFilter });
    render(<ToolboxPage />);

    fireEvent.click(screen.getByTestId('chip-set-new'));

    expect(setChipFilter).toHaveBeenCalledWith('new');
  });

  it('selection toggle button enters and exits selection mode', () => {
    render(<ToolboxPage />);
    fireEvent.click(screen.getByTestId('toolbox-toggle-selection'));
    expect(mockSelectionState.enterSelection).toHaveBeenCalledTimes(1);

    mockSelectionState = createSelectionState({ isSelecting: true });
    render(<ToolboxPage />);
    const exitButtons = screen.getAllByTestId('toolbox-toggle-selection');
    fireEvent.click(exitButtons[exitButtons.length - 1]);
    expect(mockSelectionState.exitSelection).toHaveBeenCalledTimes(1);
  });

  it('opens the import/export dialog from the more menu', () => {
    render(<ToolboxPage />);

    expect(screen.getByTestId('import-export-dialog')).toHaveAttribute('data-open', 'false');

    // Radix DropdownMenu opens via keyboard activation in jsdom.
    const trigger = screen.getByTestId('toolbox-more-menu');
    fireEvent.keyDown(trigger, { key: 'Enter' });
    const exportItem = screen.getByTestId('toolbox-menu-export');
    fireEvent.click(exportItem);

    expect(screen.getByTestId('import-export-dialog')).toHaveAttribute('data-open', 'true');
    expect(screen.getByTestId('import-export-dialog')).toHaveAttribute('data-tab', 'export');
  });

  it('applies the ?category= URL param once on mount', () => {
    const setCategory = jest.fn();
    mockToolboxState = createToolboxState({ setCategory });
    window.history.replaceState(null, '', '/toolbox?category=formatters');

    render(<ToolboxPage />);

    expect(setCategory).toHaveBeenCalledWith('formatters');
    window.history.replaceState(null, '', '/toolbox');
  });

  it('ignores invalid ?category= URL params', () => {
    const setCategory = jest.fn();
    mockToolboxState = createToolboxState({ setCategory });
    window.history.replaceState(null, '', '/toolbox?category=__nope__');

    render(<ToolboxPage />);

    expect(setCategory).not.toHaveBeenCalled();
    window.history.replaceState(null, '', '/toolbox');
  });

  it('uses the upgraded amber styling for the excluded tools alert', () => {
    mockToolboxState = createToolboxState({
      excludedTools: [
        { toolId: 'plugin:x:y', pluginId: 'x', name: 'Broken Tool', reason: 'denied' },
      ],
    });
    render(<ToolboxPage />);

    expect(screen.getByText('toolbox.plugin.excludedToolsTitle')).toBeInTheDocument();
    expect(screen.getByTestId('toolbox-excluded-view-reason')).toBeInTheDocument();
  });
});
