#!/usr/bin/env node
// One-off helper: extend toolbox.* i18n namespaces with the new keys for the
// v1.10 redesign (KPI / chip filter / side panel / shortcuts / batch / etc.).
// Idempotent: merges into existing keys without clobbering unrelated ones.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

const additions = {
  zh: {
    kpi: {
      totalTools: '工具总数',
      totalToolsCaption: '内置 {builtIn} / 插件 {plugin}',
      favorites: '收藏',
      favoritesCaption: '已收藏工具',
      recentlyUsed: '近 7 天使用',
      recentlyUsedCaption: '过去 7 天打开过',
      newTools: '新工具',
      newToolsCaption: '近期上架',
      builtInRatio: '内置占比',
      builtInRatioCaption: '内置 vs 插件',
      jumpToFavorites: '跳转到收藏',
      jumpToRecent: '跳转到最近',
      jumpToNew: '查看新工具',
    },
    chipFilter: {
      all: '全部',
      favorites: '收藏',
      recent: '最近',
      mostUsed: '最常用',
      new: '新',
      beta: '测试版',
      builtin: '内置',
      plugin: '插件',
      clearAll: '清除',
      heading: '快速筛选',
    },
    sidePanel: {
      toggleButton: '辅助面板',
      heading: '辅助面板',
      tabs: {
        recent: '最近',
        favorites: '收藏',
        featured: '精选',
        tips: '提示',
      },
      hoverPreviewIdle: '将鼠标悬停在工具卡片上查看预览',
      tips: {
        useSearchShortcut: '按 / 聚焦搜索',
        useArrowKeys: '使用 ↑↓←→ 在卡片间移动',
        toggleFavorite: '按 F 收藏当前工具',
        openPreview: '回车键打开侧拉预览',
        openFullPage: 'Ctrl/⌘ + 回车打开完整页面',
        showShortcuts: '按 Shift + ? 查看全部快捷键',
        onboardingEntry: '开始引导教程',
      },
      featuredEmpty: '暂无精选工具',
      recentEmpty: '暂无最近使用记录',
      favoritesEmpty: '尚未收藏任何工具',
      lastUsed: '上次使用 {relative}',
    },
    shortcuts: {
      title: '工具箱快捷键',
      description: '加速工具发现与执行的键盘操作',
      groupNavigation: '导航',
      groupAction: '操作',
      groupSelection: '批量选择',
      groupGlobal: '全局',
      descFocusSearch: '聚焦搜索框',
      descMoveCard: '在工具网格中移动',
      descOpenPreview: '打开侧拉预览',
      descOpenFullPage: '打开完整页面',
      descToggleFavorite: '收藏或取消当前工具',
      descClosePreviewOrSelection: '关闭预览或退出多选',
      descShowHelp: '显示快捷键帮助',
      descJumpCategoryN: '跳到第 N 个分类',
      descSelectAll: '多选模式下全选当前结果',
    },
    batch: {
      enter: '选择',
      exit: '退出选择',
      selectedCount: '已选 {count} / 共 {total}',
      bulkFavorite: '批量收藏',
      bulkUnfavorite: '取消收藏',
      exportSelection: '导出所选',
      selectAll: '全选',
      clear: '清空',
      hint: '按住 Shift 可连选；按 Esc 退出',
      noneSelected: '尚未选择任何工具',
    },
    importExport: {
      menuLabel: '配置同步',
      import: '导入配置',
      export: '导出配置',
      title: '工具箱配置同步',
      description: '在多台设备间同步收藏、偏好、视图布局等',
      tabImport: '导入',
      tabExport: '导出',
      pickFile: '选择文件',
      pasteFromClipboard: '从剪贴板粘贴',
      previewTitle: '预览待应用的内容',
      sections: {
        favorites: '收藏列表',
        recentTools: '最近使用',
        toolPreferences: '工具偏好',
        viewMode: '视图模式',
        assistancePanels: '辅助面板布局',
      },
      apply: '应用导入',
      exportNotice: '将所选数据导出为 JSON 文件',
      copyJson: '复制 JSON',
      downloadFile: '下载文件',
      successImport: '导入完成（{count} 项已应用）',
      successExport: '导出成功',
      invalidPayload: '配置内容无效或已损坏',
      partialFailure: '部分内容未导入：{reason}',
      stalePreview: '预览过期，请重新加载',
      version: '版本',
      exportedAt: '导出时间',
    },
    recommendations: {
      similarTitle: '也许你在找',
      mostUsedTitle: '常用推荐',
      newestTitle: '最新工具',
      empty: '暂无推荐',
    },
    breadcrumb: {
      root: '工具箱',
      categoryFallback: '分类',
    },
    selection: {
      checkboxLabel: '选择 {name}',
    },
    nav: {
      manageHeading: '管理操作',
      clearRecent: '清空最近',
      clearFavorites: '清空收藏',
      collapseAll: '折叠所有',
      expandAll: '展开所有',
      iconOnly: '仅图标',
      iconOnlyExpand: '展开侧栏',
    },
    excludedAlertViewReason: '了解原因',
  },
  en: {
    kpi: {
      totalTools: 'Total tools',
      totalToolsCaption: '{builtIn} built-in · {plugin} plugin',
      favorites: 'Favorites',
      favoritesCaption: 'Tools you starred',
      recentlyUsed: 'Used in last 7 days',
      recentlyUsedCaption: 'Opened within a week',
      newTools: 'New tools',
      newToolsCaption: 'Recently added',
      builtInRatio: 'Built-in share',
      builtInRatioCaption: 'Built-in vs plugin',
      jumpToFavorites: 'Jump to favorites',
      jumpToRecent: 'Jump to recent',
      jumpToNew: 'See new tools',
    },
    chipFilter: {
      all: 'All',
      favorites: 'Favorites',
      recent: 'Recent',
      mostUsed: 'Most used',
      new: 'New',
      beta: 'Beta',
      builtin: 'Built-in',
      plugin: 'Plugin',
      clearAll: 'Clear',
      heading: 'Quick filter',
    },
    sidePanel: {
      toggleButton: 'Side panel',
      heading: 'Side panel',
      tabs: {
        recent: 'Recent',
        favorites: 'Favorites',
        featured: 'Featured',
        tips: 'Tips',
      },
      hoverPreviewIdle: 'Hover a tool card to preview details',
      tips: {
        useSearchShortcut: 'Press / to focus the search',
        useArrowKeys: 'Use ↑↓←→ to move between tools',
        toggleFavorite: 'Press F to favorite the current tool',
        openPreview: 'Press Enter to open the side preview',
        openFullPage: 'Press Ctrl/⌘ + Enter to open full page',
        showShortcuts: 'Press Shift + ? for the shortcut sheet',
        onboardingEntry: 'Start onboarding tour',
      },
      featuredEmpty: 'No featured tools yet',
      recentEmpty: 'No recent activity yet',
      favoritesEmpty: 'No favorites yet',
      lastUsed: 'Last used {relative}',
    },
    shortcuts: {
      title: 'Toolbox shortcuts',
      description: 'Keyboard accelerators for discovering and running tools',
      groupNavigation: 'Navigation',
      groupAction: 'Actions',
      groupSelection: 'Selection',
      groupGlobal: 'Global',
      descFocusSearch: 'Focus the search input',
      descMoveCard: 'Move between tool cards',
      descOpenPreview: 'Open the side preview',
      descOpenFullPage: 'Open the full page',
      descToggleFavorite: 'Favorite / unfavorite current tool',
      descClosePreviewOrSelection: 'Close preview or exit selection',
      descShowHelp: 'Show this keyboard help',
      descJumpCategoryN: 'Jump to the N-th category',
      descSelectAll: 'Select all visible tools (selection mode)',
    },
    batch: {
      enter: 'Select',
      exit: 'Exit selection',
      selectedCount: '{count} of {total} selected',
      bulkFavorite: 'Favorite all',
      bulkUnfavorite: 'Unfavorite all',
      exportSelection: 'Export selected',
      selectAll: 'Select all',
      clear: 'Clear',
      hint: 'Hold Shift to range-select · Esc to exit',
      noneSelected: 'No tools selected yet',
    },
    importExport: {
      menuLabel: 'Sync config',
      import: 'Import config',
      export: 'Export config',
      title: 'Toolbox configuration sync',
      description: 'Move favorites, preferences and layout between devices',
      tabImport: 'Import',
      tabExport: 'Export',
      pickFile: 'Pick file',
      pasteFromClipboard: 'Paste from clipboard',
      previewTitle: 'Preview pending changes',
      sections: {
        favorites: 'Favorites',
        recentTools: 'Recent tools',
        toolPreferences: 'Tool preferences',
        viewMode: 'View mode',
        assistancePanels: 'Assistance panels',
      },
      apply: 'Apply import',
      exportNotice: 'Download selected data as a JSON file',
      copyJson: 'Copy JSON',
      downloadFile: 'Download file',
      successImport: 'Imported successfully ({count} items applied)',
      successExport: 'Export complete',
      invalidPayload: 'Invalid or corrupted configuration payload',
      partialFailure: 'Some items did not import: {reason}',
      stalePreview: 'Preview is stale, please regenerate',
      version: 'Version',
      exportedAt: 'Exported at',
    },
    recommendations: {
      similarTitle: 'Maybe you were looking for',
      mostUsedTitle: 'Suggested for you',
      newestTitle: 'Newest tools',
      empty: 'No recommendations yet',
    },
    breadcrumb: {
      root: 'Toolbox',
      categoryFallback: 'Category',
    },
    selection: {
      checkboxLabel: 'Select {name}',
    },
    nav: {
      manageHeading: 'Management',
      clearRecent: 'Clear recent',
      clearFavorites: 'Clear favorites',
      collapseAll: 'Collapse all',
      expandAll: 'Expand all',
      iconOnly: 'Icon only',
      iconOnlyExpand: 'Expand sidebar',
    },
    excludedAlertViewReason: 'View reason',
  },
};

function deepMerge(target, source) {
  for (const [key, value] of Object.entries(source)) {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      target[key] &&
      typeof target[key] === 'object' &&
      !Array.isArray(target[key])
    ) {
      deepMerge(target[key], value);
    } else {
      target[key] = value;
    }
  }
}

for (const [lang, patch] of Object.entries(additions)) {
  const filePath = resolve(root, 'messages', `${lang}.json`);
  const data = JSON.parse(readFileSync(filePath, 'utf8'));
  if (!data.toolbox || typeof data.toolbox !== 'object') {
    throw new Error(`Missing toolbox namespace in ${lang}.json`);
  }
  deepMerge(data.toolbox, patch);
  writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Updated ${filePath}`);
}
