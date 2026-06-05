import { render, screen, fireEvent } from '@testing-library/react';
import { ToolEmptyState } from './tool-empty-state';

jest.mock('@/components/ui/dynamic-icon', () => ({
  DynamicIcon: ({ name }: { name: string }) => <span data-testid={`icon-${name}`} />,
}));

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'toolbox.empty.noResultsTitle': 'No Results',
        'toolbox.empty.noResultsDesc': 'Try a different search term',
        'toolbox.empty.noFavoritesTitle': 'No Favorites',
        'toolbox.empty.noFavoritesDesc': 'Star a tool to add it here',
        'toolbox.empty.noRecentTitle': 'No Recent Tools',
        'toolbox.empty.noRecentDesc': 'Tools you use will appear here',
      };
      return map[key] || key;
    },
  }),
}));

describe('ToolEmptyState', () => {
  it('renders no-results state', () => {
    render(<ToolEmptyState type="no-results" />);
    expect(screen.getByText('No Results')).toBeInTheDocument();
    expect(screen.getByText('Try a different search term')).toBeInTheDocument();
  });

  it('renders no-favorites state', () => {
    render(<ToolEmptyState type="no-favorites" />);
    expect(screen.getByText('No Favorites')).toBeInTheDocument();
    expect(screen.getByText('Star a tool to add it here')).toBeInTheDocument();
  });

  it('renders no-recent state', () => {
    render(<ToolEmptyState type="no-recent" />);
    expect(screen.getByText('No Recent Tools')).toBeInTheDocument();
    expect(screen.getByText('Tools you use will appear here')).toBeInTheDocument();
  });

  it('uses full-height layout classes so empty content stays reachable in scroll area', () => {
    render(<ToolEmptyState type="no-results" />);
    const wrapper = screen.getByTestId('tool-empty-state');
    expect(wrapper.className).toContain('min-h-full');
    expect(wrapper.className).toContain('justify-center');
  });

  describe('recommendations', () => {
    const recommendations = [
      {
        id: 'builtin:json-formatter',
        name: 'JSON Formatter',
        description: 'Format JSON',
        icon: 'Braces',
        category: 'formatters',
        keywords: [],
        isBuiltIn: true,
        isNew: false,
        isBeta: false,
      },
    ];

    it('renders recommended tools when provided', () => {
      render(<ToolEmptyState type="no-results" recommendations={recommendations} />);
      expect(screen.getByTestId('tool-empty-state-recommendations')).toBeInTheDocument();
      expect(screen.getByText('JSON Formatter')).toBeInTheDocument();
    });

    it('invokes onOpenRecommendation on click', () => {
      const onOpenRecommendation = jest.fn();
      render(
        <ToolEmptyState
          type="no-results"
          recommendations={recommendations}
          onOpenRecommendation={onOpenRecommendation}
        />,
      );
      fireEvent.click(
        screen.getByTestId('tool-empty-recommendation-builtin:json-formatter'),
      );
      expect(onOpenRecommendation).toHaveBeenCalledWith('builtin:json-formatter');
    });

    it('omits the recommendation block when the list is empty', () => {
      render(<ToolEmptyState type="no-results" recommendations={[]} />);
      expect(
        screen.queryByTestId('tool-empty-state-recommendations'),
      ).not.toBeInTheDocument();
    });
  });
});
