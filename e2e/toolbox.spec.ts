import {
  test,
  expect,
  navigateTo,
  expectNoFatalOverlay,
} from './fixtures/app-fixture';

test.describe('Toolbox Page', () => {
  test.beforeEach(async ({ appPage }) => {
    await navigateTo(appPage, '/toolbox');
  });

  test('renders toolbox page shell', async ({ appPage }) => {
    await expect(appPage.getByTestId('toolbox-page-root')).toBeVisible();
    await expect(appPage.getByText('Toolbox').first()).toBeVisible();
  });

  test('renders the KPI strip with five metric cards', async ({ appPage }) => {
    await expect(appPage.getByTestId('toolbox-kpi-strip')).toBeVisible();
    await expect(appPage.getByTestId('toolbox-kpi-total')).toBeVisible();
    await expect(appPage.getByTestId('toolbox-kpi-favorites')).toBeVisible();
    await expect(appPage.getByTestId('toolbox-kpi-recent')).toBeVisible();
    await expect(appPage.getByTestId('toolbox-kpi-new')).toBeVisible();
    await expect(appPage.getByTestId('toolbox-kpi-builtin-ratio')).toBeVisible();
  });

  test('KPI favorites card jumps to the favorites category', async ({ appPage }) => {
    await appPage.getByTestId('toolbox-kpi-favorites').click();
    await expect(appPage.getByTestId('tool-empty-state')).toBeVisible();
    await expect(appPage.getByText(/no favorites yet/i)).toBeVisible();
  });

  test('chip filter narrows the visible tools', async ({ appPage }) => {
    const chipFilter = appPage.getByTestId('toolbox-chip-filter');
    await expect(chipFilter).toBeVisible();

    // Built-in chip keeps all 17 built-in tools visible; plugin chip empties the web build.
    await appPage.getByTestId('toolbox-chip-builtin').click();
    await expect(appPage.getByTestId('tool-grid-root')).toBeVisible();

    await appPage.getByTestId('toolbox-chip-plugin').click();
    await expect(appPage.getByTestId('tool-empty-state')).toBeVisible();

    await appPage.getByTestId('toolbox-chip-clear').click();
    await expect(appPage.getByTestId('tool-grid-root')).toBeVisible();
  });

  test('clicking a tool card opens the side preview panel', async ({ appPage }) => {
    const firstCard = appPage.locator('[data-tool-id]').first();
    await firstCard.click();

    const panel = appPage.getByTestId('tool-detail-panel-content');
    await expect(panel).toBeVisible();
    await expect(panel.getByText(/open full page/i)).toBeVisible();

    await appPage.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
  });

  test('preview panel "open full page" navigates to the detail route', async ({ appPage }) => {
    await appPage.locator('[data-tool-id]').first().click();
    await appPage.getByRole('link', { name: /open full page/i }).click();
    await expect(appPage.getByTestId('tool-detail-breadcrumb')).toBeVisible();
  });

  test('detail page breadcrumb returns to the filtered toolbox', async ({ appPage }) => {
    await navigateTo(appPage, '/toolbox/json-formatter');
    const breadcrumb = appPage.getByTestId('tool-detail-breadcrumb');
    await expect(breadcrumb).toBeVisible();

    await breadcrumb.getByRole('link', { name: /formatters/i }).click();
    await expect(appPage.getByTestId('toolbox-page-root')).toBeVisible();
    await expect(appPage.getByTestId('toolbox-chip-all')).toBeVisible();
  });

  test('keyboard help dialog opens with Shift+?', async ({ appPage }) => {
    await appPage.locator('body').click();
    await appPage.keyboard.press('Shift+?');
    await expect(appPage.getByText(/toolbox shortcuts/i)).toBeVisible();
    await appPage.keyboard.press('Escape');
  });

  test('arrow keys move the roving highlight across the grid', async ({ appPage }) => {
    await appPage.locator('body').click();
    await appPage.keyboard.press('ArrowRight');
    await expect(appPage.locator('[data-tool-id][data-active="true"]')).toHaveCount(1);

    const firstActive = await appPage
      .locator('[data-tool-id][data-active="true"]')
      .getAttribute('data-tool-id');

    await appPage.keyboard.press('ArrowRight');
    const secondActive = await appPage
      .locator('[data-tool-id][data-active="true"]')
      .getAttribute('data-tool-id');
    expect(secondActive).not.toBe(firstActive);
  });

  test('selection mode supports batch favorite via the floating toolbar', async ({ appPage }) => {
    await appPage.getByTestId('toolbox-toggle-selection').click();

    const checkboxes = appPage.getByTestId('tool-card-select-checkbox');
    await checkboxes.nth(0).click();
    await checkboxes.nth(1).click();

    const toolbar = appPage.getByTestId('toolbox-batch-toolbar');
    await expect(toolbar).toBeVisible();

    await appPage.getByTestId('toolbox-batch-favorite').click();
    await appPage.getByTestId('toolbox-batch-exit').click();
    await expect(toolbar).toHaveCount(0);

    // The two tools are now favorited.
    await appPage.getByTestId('toolbox-chip-favorites').click();
    await expect(appPage.locator('[data-tool-id]')).toHaveCount(2);
  });

  test('import/export dialog round-trips favorites through JSON', async ({ appPage }) => {
    // Export current (empty) config.
    await appPage.getByTestId('toolbox-more-menu').click();
    await appPage.getByTestId('toolbox-menu-export').click();
    const dialog = appPage.getByTestId('toolbox-import-export-dialog');
    await expect(dialog).toBeVisible();
    await expect(appPage.getByTestId('toolbox-export-preview')).toBeVisible();

    // Switch to the import tab and paste a payload (version 2 is the only
    // accepted payload version).
    await appPage.getByTestId('toolbox-ie-tab-import').click();
    const payload = JSON.stringify({
      version: 2,
      exportedAt: new Date().toISOString(),
      favorites: ['builtin:json-formatter'],
    });
    await appPage.getByTestId('toolbox-import-textarea').fill(payload);
    await expect(appPage.getByTestId('toolbox-import-summary')).toBeVisible();
    await appPage.getByTestId('toolbox-import-apply').click();
    await expect(dialog).toHaveCount(0);

    // The imported favorite shows up under the favorites chip.
    await appPage.getByTestId('toolbox-chip-favorites').click();
    await expect(appPage.locator('[data-tool-id="builtin:json-formatter"]')).toBeVisible();
  });

  test('right side panel is visible on wide screens', async ({ appPage, isMobile }) => {
    test.skip(isMobile, 'Side panel collapses to a bottom drawer below lg.');
    await expect(appPage.getByTestId('toolbox-right-panel')).toBeVisible();
    await expect(appPage.getByTestId('toolbox-hover-preview-idle')).toBeVisible();
  });

  test('view mode toggle switches between grid and list layouts', async ({ appPage }) => {
    const gridRoot = appPage.getByTestId('tool-grid-root');
    await expect(gridRoot).toBeVisible();

    await appPage.getByRole('radio', { name: /list view/i }).click();
    await expect(gridRoot).toHaveClass(/flex-col/);

    await appPage.getByRole('radio', { name: /grid view/i }).click();
    await expect(gridRoot).toHaveClass(/grid/);
  });

  test('search empty state supports clear-search recovery', async ({ appPage }) => {
    const searchInput = appPage.getByPlaceholder(/search tools/i);
    await expect(searchInput).toBeVisible();

    await searchInput.fill('definitely-no-tool-match-xyz');
    await expect(appPage.getByTestId('tool-empty-state')).toBeVisible();

    await appPage.getByRole('button', { name: /clear search/i }).click();
    await expect(appPage.getByTestId('tool-empty-state')).toHaveCount(0);
    await expect(appPage.getByTestId('tool-grid-root')).toBeVisible();
  });

  test('favorites category shows empty-state guidance by default', async ({ appPage, isMobile }) => {
    test.skip(isMobile, 'Desktop category navigation is validated in chromium only.');

    await appPage.getByTestId('tool-category-favorites').click();
    await expect(appPage.getByTestId('tool-empty-state')).toBeVisible();
    await expect(appPage.getByText(/no favorites yet/i)).toBeVisible();
  });

  test('route remains stable after interactions', async ({ appPage }) => {
    await appPage.getByRole('radio', { name: /list view/i }).click();
    await appPage.getByPlaceholder(/search tools/i).fill('json');

    await expect(appPage.locator('main').last()).toBeVisible();
    await expectNoFatalOverlay(appPage);
  });

  test('desktop-only tools stay listed on web with a desktop badge', async ({ appPage }) => {
    await appPage.getByPlaceholder(/search tools/i).fill('certificate');
    const card = appPage.locator('[data-tool-id="builtin:certificate-decoder"]');
    await expect(card).toBeVisible();
    await expect(card.getByTestId('tool-card-desktop-badge').first()).toBeVisible();
  });

  test('clipboard detection shows a one-time opt-in hint (default off)', async ({ appPage }) => {
    const hint = appPage.getByTestId('toolbox-clipboard-hint');
    await expect(hint).toBeVisible();

    // Dismissing removes it permanently for this profile.
    await hint.getByRole('button', { name: /not now/i }).click();
    await expect(hint).toHaveCount(0);
    await appPage.reload();
    await expect(appPage.getByTestId('toolbox-clipboard-hint')).toHaveCount(0);
  });

  test('wave-2 tools are discoverable via search', async ({ appPage }) => {
    await appPage.getByPlaceholder(/search tools/i).fill('jsonpath');
    await expect(appPage.locator('[data-tool-id="builtin:jsonpath-tester"]')).toBeVisible();
  });
});

test.describe('Toolbox Compact Overlay Layout', () => {
  test('compact=1 collapses chrome to the slim overlay header', async ({ appPage }) => {
    await navigateTo(appPage, '/toolbox/json-formatter?compact=1');

    await expect(appPage.getByTestId('compact-overlay-shell')).toBeVisible();
    await expect(appPage.getByTestId('compact-overlay-header')).toBeVisible();
    // Full-app chrome (titlebar command palette button + sidebar) is absent.
    await expect(appPage.locator('[data-tour="command-palette-btn"]')).toHaveCount(0);
  });
});
