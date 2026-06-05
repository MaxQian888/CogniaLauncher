import { render, screen, fireEvent } from '@testing-library/react';
import { ToolboxHoverPreview } from './toolbox-hover-preview';
import type { UnifiedTool } from '@/hooks/toolbox/use-toolbox';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    locale: 'en',
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key}:${Object.values(params).join(',')}` : key,
  }),
}));

jest.mock('@/lib/constants/toolbox', () => ({
  getCategoryMeta: () => ({
    id: 'formatters',
    nameKey: 'toolbox.categories.formatters',
    descriptionKey: '',
    icon: 'Code',
    color: 'bg-blue-500/10 text-blue-600',
  }),
}));

jest.mock('@/components/ui/dynamic-icon', () => ({
  DynamicIcon: ({ name }: { name: string }) => <span data-testid={`icon-${name}`} />,
}));

const mockTool: UnifiedTool = {
  id: 'builtin:json-formatter',
  name: 'JSON Formatter',
  description: 'Format and validate JSON data',
  icon: 'Braces',
  category: 'formatters',
  keywords: ['json'],
  isBuiltIn: true,
  isNew: false,
  isBeta: false,
};

describe('ToolboxHoverPreview', () => {
  it('renders idle placeholder when no tool is hovered', () => {
    render(<ToolboxHoverPreview tool={null} />);
    expect(screen.getByTestId('toolbox-hover-preview-idle')).toBeInTheDocument();
  });

  it('renders tool metadata when hovered', () => {
    render(<ToolboxHoverPreview tool={mockTool} />);
    expect(screen.getByTestId('toolbox-hover-preview')).toBeInTheDocument();
    expect(screen.getByText('JSON Formatter')).toBeInTheDocument();
    expect(screen.getByText('Format and validate JSON data')).toBeInTheDocument();
  });

  it('shows use count and last-used when provided', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-06-04T12:00:00Z'));
    render(
      <ToolboxHoverPreview
        tool={mockTool}
        useCount={7}
        lastUsedAt={Date.now() - 3 * 60 * 1000}
      />,
    );
    expect(screen.getByTestId('toolbox-hover-preview-usecount')).toHaveTextContent('7x');
    expect(screen.getByTestId('toolbox-hover-preview-lastused')).toHaveTextContent(
      '3 minutes ago',
    );
    jest.useRealTimers();
  });

  it('hides last-used for legacy zero timestamps', () => {
    render(<ToolboxHoverPreview tool={mockTool} useCount={2} lastUsedAt={0} />);
    expect(screen.queryByTestId('toolbox-hover-preview-lastused')).not.toBeInTheDocument();
  });

  it('invokes action callbacks', () => {
    const onOpenPreview = jest.fn();
    const onOpenFullPage = jest.fn();
    const onToggleFavorite = jest.fn();
    render(
      <ToolboxHoverPreview
        tool={mockTool}
        onOpenPreview={onOpenPreview}
        onOpenFullPage={onOpenFullPage}
        onToggleFavorite={onToggleFavorite}
      />,
    );
    fireEvent.click(screen.getByText('toolbox.actions.open'));
    fireEvent.click(screen.getByText('toolbox.actions.openFullPage'));
    fireEvent.click(screen.getByLabelText('toolbox.actions.favorite'));
    expect(onOpenPreview).toHaveBeenCalledWith(mockTool.id);
    expect(onOpenFullPage).toHaveBeenCalledWith(mockTool.id);
    expect(onToggleFavorite).toHaveBeenCalledWith(mockTool.id);
  });

  it('omits action buttons when callbacks are absent', () => {
    render(<ToolboxHoverPreview tool={mockTool} />);
    expect(screen.queryByText('toolbox.actions.open')).not.toBeInTheDocument();
    expect(screen.queryByText('toolbox.actions.openFullPage')).not.toBeInTheDocument();
  });
});
