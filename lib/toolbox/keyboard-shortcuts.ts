import type { KeyboardShortcutGroup } from '@/components/ui/keyboard-help-dialog';

/**
 * Toolbox keyboard shortcut definitions, grouped for the shared
 * KeyboardHelpDialog. The actual handlers are registered in
 * app/toolbox/page.tsx via hooks/shared/use-keyboard-shortcuts.
 */
export const TOOLBOX_SHORTCUT_GROUPS: KeyboardShortcutGroup[] = [
  {
    titleKey: 'toolbox.shortcuts.groupNavigation',
    items: [
      { keys: ['/'], descKey: 'toolbox.shortcuts.descFocusSearch' },
      { keys: ['↑', '↓', '←', '→'], descKey: 'toolbox.shortcuts.descMoveCard' },
      { keys: ['1', '-', '9'], descKey: 'toolbox.shortcuts.descJumpCategoryN' },
    ],
  },
  {
    titleKey: 'toolbox.shortcuts.groupAction',
    items: [
      { keys: ['Enter'], descKey: 'toolbox.shortcuts.descOpenPreview' },
      { keys: ['Ctrl', 'Enter'], descKey: 'toolbox.shortcuts.descOpenFullPage' },
      { keys: ['F'], descKey: 'toolbox.shortcuts.descToggleFavorite' },
    ],
  },
  {
    titleKey: 'toolbox.shortcuts.groupSelection',
    items: [
      { keys: ['Ctrl', 'A'], descKey: 'toolbox.shortcuts.descSelectAll' },
      { keys: ['Esc'], descKey: 'toolbox.shortcuts.descClosePreviewOrSelection' },
    ],
  },
  {
    titleKey: 'toolbox.shortcuts.groupGlobal',
    items: [{ keys: ['Shift', '?'], descKey: 'toolbox.shortcuts.descShowHelp' }],
  },
];

/**
 * Category jump order for the 1-9 shortcuts: special filters first, then
 * static categories in registry order (resolved at the call site since
 * dynamic categories are runtime data).
 */
export const TOOLBOX_CATEGORY_JUMP_ORDER = [
  'all',
  'favorites',
  'recent',
  'most-used',
] as const;
