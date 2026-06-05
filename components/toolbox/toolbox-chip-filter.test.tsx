import { render, screen, fireEvent } from '@testing-library/react';
import { ToolboxChipFilter } from './toolbox-chip-filter';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

describe('ToolboxChipFilter', () => {
  const defaultProps = {
    selectedCategory: 'all' as const,
    chipFilter: 'all' as const,
    onCategoryChange: jest.fn(),
    onChipFilterChange: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders all 8 chips', () => {
    render(<ToolboxChipFilter {...defaultProps} />);
    for (const key of [
      'all',
      'favorites',
      'recent',
      'most-used',
      'new',
      'beta',
      'builtin',
      'plugin',
    ]) {
      expect(screen.getByTestId(`toolbox-chip-${key}`)).toBeInTheDocument();
    }
  });

  it('marks the "all" chip active by default', () => {
    render(<ToolboxChipFilter {...defaultProps} />);
    expect(screen.getByTestId('toolbox-chip-all')).toHaveAttribute(
      'data-active',
      'true',
    );
    expect(screen.getByTestId('toolbox-chip-new')).toHaveAttribute(
      'data-active',
      'false',
    );
  });

  it('category-driven chips call onCategoryChange and reset chip filter', () => {
    render(<ToolboxChipFilter {...defaultProps} />);
    fireEvent.click(screen.getByTestId('toolbox-chip-favorites'));
    expect(defaultProps.onCategoryChange).toHaveBeenCalledWith('favorites');
    expect(defaultProps.onChipFilterChange).toHaveBeenCalledWith('all');
  });

  it('chip-driven chips call onChipFilterChange only', () => {
    render(<ToolboxChipFilter {...defaultProps} />);
    fireEvent.click(screen.getByTestId('toolbox-chip-new'));
    expect(defaultProps.onChipFilterChange).toHaveBeenCalledWith('new');
    expect(defaultProps.onCategoryChange).not.toHaveBeenCalled();
  });

  it('reflects active state from chipFilter prop', () => {
    render(<ToolboxChipFilter {...defaultProps} chipFilter="plugin" />);
    expect(screen.getByTestId('toolbox-chip-plugin')).toHaveAttribute(
      'data-active',
      'true',
    );
  });

  it('reflects active state from selectedCategory prop', () => {
    render(<ToolboxChipFilter {...defaultProps} selectedCategory="recent" />);
    expect(screen.getByTestId('toolbox-chip-recent')).toHaveAttribute(
      'data-active',
      'true',
    );
    expect(screen.getByTestId('toolbox-chip-all')).toHaveAttribute(
      'data-active',
      'false',
    );
  });

  it('shows counts when provided (except for "all")', () => {
    render(
      <ToolboxChipFilter
        {...defaultProps}
        counts={{ all: 20, favorites: 5, new: 2 }}
      />,
    );
    expect(screen.getByTestId('toolbox-chip-favorites')).toHaveTextContent('5');
    expect(screen.getByTestId('toolbox-chip-new')).toHaveTextContent('2');
    expect(screen.getByTestId('toolbox-chip-all')).not.toHaveTextContent('20');
  });

  it('hides clear button in default state', () => {
    render(<ToolboxChipFilter {...defaultProps} />);
    expect(screen.queryByTestId('toolbox-chip-clear')).not.toBeInTheDocument();
  });

  it('shows clear button and resets both filters when clicked', () => {
    render(
      <ToolboxChipFilter
        {...defaultProps}
        selectedCategory="favorites"
        chipFilter="new"
      />,
    );
    const clear = screen.getByTestId('toolbox-chip-clear');
    fireEvent.click(clear);
    expect(defaultProps.onCategoryChange).toHaveBeenCalledWith('all');
    expect(defaultProps.onChipFilterChange).toHaveBeenCalledWith('all');
  });
});
