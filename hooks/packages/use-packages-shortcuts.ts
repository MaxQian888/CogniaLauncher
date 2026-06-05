'use client';

import { useCallback, useEffect } from 'react';
import { usePackageStore } from '@/lib/stores/packages';
import { getPackageKey } from '@/lib/packages';
import type { InstalledPackage, PackageSummary } from '@/lib/tauri';

export interface PackagesShortcutCallbacks {
  onFocusSearch?: () => void;
  onInstall?: (pkg: PackageSummary | InstalledPackage) => void;
  onUninstall?: (pkg: PackageSummary | InstalledPackage) => void;
  onCheckUpdates?: () => void;
  onOpenKeyboardHelp?: () => void;
  visiblePackages: Array<InstalledPackage | PackageSummary>;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return true;
  if (target.isContentEditable) return true;
  return false;
}

export function usePackagesShortcuts({
  onFocusSearch,
  onInstall,
  onUninstall,
  onCheckUpdates,
  onOpenKeyboardHelp,
  visiblePackages,
}: PackagesShortcutCallbacks) {
  const focusedRowKey = usePackageStore((s) => s.focusedRowKey);
  const setFocusedRowKey = usePackageStore((s) => s.setFocusedRowKey);
  const openDetailSheet = usePackageStore((s) => s.openDetailSheet);
  const closeDetailSheet = usePackageStore((s) => s.closeDetailSheet);
  const detailSheetOpen = usePackageStore((s) => s.detailSheet.open);
  const cycleDensity = usePackageStore((s) => s.cycleDensity);
  const toggleViewMode = usePackageStore((s) => s.toggleViewMode);

  const findFocusedIndex = useCallback(() => {
    if (!focusedRowKey) return -1;
    return visiblePackages.findIndex((p) => getPackageKey(p) === focusedRowKey);
  }, [focusedRowKey, visiblePackages]);

  const moveFocus = useCallback(
    (direction: 1 | -1) => {
      if (visiblePackages.length === 0) return;
      const current = findFocusedIndex();
      let next: number;
      if (current === -1) {
        next = direction === 1 ? 0 : visiblePackages.length - 1;
      } else {
        next = current + direction;
        if (next < 0) next = visiblePackages.length - 1;
        if (next >= visiblePackages.length) next = 0;
      }
      const targetKey = getPackageKey(visiblePackages[next]);
      setFocusedRowKey(targetKey);
      // Scroll into view best effort
      requestAnimationFrame(() => {
        const node = document.querySelector(`[data-testid="package-card-${targetKey}"], [data-testid="table-row-${targetKey}"]`);
        if (node && 'scrollIntoView' in node) {
          (node as HTMLElement).scrollIntoView({ block: 'nearest' });
        }
      });
    },
    [findFocusedIndex, setFocusedRowKey, visiblePackages],
  );

  const openFocusedDetail = useCallback(() => {
    const current = findFocusedIndex();
    if (current === -1) return;
    const pkg = visiblePackages[current];
    openDetailSheet({
      packageName: pkg.name,
      provider: pkg.provider,
      initialTab: 'overview',
    });
  }, [findFocusedIndex, openDetailSheet, visiblePackages]);

  const triggerOnFocused = useCallback(
    (fn?: (pkg: InstalledPackage | PackageSummary) => void) => {
      if (!fn) return;
      const current = findFocusedIndex();
      if (current === -1) return;
      fn(visiblePackages[current]);
    },
    [findFocusedIndex, visiblePackages],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const inEditable = isEditableTarget(event.target);

      // Escape always works (clears focus / closes sheet)
      if (event.key === 'Escape') {
        if (detailSheetOpen) {
          event.preventDefault();
          closeDetailSheet();
          return;
        }
        if (inEditable) return;
        if (focusedRowKey) {
          event.preventDefault();
          setFocusedRowKey(null);
          return;
        }
        return;
      }

      // Shortcuts that must skip editable contexts
      if (inEditable) return;

      // / and Ctrl+F focus search
      if (event.key === '/' && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        onFocusSearch?.();
        return;
      }
      if ((event.key === 'f' || event.key === 'F') && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        onFocusSearch?.();
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) return;

      switch (event.key) {
        case 'j':
        case 'J':
          event.preventDefault();
          moveFocus(1);
          break;
        case 'k':
        case 'K':
          event.preventDefault();
          moveFocus(-1);
          break;
        case 'Enter':
          event.preventDefault();
          openFocusedDetail();
          break;
        case 'i':
        case 'I':
          if (event.shiftKey) return;
          event.preventDefault();
          triggerOnFocused(onInstall);
          break;
        case 'u':
        case 'U':
          event.preventDefault();
          triggerOnFocused(onUninstall);
          break;
        case 'r':
        case 'R':
          event.preventDefault();
          onCheckUpdates?.();
          break;
        case '?':
          event.preventDefault();
          onOpenKeyboardHelp?.();
          break;
        case 'd':
        case 'D':
          event.preventDefault();
          cycleDensity();
          break;
        case 'v':
        case 'V':
          event.preventDefault();
          toggleViewMode();
          break;
        default:
          break;
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    closeDetailSheet,
    cycleDensity,
    detailSheetOpen,
    focusedRowKey,
    moveFocus,
    onCheckUpdates,
    onFocusSearch,
    onInstall,
    onOpenKeyboardHelp,
    onUninstall,
    openFocusedDetail,
    setFocusedRowKey,
    toggleViewMode,
    triggerOnFocused,
  ]);
}
