import { fireEvent, render, screen } from '@testing-library/react';
import { ToolboxBatchToolbar } from './toolbox-batch-toolbar';
import { useToolboxStore } from '@/lib/stores/toolbox';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key}:${Object.values(params).join('/')}` : key,
  }),
}));

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

describe('ToolboxBatchToolbar', () => {
  beforeEach(() => {
    useToolboxStore.setState({
      favorites: [],
      isSelecting: false,
      selectedToolIds: [],
    });
  });

  it('renders nothing outside selection mode', () => {
    render(<ToolboxBatchToolbar visibleToolIds={['a', 'b']} />);
    expect(screen.queryByTestId('toolbox-batch-toolbar')).not.toBeInTheDocument();
  });

  it('renders nothing when selection is empty', () => {
    useToolboxStore.setState({ isSelecting: true, selectedToolIds: [] });
    render(<ToolboxBatchToolbar visibleToolIds={['a', 'b']} />);
    expect(screen.queryByTestId('toolbox-batch-toolbar')).not.toBeInTheDocument();
  });

  it('shows count and actions when tools are selected', () => {
    useToolboxStore.setState({ isSelecting: true, selectedToolIds: ['a'] });
    render(<ToolboxBatchToolbar visibleToolIds={['a', 'b']} />);
    expect(screen.getByTestId('toolbox-batch-toolbar')).toBeInTheDocument();
    expect(screen.getByText('toolbox.batch.selectedCount:1/2')).toBeInTheDocument();
  });

  it('bulk-favorites the selected tools', () => {
    useToolboxStore.setState({ isSelecting: true, selectedToolIds: ['a', 'b'] });
    render(<ToolboxBatchToolbar visibleToolIds={['a', 'b']} />);
    fireEvent.click(screen.getByTestId('toolbox-batch-favorite'));
    expect(useToolboxStore.getState().favorites).toEqual(
      expect.arrayContaining(['a', 'b']),
    );
  });

  it('selects all visible tools', () => {
    useToolboxStore.setState({ isSelecting: true, selectedToolIds: ['a'] });
    render(<ToolboxBatchToolbar visibleToolIds={['a', 'b', 'c']} />);
    fireEvent.click(screen.getByTestId('toolbox-batch-select-all'));
    expect(useToolboxStore.getState().selectedToolIds).toEqual(['a', 'b', 'c']);
  });

  it('clears the selection but stays in selection mode', () => {
    useToolboxStore.setState({ isSelecting: true, selectedToolIds: ['a'] });
    render(<ToolboxBatchToolbar visibleToolIds={['a']} />);
    fireEvent.click(screen.getByTestId('toolbox-batch-clear'));
    expect(useToolboxStore.getState().selectedToolIds).toEqual([]);
    expect(useToolboxStore.getState().isSelecting).toBe(true);
  });

  it('exits selection mode entirely', () => {
    useToolboxStore.setState({ isSelecting: true, selectedToolIds: ['a'] });
    render(<ToolboxBatchToolbar visibleToolIds={['a']} />);
    fireEvent.click(screen.getByTestId('toolbox-batch-exit'));
    expect(useToolboxStore.getState().isSelecting).toBe(false);
  });
});
