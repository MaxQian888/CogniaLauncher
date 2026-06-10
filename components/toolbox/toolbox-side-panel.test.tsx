import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { ToolboxSidePanel } from './toolbox-side-panel';
import type { UnifiedTool } from '@/hooks/toolbox/use-toolbox';

const makeTool = (id: string, name: string): UnifiedTool => ({
  id,
  name,
  description: `${name} description`,
  icon: 'Braces',
  category: 'formatters',
  keywords: [],
  isBuiltIn: true,
  isNew: false,
  isBeta: false,
});

let mockToolboxState: Record<string, unknown> = {};
let mockMarketplaceState: Record<string, unknown> = {};

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    locale: 'en',
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key}:${Object.values(params).join(',')}` : key,
  }),
}));

jest.mock('@/hooks/toolbox/use-toolbox', () => ({
  useToolbox: () => mockToolboxState,
}));

jest.mock('@/hooks/toolbox/use-toolbox-marketplace', () => ({
  useToolboxMarketplace: () => mockMarketplaceState,
}));

jest.mock('@/lib/constants/toolbox', () => ({
  getCategoryMeta: () => ({
    id: 'formatters',
    nameKey: 'toolbox.categories.formatters',
    descriptionKey: '',
    icon: 'Code',
    color: 'bg-blue-500/10',
  }),
}));

jest.mock('@/components/ui/dynamic-icon', () => ({
  DynamicIcon: ({ name }: { name: string }) => <span data-testid={`icon-${name}`} />,
}));

jest.mock('next/link', () => {
  const MockLink = ({ children, ...props }: { children: React.ReactNode; href: string }) => (
    <a {...props}>{children}</a>
  );
  MockLink.displayName = 'MockLink';
  return MockLink;
});

// Radix TabsTrigger activates on mousedown, not click, in jsdom.
function clickTab(label: string) {
  const trigger = screen.getByRole('tab', { name: new RegExp(label) });
  fireEvent.mouseDown(trigger, { button: 0 });
  fireEvent.click(trigger);
}

describe('ToolboxSidePanel', () => {
  beforeEach(() => {
    mockToolboxState = {
      allTools: [makeTool('builtin:a', 'Tool A'), makeTool('builtin:b', 'Tool B')],
      favorites: ['builtin:b'],
      recentToolEntries: [{ id: 'builtin:a', ts: Date.now() - 60_000 }],
      toolUseCounts: { 'builtin:a': 4 },
      hoveredToolId: null,
      toggleFavorite: jest.fn(),
    };
    mockMarketplaceState = {
      featuredListings: [
        { id: 'feat-1', name: 'Featured One', description: 'First featured listing' },
      ],
    };
  });

  it('renders idle hover preview and the four tabs', () => {
    render(<ToolboxSidePanel />);
    expect(screen.getByTestId('toolbox-hover-preview-idle')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /tabs\.recent/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /tabs\.favorites/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /tabs\.featured/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /tabs\.tips/ })).toBeInTheDocument();
  });

  it('shows hovered tool preview after the debounce window', () => {
    jest.useFakeTimers();
    mockToolboxState.hoveredToolId = 'builtin:a';
    render(<ToolboxSidePanel />);
    expect(screen.getByTestId('toolbox-hover-preview-idle')).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(150);
    });
    const preview = screen.getByTestId('toolbox-hover-preview');
    expect(within(preview).getByText('Tool A')).toBeInTheDocument();
    jest.useRealTimers();
  });

  it('lists recent tools with relative time in the recent tab', () => {
    render(<ToolboxSidePanel />);
    const recentPanel = screen.getByTestId('toolbox-side-panel-recent');
    expect(recentPanel).toHaveTextContent('Tool A');
    expect(recentPanel).toHaveTextContent('minute');
  });

  it('opens preview when a recent entry is clicked', () => {
    const onOpenPreview = jest.fn();
    render(<ToolboxSidePanel onOpenPreview={onOpenPreview} />);
    fireEvent.click(screen.getByText('Tool A'));
    expect(onOpenPreview).toHaveBeenCalledWith('builtin:a');
  });

  it('lists favorites in the favorites tab', () => {
    render(<ToolboxSidePanel />);
    clickTab('tabs\\.favorites');
    expect(screen.getByTestId('toolbox-side-panel-favorites')).toHaveTextContent('Tool B');
  });

  it('lists featured marketplace items in the featured tab', () => {
    render(<ToolboxSidePanel />);
    clickTab('tabs\\.featured');
    expect(screen.getByTestId('toolbox-side-panel-featured')).toHaveTextContent('Featured One');
  });

  it('shows empty states per tab', () => {
    mockToolboxState.recentToolEntries = [];
    mockToolboxState.favorites = [];
    mockMarketplaceState.featuredListings = [];
    render(<ToolboxSidePanel />);
    expect(screen.getByText('toolbox.sidePanel.recentEmpty')).toBeInTheDocument();
    clickTab('tabs\\.favorites');
    expect(screen.getByText('toolbox.sidePanel.favoritesEmpty')).toBeInTheDocument();
    clickTab('tabs\\.featured');
    expect(screen.getByText('toolbox.sidePanel.featuredEmpty')).toBeInTheDocument();
  });

  it('exposes the shortcuts entry in the tips tab', () => {
    const onShowShortcuts = jest.fn();
    render(<ToolboxSidePanel onShowShortcuts={onShowShortcuts} />);
    clickTab('tabs\\.tips');
    fireEvent.click(screen.getByTestId('toolbox-side-panel-show-shortcuts'));
    expect(onShowShortcuts).toHaveBeenCalled();
  });

  it('omits the resume card when there is no continuation hint', () => {
    render(<ToolboxSidePanel />);
    expect(screen.queryByTestId('toolbox-side-panel-resume')).toBeNull();
  });

  it('renders a resume card with an open-tool link when the hint has a toolId', () => {
    mockMarketplaceState.continuationHint = {
      kind: 'marketplace-install',
      listingId: 'l1',
      pluginId: 'p1',
      toolId: 'plugin:p1:t1',
      timestamp: 1,
    };
    render(<ToolboxSidePanel />);
    expect(screen.getByTestId('toolbox-side-panel-resume')).toBeInTheDocument();
    expect(screen.getByTestId('toolbox-side-panel-resume-open')).toBeInTheDocument();
    expect(screen.queryByTestId('toolbox-side-panel-resume-manage')).toBeNull();
  });

  it('renders a resume card with a manage-plugin link when the hint has no toolId', () => {
    mockMarketplaceState.continuationHint = {
      kind: 'marketplace-update',
      listingId: 'l1',
      pluginId: 'p1',
      toolId: null,
      timestamp: 1,
    };
    render(<ToolboxSidePanel />);
    expect(screen.getByTestId('toolbox-side-panel-resume')).toBeInTheDocument();
    expect(screen.getByTestId('toolbox-side-panel-resume-manage')).toBeInTheDocument();
    expect(screen.queryByTestId('toolbox-side-panel-resume-open')).toBeNull();
  });
});
