'use client';

import { useCallback } from 'react';
import { useToolboxStore } from '@/lib/stores/toolbox';
import { downloadTextFile } from '@/lib/toolbox/download';
import { TOOLBOX_CONFIG_PAYLOAD_VERSION } from '@/lib/toolbox/import-export-schema';
import type { ToolboxConfigPayload } from '@/lib/toolbox/import-export-schema';

/**
 * Multi-select mode for the toolbox grid: selection state lives in the
 * store (non-persisted); this hook adds the derived bulk actions.
 */
export function useToolboxSelection() {
  const isSelecting = useToolboxStore((s) => s.isSelecting);
  const selectedToolIds = useToolboxStore((s) => s.selectedToolIds);
  const enterSelection = useToolboxStore((s) => s.enterSelection);
  const exitSelection = useToolboxStore((s) => s.exitSelection);
  const toggleSelected = useToolboxStore((s) => s.toggleSelected);
  const selectAll = useToolboxStore((s) => s.selectAll);
  const clearSelection = useToolboxStore((s) => s.clearSelection);
  const bulkSetFavorites = useToolboxStore((s) => s.bulkSetFavorites);

  const bulkFavorite = useCallback(() => {
    bulkSetFavorites(useToolboxStore.getState().selectedToolIds, true);
  }, [bulkSetFavorites]);

  const bulkUnfavorite = useCallback(() => {
    bulkSetFavorites(useToolboxStore.getState().selectedToolIds, false);
  }, [bulkSetFavorites]);

  /**
   * Download the selected tool ids as a shareable favorites payload.
   * Returns the written path/file name, or null when cancelled.
   */
  const bulkExportSelection = useCallback(async (): Promise<string | null> => {
    const ids = useToolboxStore.getState().selectedToolIds;
    const payload: ToolboxConfigPayload = {
      version: TOOLBOX_CONFIG_PAYLOAD_VERSION,
      exportedAt: new Date().toISOString(),
      favorites: [...ids],
    };
    const content = JSON.stringify(payload, null, 2);
    const fileName = `cognia-toolbox-selection-${new Date().toISOString().slice(0, 10)}.json`;
    return downloadTextFile(content, fileName);
  }, []);

  return {
    isSelecting,
    selectedToolIds,
    enterSelection,
    exitSelection,
    toggleSelected,
    selectAll,
    clearSelection,
    bulkFavorite,
    bulkUnfavorite,
    bulkExportSelection,
  };
}
