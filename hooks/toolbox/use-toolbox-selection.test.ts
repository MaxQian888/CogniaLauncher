import { act, renderHook } from '@testing-library/react';
import { useToolboxSelection } from './use-toolbox-selection';
import { useToolboxStore } from '@/lib/stores/toolbox';

describe('useToolboxSelection', () => {
  beforeEach(() => {
    useToolboxStore.setState({
      favorites: [],
      isSelecting: false,
      selectedToolIds: [],
    });
  });

  it('enters and exits selection mode', () => {
    const { result } = renderHook(() => useToolboxSelection());
    act(() => {
      result.current.enterSelection();
    });
    expect(result.current.isSelecting).toBe(true);
    act(() => {
      result.current.exitSelection();
    });
    expect(result.current.isSelecting).toBe(false);
    expect(result.current.selectedToolIds).toEqual([]);
  });

  it('toggles individual selections', () => {
    const { result } = renderHook(() => useToolboxSelection());
    act(() => {
      result.current.toggleSelected('a');
      result.current.toggleSelected('b');
    });
    expect(result.current.selectedToolIds).toEqual(['a', 'b']);
    act(() => {
      result.current.toggleSelected('a');
    });
    expect(result.current.selectedToolIds).toEqual(['b']);
  });

  it('bulkFavorite adds all selected ids to favorites', () => {
    const { result } = renderHook(() => useToolboxSelection());
    act(() => {
      result.current.selectAll(['x', 'y']);
      result.current.bulkFavorite();
    });
    expect(useToolboxStore.getState().favorites).toEqual(
      expect.arrayContaining(['x', 'y']),
    );
  });

  it('bulkUnfavorite removes all selected ids from favorites', () => {
    useToolboxStore.setState({ favorites: ['x', 'y', 'z'] });
    const { result } = renderHook(() => useToolboxSelection());
    act(() => {
      result.current.selectAll(['x', 'z']);
      result.current.bulkUnfavorite();
    });
    expect(useToolboxStore.getState().favorites).toEqual(['y']);
  });

  it('bulkExportSelection downloads selected ids as a favorites payload', async () => {
    const createObjectURL = jest.fn(() => 'blob:mock');
    const revokeObjectURL = jest.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, writable: true });
    const clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const { result } = renderHook(() => useToolboxSelection());
    let fileName: string | null = null;
    await act(async () => {
      result.current.selectAll(['builtin:a']);
      fileName = await result.current.bulkExportSelection();
    });

    expect(fileName).toMatch(/^cognia-toolbox-selection-\d{4}-\d{2}-\d{2}\.json$/);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock');

    clickSpy.mockRestore();
  });
});
