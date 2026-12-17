import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { COMPONENT_CONTRACTS } from '@boundui/contracts';
import { COMPONENT_IDS, THEME_META } from '@boundui/contracts/literals';
import {
  CORE_ROUTES,
  THEMES,
  builtRoutes,
  duplicateIds,
  gotoHydrated,
  isFocused,
  pairRatio,
  siteUrl,
  tabTo,
  themeAxes,
  tokenValue,
  useStoredTheme,
  waitHydrated,
} from './helpers';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const DATA_DISPLAY_COUNT = COMPONENT_CONTRACTS.filter((c) => c.group === 'data-display').length;
const WORKER_SCRIPT = '**/_astro/checker.worker*.js';

function tokenParam(url: string): string | null {
  return new URL(url).searchParams.get('token');
}

function cssVar(page: Page, name: string): Promise<string> {
  return page.evaluate(
    (variable) => getComputedStyle(document.documentElement).getPropertyValue(variable).trim(),
    name,
  );
}

/**
 * The color a token resolves to on the page next to the color its manifest value parses to. The
 * build minifies OKLCH literals (0.17 becomes 17%), so colors compare after the browser parses them.
 */
function resolvedAndExpected(page: Page, name: string, value: string): Promise<[string, string]> {
  return page.evaluate(
    ([variable, literal]) => {
      const probe = (color: string) => {
        const element = document.createElement('span');
        element.style.color = color;
        document.body.append(element);
        const computed = getComputedStyle(element).color;
        element.remove();
        return computed;
      };
      return [probe(`var(${variable})`), probe(literal)] as [string, string];
    },
    [name, value] as const,
  );
}

async function blockingAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    // Base UI focus guards are aria-hidden sentinels that pass focus straight back into an open
    // popup; assistive technology never rests on them.
    .exclude('[data-base-ui-focus-guard]')
    .analyze();
  return results.violations
    .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      targets: violation.nodes.slice(0, 5).map((node) => node.target.join(' ')),
    }));
}

test.describe('token workbench', () => {
  test.use({ viewport: DESKTOP });

  test('keyboard sorts the ledger and selects a token into ?token=', async ({
    page,
    browserName,
  }) => {
    await gotoHydrated(page, '/tokens/');
    await page.getByRole('tab', { name: /^All tokens/ }).click();
    const header = page.getByRole('columnheader', { name: 'Token' });
    const sortButton = header.getByRole('button', { name: 'Token' });
    // WebKit skips buttons on Tab unless the OS enables full keyboard access.
    if (browserName === 'webkit') await sortButton.focus();
    else await tabTo(page, sortButton);

    await page.keyboard.press('Enter');
    await expect(header).toHaveAttribute('aria-sort', 'ascending');
    await page.keyboard.press('Enter');
    await expect(header).toHaveAttribute('aria-sort', 'descending');

    const tokenButton = page.getByRole('button', { name: '--bound-text-primary', exact: true });
    await tokenButton.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => tokenParam(page.url())).toBe('--bound-text-primary');
    const studio = page.getByRole('complementary', { name: 'Token inspector' });
    await expect(
      studio.getByRole('heading', { level: 2, name: '--bound-text-primary' }),
    ).toBeVisible();
    await expect(page.getByRole('rowheader', { name: /--bound-text-primary/ })).toBeVisible();
  });

  test('a ?token= deep link opens All tokens and preselects that token', async ({ page }) => {
    await gotoHydrated(page, '/tokens/?token=--bound-status-danger-fg');
    await expect(page.getByRole('tab', { name: /^All tokens/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(
      page.getByRole('heading', { level: 2, name: '--bound-status-danger-fg' }),
    ).toBeVisible();
  });

  test('foundations tab jumps to the All tokens split inspector and scrolls the row into view', async ({
    page,
  }) => {
    await gotoHydrated(page, '/tokens/');
    const foundations = page.getByRole('region', {
      name: 'Typography, spacing roles, breakpoints, and motion',
    });
    await expect(foundations).toBeVisible();
    await expect(foundations).toContainText('40rem / 640px');
    await expect(foundations).toContainText('75rem / 1200px');
    await expect(foundations).toContainText('--bound-duration-spring');

    await foundations.getByRole('button', { name: /--bound-stack-gap/ }).click();
    await expect.poll(() => tokenParam(page.url())).toBe('--bound-stack-gap');
    await expect(page.getByRole('tab', { name: /^All tokens/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('dialog', { name: 'Token inspector' })).toHaveCount(0);
    const studio = page.getByRole('complementary', { name: 'Token inspector' });
    await expect(
      studio.getByRole('heading', { level: 2, name: '--bound-stack-gap' }),
    ).toBeVisible();
    await expect(studio.getByRole('heading', { level: 3, name: 'Live preview' })).toBeVisible();
    await expect(studio).toContainText('gap: var(--bound-stack-gap);');
    await expect(page.getByRole('rowheader', { name: /--bound-stack-gap/ })).toBeInViewport();
  });

  test('color scheme, contrast, and density switches update the document, persist, and show as pressed', async ({
    page,
  }) => {
    await gotoHydrated(page, '/tokens/');
    await page.getByRole('tab', { name: /^All tokens/ }).click();
    const root = page.locator('html');
    const banner = page.getByRole('banner');
    const schemeToggle = banner.getByRole('button', { name: /^Color scheme:/ });
    const highContrast = banner.getByRole('button', { name: 'High contrast' });
    const compact = page
      .getByRole('group', { name: 'Row density' })
      .getByRole('button', { name: 'Compact' });

    await expect(banner.getByRole('link', { name: /^GitHub repository/ })).toBeVisible();

    await schemeToggle.click();
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await expect(schemeToggle).toHaveAccessibleName('Color scheme: dark. Switch to light');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#12161b');

    await highContrast.click();
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await expect(root).toHaveAttribute('data-contrast', 'high');
    await expect(highContrast).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#090b0e');

    await compact.click();
    await expect(root).toHaveAttribute('data-density', 'compact');

    await page.reload();
    await waitHydrated(page);
    await page.getByRole('tab', { name: /^All tokens/ }).click();
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await expect(root).toHaveAttribute('data-contrast', 'high');
    await expect(root).toHaveAttribute('data-density', 'compact');
    await expect(schemeToggle).toHaveAccessibleName('Color scheme: dark. Switch to light');
    await expect(highContrast).toHaveAttribute('aria-pressed', 'true');
    await expect(compact).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#090b0e');
    expect(await page.evaluate(() => localStorage.getItem('bound-theme'))).toBe('dark');
    expect(await page.evaluate(() => localStorage.getItem('bound-contrast'))).toBe('high');

    await schemeToggle.click();
    await expect(root).toHaveAttribute('data-theme', 'light');
    await expect(root).toHaveAttribute('data-contrast', 'high');
    await expect(schemeToggle).toHaveAccessibleName('Color scheme: light. Switch to dark');
    await expect(highContrast).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#eef0f3');

    await highContrast.click();
    await expect(root).toHaveAttribute('data-theme', 'light');
    await expect(root).toHaveAttribute('data-contrast', 'standard');
    await expect(highContrast).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f4f7f9');

    await page.keyboard.press('ControlOrMeta+k');
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await expect(palette).toBeVisible();
    await palette.getByRole('option', { name: 'Follow system color scheme' }).click();
    await expect(palette).toBeHidden();
    await expect(root).not.toHaveAttribute('data-theme', /.+/);
    expect(await page.evaluate(() => localStorage.getItem('bound-theme'))).toBeNull();

    await page.keyboard.press('ControlOrMeta+k');
    await expect(palette).toBeVisible();
    await palette.getByRole('option', { name: 'Follow system contrast' }).click();
    await expect(palette).toBeHidden();
    await expect(root).not.toHaveAttribute('data-contrast', /.+/);
    expect(await page.evaluate(() => localStorage.getItem('bound-contrast'))).toBeNull();
  });

  test('Ctrl or Cmd+K opens the command palette for tokens and routes', async ({ page }) => {
    await gotoHydrated(page, '/tokens/');
    await page.keyboard.press('ControlOrMeta+k');
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await expect(palette).toBeVisible();

    await page.keyboard.type('--bound-focus-ring');
    await page.keyboard.press('Enter');
    await expect(palette).toBeHidden();
    await expect.poll(() => tokenParam(page.url())).toBe('--bound-focus-ring');
    expect(new URL(page.url()).pathname).toBe('/tokens/');

    await page.keyboard.press('ControlOrMeta+k');
    await expect(palette).toBeVisible();
    await page.keyboard.type('Dialog');
    await page.keyboard.press('Enter');
    await page.waitForURL('**/components/dialog/');
  });

  test('Ctrl or Cmd+K does not open the palette over an open dialog', async ({ page }) => {
    await gotoHydrated(page, '/components/dialog/');
    await page.getByRole('button', { name: 'Rename token set' }).click();
    const dialog = page.getByRole('dialog', { name: 'Rename token set' });
    await expect(dialog).toBeVisible();

    await page.keyboard.press('ControlOrMeta+k');
    await expect(page.getByRole('dialog', { name: 'Command palette' })).toHaveCount(0);
    await expect(dialog).toBeVisible();
  });
});

test.describe('token workbench on a phone', () => {
  test.use({ viewport: PHONE });

  test('shows at least five ledger rows above the fold and never scrolls sideways', async ({
    page,
  }) => {
    await gotoHydrated(page, '/tokens/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      PHONE.width,
    );
    await page.getByRole('tab', { name: /^All tokens/ }).click();
    const rows = page.locator('tbody tr');
    const visible = await rows.evaluateAll(
      (elements, fold) =>
        elements.filter((row) => row.getBoundingClientRect().bottom <= fold).length,
      PHONE.height,
    );
    expect(visible).toBeGreaterThanOrEqual(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      PHONE.width,
    );
  });

  test('the studio drawer clears ?token= on close and returns focus to the token button', async ({
    page,
  }) => {
    await gotoHydrated(page, '/tokens/');
    await page.getByRole('tab', { name: /^All tokens/ }).click();
    // The row header keeps one locator valid after selection appends ", selected" to the name.
    const tokenButton = page
      .getByRole('rowheader', { name: /^--bound-surface-subtle\b/ })
      .getByRole('button');
    await tokenButton.click();
    const drawer = page.getByRole('dialog', { name: 'Token inspector' });
    await expect(drawer).toBeVisible();
    await expect.poll(() => tokenParam(page.url())).toBe('--bound-surface-subtle');

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect.poll(() => tokenParam(page.url())).toBeNull();
    expect(new URL(page.url()).pathname).toBe('/tokens/');
    await expect.poll(() => isFocused(tokenButton)).toBe(true);
  });

  test('a deep link opens the studio drawer directly', async ({ page }) => {
    await gotoHydrated(page, '/tokens/?token=--bound-action-primary-bg');
    await expect(page.getByRole('dialog', { name: 'Token inspector' })).toBeVisible();
  });
});

test.describe('overview page', () => {
  test.use({ viewport: DESKTOP });

  const LABEL = '--bound-action-primary-fg';
  const FILL = '--bound-action-primary-bg';

  test('/ explains the system, runs the live button demo, and links to every tool', async ({
    page,
  }) => {
    await gotoHydrated(page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'A design system that enforces itself',
    );
    const banner = page.getByRole('banner');
    await expect(banner.getByRole('link', { name: /Bound UI/ })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await page.getByRole('button', { name: 'Test this button' }).click();
    await expect(page.getByText('Primary button clicked')).toBeVisible();

    const schemeToggle = banner.getByRole('button', { name: /^Color scheme:/ });
    const highContrast = banner.getByRole('button', { name: 'High contrast' });
    const proof = page.getByTestId('primary-contrast');

    await expect(proof).toContainText(pairRatio(LABEL, FILL, 'light'), { useInnerText: true });
    await expect(proof).toContainText('WCAG AAA', { useInnerText: true });
    await expect(proof).toContainText(`Contrast in ${THEME_META.light.label}`, {
      useInnerText: true,
    });

    await schemeToggle.click();
    await expect(proof).toContainText(pairRatio(LABEL, FILL, 'dark'), { useInnerText: true });
    await expect(proof).toContainText('WCAG AAA', { useInnerText: true });
    await expect(proof).toContainText(`Contrast in ${THEME_META.dark.label}`, {
      useInnerText: true,
    });

    await highContrast.click();
    await expect(proof).toContainText(pairRatio(LABEL, FILL, 'dark-contrast'), {
      useInnerText: true,
    });
    await expect(proof).toContainText('WCAG AAA', { useInnerText: true });
    await expect(proof).toContainText(`Contrast in ${THEME_META['dark-contrast'].label}`, {
      useInnerText: true,
    });

    await schemeToggle.click();
    await expect(proof).toContainText(pairRatio(LABEL, FILL, 'light-contrast'), {
      useInnerText: true,
    });
    await expect(proof).toContainText('WCAG AAA', { useInnerText: true });
    await expect(proof).toContainText(`Contrast in ${THEME_META['light-contrast'].label}`, {
      useInnerText: true,
    });

    const main = page.getByRole('main');
    const links: readonly (readonly [string | RegExp, string])[] = [
      ['Get Started', '/docs/'],
      ['Create a Theme', '/create/'],
      [/^Browse \d+ Components$/, '/components/'],
      ['Open Theme Workbench', '/create/'],
      ['Open Tokens', '/tokens/'],
      ['Open Motion Studio', '/motion/'],
      ['Open Code Checker', '/checker/'],
      ['Read the Benchmarks', '/benchmarks/'],
      ['Read the Docs', '/docs/'],
      ['Open the Theme Workbench', '/create/'],
      ['Set up local AI guardrails', '/docs/#mcp'],
      ['Compare Bound UI vs. Base UI alone', '/docs/#why-not-base-ui'],
      ['See what is tested automatically vs. manually', '/docs/#accessibility'],
    ];
    for (const [name, href] of links) {
      await expect(main.getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
    }
    await main.getByRole('link', { name: 'Open Code Checker' }).click();
    await page.waitForURL('**/checker/');
  });

  test('a legacy /?token= link opens that token on /tokens/', async ({ page }) => {
    await page.goto(siteUrl('/?token=--bound-focus-ring'));
    await page.waitForURL((url) => url.pathname === '/tokens/');
    expect(tokenParam(page.url())).toBe('--bound-focus-ring');
    await waitHydrated(page);
    await expect(page.getByRole('heading', { level: 2, name: '--bound-focus-ring' })).toBeVisible();
  });

  for (const viewport of [PHONE, DESKTOP]) {
    test(`/ never scrolls sideways at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await gotoHydrated(page, '/');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        viewport.width,
      );
    });
  }
});

test.describe('layout between phone and desktop', () => {
  for (const width of [1024, 1100, 1180]) {
    test(`${width}px wide pages never scroll sideways`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const route of [
        '/',
        '/tokens/',
        '/checker/',
        '/components/',
        '/components/button/',
        '/docs/',
      ]) {
        await gotoHydrated(page, route);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
          `${route} at ${width}px`,
        ).toBeLessThanOrEqual(width);
      }
    });
  }
});

test.describe('component catalog and rail', () => {
  test('/components/ filters across categories, reveals excluded primitives, and never overflows', async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await gotoHydrated(page, '/components/');
    await expect(
      page.getByRole('status').filter({ hasText: `${COMPONENT_IDS.length} components` }),
    ).toBeVisible();

    const categories = page.getByRole('group', { name: 'Filter by category' });
    await categories.getByRole('button', { name: 'Data', exact: true }).click();
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: `${DATA_DISPLAY_COUNT} of ${COMPONENT_IDS.length} components` }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Table', exact: true })).toBeVisible();

    await categories.getByRole('button', { name: 'All', exact: true }).click();
    await expect(
      page.getByRole('status').filter({ hasText: `${COMPONENT_IDS.length} components` }),
    ).toBeVisible();

    const trigger = page.getByRole('button', {
      name: /^Intentionally excluded Base UI primitives \(\d+\)$/,
    });
    await trigger.click();
    await expect(page.getByText('@base-ui/react/autocomplete')).toBeVisible();

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      DESKTOP.width,
    );

    await page.setViewportSize(PHONE);
    await expect(categories).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      PHONE.width,
    );
  });

  test('component page rail scrolls internally to reach the last component', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await gotoHydrated(page, '/components/button/');
    const rail = page.getByRole('navigation', { name: 'Components' });
    const railMetrics = await rail.evaluate((element) => ({
      overflowY: getComputedStyle(element).overflowY,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    }));
    expect(railMetrics.overflowY).toBe('auto');
    expect(railMetrics.scrollHeight).toBeGreaterThan(railMetrics.clientHeight);

    const lastLink = rail.getByRole('link', { name: 'Separator', exact: true });
    await lastLink.scrollIntoViewIfNeeded();
    await expect(lastLink).toBeVisible();
  });

  test('component workbench Try it live toggles Preview theme and High contrast independently', async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await gotoHydrated(page, '/components/button/');
    const playground = page.getByRole('region', { name: 'Try it live' });
    const previewTheme = playground.getByRole('group', { name: 'Preview theme' });
    const highContrast = playground.getByRole('button', { name: 'High contrast' });

    await previewTheme.getByRole('button', { name: 'Dark' }).click();
    await expect(
      playground.locator('[data-theme="dark"]:not([data-bound-portal-host])'),
    ).toHaveCount(1);
    await expect(playground.locator('[data-bound-portal-host][data-theme="dark"]')).toHaveCount(1);
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);

    await highContrast.click();
    await expect(highContrast).toHaveAttribute('aria-pressed', 'true');
    await expect(
      playground.locator('[data-theme="dark"][data-contrast="high"]:not([data-bound-portal-host])'),
    ).toHaveCount(1);
    await expect(
      playground.locator('[data-bound-portal-host][data-theme="dark"][data-contrast="high"]'),
    ).toHaveCount(1);

    await previewTheme.getByRole('button', { name: 'Light' }).click();
    await expect(
      playground.locator(
        '[data-theme="light"][data-contrast="high"]:not([data-bound-portal-host])',
      ),
    ).toHaveCount(1);

    await highContrast.click();
    await expect(highContrast).toHaveAttribute('aria-pressed', 'false');
    await expect(playground.locator('[data-contrast="high"]')).toHaveCount(0);

    // Switching the site header updates the specimen to match until locally overridden again.
    const topBar = page.getByRole('banner');
    await topBar.getByRole('button', { name: /^Color scheme: light\./ }).click();
    await topBar.getByRole('button', { name: 'High contrast', exact: true }).click();
    await expect(
      playground.locator('[data-theme="dark"][data-contrast="high"]:not([data-bound-portal-host])'),
    ).toHaveCount(1);
    await expect(highContrast).toHaveAttribute('aria-pressed', 'true');

    // Non-density components omit the Comfortable / Compact toggle; density-responsive ones keep it.
    await expect(playground.getByRole('group', { name: 'Preview density' })).toBeVisible();
    await gotoHydrated(page, '/components/badge/');
    await expect(
      page.getByRole('region', { name: 'Try it live' }).getByRole('group', {
        name: 'Preview density',
      }),
    ).toHaveCount(0);
  });
});

test.describe('drift checker', () => {
  test.use({ viewport: DESKTOP });

  test('runs the Web Worker and renders diagnostics, a diff, and JSON', async ({ page }) => {
    await gotoHydrated(page, '/checker/');
    await expect(page.getByRole('status').filter({ hasText: '5 issues' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Issues (5)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const panel = page.getByRole('tabpanel', { name: 'Issues (5)' });
    await expect(panel.getByRole('listitem')).toHaveCount(5);
    await expect(panel).toContainText('bound/no-raw-html-controls');

    await page.getByRole('tab', { name: 'Suggested fix' }).click();
    await expect(page.getByRole('tabpanel', { name: 'Suggested fix' })).toContainText(
      '+++ suggested.tsx',
    );
    await expect(page.getByRole('button', { name: 'Apply suggested fix' })).toBeEnabled();

    await page.getByRole('tab', { name: 'JSON' }).click();
    const json = await page.getByRole('tabpanel', { name: 'JSON' }).locator('pre').textContent();
    const diagnostics = JSON.parse(json ?? '[]') as { ruleId: string }[];
    expect(diagnostics).toHaveLength(5);
    expect(diagnostics.map((d) => d.ruleId)).toContain('bound/no-inline-style-drift');

    await page.getByRole('combobox', { name: 'Example' }).click();
    await page.getByRole('option', { name: 'Clean toolbar, no issues' }).click();
    await expect(page.getByRole('status').filter({ hasText: /^No issues found$/ })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Issues (0)' })).toBeVisible();
  });

  test('Apply suggested fix rewrites the snippet and the re-check finds only manual fixes', async ({
    page,
  }) => {
    await gotoHydrated(page, '/checker/');
    await expect(page.getByRole('status').filter({ hasText: '5 issues' })).toBeVisible();
    await page.getByRole('tab', { name: 'Suggested fix' }).click();
    await page.getByRole('button', { name: 'Apply suggested fix' }).click();

    await expect(page.getByText('Applied 3 fixes', { exact: true })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Example' })).toHaveText(/Your own code/);
    await expect(page.getByRole('tab', { name: 'Issues (2)' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Code' })).not.toHaveValue(/#0f5c73/);
  });

  test('rapid typing settles on the latest snippet and never applies a stale fix', async ({
    page,
  }) => {
    // Counts check requests, which must stay far below one per keystroke.
    await page.addInitScript(() => {
      const post = Worker.prototype.postMessage;
      (window as unknown as { __checks: number }).__checks = 0;
      Worker.prototype.postMessage = function (
        this: Worker,
        ...args: Parameters<Worker['postMessage']>
      ) {
        (window as unknown as { __checks: number }).__checks += 1;
        return post.apply(this, args);
      } as Worker['postMessage'];
    });
    await gotoHydrated(page, '/checker/');
    await expect(page.getByRole('status').filter({ hasText: '5 issues' })).toBeVisible();
    await page.getByRole('tab', { name: 'Suggested fix' }).click();
    const apply = page.getByRole('button', { name: 'Apply suggested fix' });
    await expect(apply).toBeEnabled();

    const code = page.getByRole('textbox', { name: 'Code' });
    await code.focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
    // The fix computed for the old text must not apply to new text.
    await expect(apply).toBeDisabled();

    await page
      .getByRole('group', { name: 'Language' })
      .getByRole('button', { name: 'CSS' })
      .click();
    await expect(page.getByRole('combobox', { name: 'Example' })).toHaveText(/Your own code/);
    await code.pressSequentially('.card { color: #ff0000; padding: var(--bound-space-4); }', {
      delay: 15,
    });
    await page.getByRole('tab', { name: 'Issues (1)' }).click();
    await expect(page.getByRole('tabpanel', { name: 'Issues (1)' })).toContainText(
      'bound/no-hardcoded-color',
    );
    const checks = await page.evaluate(() => (window as unknown as { __checks: number }).__checks);
    expect(checks).toBeLessThan(10);
  });

  test('a snippet over the size limit hides the previous findings on every tab', async ({
    page,
  }) => {
    await gotoHydrated(page, '/checker/');
    await expect(page.getByRole('tab', { name: 'Issues (5)' })).toBeVisible();

    await page.getByRole('textbox', { name: 'Code' }).fill('x'.repeat(70 * 1024));
    const alert = page.getByRole('alert').filter({ hasText: 'over the 64 KB limit' });
    await expect(alert).toBeVisible();
    const diagnosticsTab = page.getByRole('tab', { name: 'Issues', exact: true });
    await expect(diagnosticsTab).toBeVisible();
    await expect(page.getByRole('tab', { name: /\(\d+\)/ })).toHaveCount(0);
    await expect(page.getByRole('tabpanel', { name: 'Issues' }).getByRole('listitem')).toHaveCount(
      0,
    );

    await page.getByRole('tab', { name: 'JSON' }).click();
    const jsonPanel = page.getByRole('tabpanel', { name: 'JSON' });
    await expect(jsonPanel.getByRole('alert')).toContainText('over the 64 KB limit');
    await expect(jsonPanel.getByRole('button', { name: 'Copy JSON' })).toBeDisabled();
  });

  test('a worker that fails to load shows a failure alert and recovers on retry', async ({
    page,
  }) => {
    await page.route(WORKER_SCRIPT, (route) => route.abort());
    await gotoHydrated(page, '/checker/');
    const alert = page.getByRole('alert').filter({ hasText: 'could not start' });
    await expect(alert).toBeVisible();
    await expect(page.getByRole('button', { name: 'Check code' })).toBeEnabled();

    await page.unroute(WORKER_SCRIPT);
    await page.getByRole('button', { name: 'Restart checker' }).click();
    await expect(page.getByRole('status').filter({ hasText: '5 issues' })).toBeVisible();
    await expect(alert).toBeHidden();
  });

  test('layout, responsive, and motion presets exercise all 16 rules in the browser worker', async ({
    page,
  }) => {
    await gotoHydrated(page, '/checker/');
    const language = page.getByRole('group', { name: 'Language' });
    await language.getByRole('button', { name: 'CSS' }).click();
    await expect(page.getByRole('combobox', { name: 'Example' })).toHaveText(
      /Responsive drawer sheet/,
    );
    await expect(page.getByRole('status').filter({ hasText: '11 issues' })).toBeVisible();
    const cssPanel = page.getByRole('tabpanel', { name: 'Issues (11)' });
    for (const ruleId of [
      'bound/no-arbitrary-z-index',
      'bound/no-raw-vh',
      'bound/no-transition-all',
      'bound/no-arbitrary-motion',
      'bound/no-off-scale-font-weight',
      'bound/no-physical-direction',
      'bound/no-arbitrary-breakpoint',
    ]) {
      await expect(cssPanel).toContainText(ruleId);
    }

    await page.getByRole('combobox', { name: 'Example' }).click();
    await page.getByRole('option', { name: 'Motion drift' }).click();
    const motionCssPanel = page.getByRole('tabpanel', { name: /^Issues \(/ });
    for (const ruleId of [
      'bound/no-arbitrary-motion',
      'bound/no-layout-animation',
      'bound/require-reduced-motion',
      'bound/no-transition-all',
    ]) {
      await expect(motionCssPanel).toContainText(ruleId);
    }

    await page.getByRole('combobox', { name: 'Example' }).click();
    await page.getByRole('option', { name: 'Clean card stylesheet, no issues' }).click();
    await expect(page.getByRole('status').filter({ hasText: /^No issues found$/ })).toBeVisible();

    await language.getByRole('button', { name: 'React (TSX)' }).click();
    await page.getByRole('combobox', { name: 'Example' }).click();
    await page.getByRole('option', { name: 'Responsive card with layout drift' }).click();
    await expect(page.getByRole('status').filter({ hasText: '9 issues' })).toBeVisible();
    const tsxPanel = page.getByRole('tabpanel', { name: 'Issues (9)' });
    await expect(tsxPanel).toContainText('bound/no-arbitrary-breakpoint');
    await expect(tsxPanel).toContainText('bound/no-physical-direction');
    await expect(tsxPanel).toContainText('bound/no-primitive-duplication');

    await page.getByRole('combobox', { name: 'Example' }).click();
    await page.getByRole('option', { name: 'Motion drift' }).click();
    const motionTsxPanel = page.getByRole('tabpanel', { name: /^Issues \(/ });
    for (const ruleId of [
      'bound/no-arbitrary-motion',
      'bound/no-layout-animation',
      'bound/require-reduced-motion',
    ]) {
      await expect(motionTsxPanel).toContainText(ruleId);
    }
  });
});

test.describe('overlay focus contracts', () => {
  test.use({ viewport: DESKTOP });

  test('Dialog: Escape closes the nested Combobox first, then the dialog, and focus returns', async ({
    page,
  }) => {
    await gotoHydrated(page, '/components/dialog/');
    const trigger = page.getByRole('button', { name: 'Rename token set' });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Rename token set' });
    await expect(dialog).toBeVisible();

    await dialog.getByRole('combobox', { name: 'Category' }).focus();
    await page.keyboard.press('ArrowDown');
    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(listbox).toBeHidden();
    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect.poll(() => isFocused(trigger)).toBe(true);
  });

  test('a controlled Combobox inside a Dialog keeps its selection through both Escapes', async ({
    page,
  }) => {
    await gotoHydrated(page, '/components/combobox/');
    const trigger = page.getByRole('button', { name: 'Open inside a dialog' });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Move token' });
    await expect(dialog).toBeVisible();

    const input = dialog.getByRole('combobox', { name: 'Destination category' });
    await input.focus();
    await page.keyboard.press('ArrowDown');
    await page.getByRole('option', { name: 'Color' }).click();
    await expect(input).toHaveValue('Color');

    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(input).toHaveValue('Color');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect.poll(() => isFocused(trigger)).toBe(true);

    await trigger.click();
    await expect(dialog.getByRole('combobox', { name: 'Destination category' })).toHaveValue(
      'Color',
    );
  });

  test('AlertDialog starts on Cancel and locks while the async confirm is pending', async ({
    page,
  }) => {
    await gotoHydrated(page, '/components/alert-dialog/');
    // Fake timers after hydration make the 1.5 second pending window deterministic.
    await page.clock.install();
    await page.getByRole('button', { name: 'Delete token set' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    const cancel = dialog.getByRole('button', { name: 'Cancel' });
    await expect.poll(() => isFocused(cancel)).toBe(true);

    const confirm = dialog.getByRole('button', { name: 'Delete token set' });
    await confirm.click();
    await expect(confirm).toHaveAttribute('aria-busy', 'true');
    await expect(cancel).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');
    await page.clock.runFor(1000);
    await expect(dialog).toBeVisible();
    await expect(confirm).toHaveAttribute('aria-busy', 'true');

    await page.clock.runFor(1000);
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Token set deleted')).toBeVisible();
  });

  test('AlertDialog keeps the dialog open with an inline alert when the request fails', async ({
    page,
  }) => {
    await gotoHydrated(page, '/components/alert-dialog/');
    await page.getByRole('switch', { name: 'Make the request fail' }).click();
    await page.clock.install();
    await page.getByRole('button', { name: 'Delete token set' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();

    const confirm = dialog.getByRole('button', { name: 'Delete token set' });
    await confirm.click();
    await expect(confirm).toHaveAttribute('aria-busy', 'true');
    await page.clock.runFor(2000);

    await expect(dialog.getByRole('alert')).toContainText('The server rejected the delete');
    await expect(dialog).toBeVisible();
    await expect(confirm).not.toHaveAttribute('aria-busy');
    const cancel = dialog.getByRole('button', { name: 'Cancel' });
    await expect(cancel).not.toHaveAttribute('aria-disabled');
    await cancel.click();
    await expect(dialog).toBeHidden();
  });

  test('Drawer stage Preview direction switches logical End docking between LTR and RTL', async ({
    page,
  }) => {
    await gotoHydrated(page, '/components/drawer/');
    const direction = page.getByRole('group', { name: 'Preview direction' });
    const side = page.getByRole('group', { name: 'Side' });
    await side.getByRole('button', { name: 'End' }).click();

    await page.getByRole('button', { name: 'Open token details' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const ltrBox = await dialog.boundingBox();
    expect(ltrBox?.x ?? 0).toBeGreaterThan(DESKTOP.width / 2);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await direction.getByRole('button', { name: 'RTL' }).click();
    await page.getByRole('button', { name: 'Open token details' }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS('direction', 'rtl');
    const rtlBox = await dialog.boundingBox();
    expect(rtlBox?.x ?? DESKTOP.width).toBeLessThan(DESKTOP.width / 2);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
});

test.describe('emulated user preferences', () => {
  test.use({ viewport: DESKTOP });

  test('OS dark mode paints the dark token set and browser chrome color', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await gotoHydrated(page, '/');
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
    await expect(page.locator('html')).not.toHaveAttribute('data-contrast', /.+/);
    const [canvas, darkCanvas] = await resolvedAndExpected(
      page,
      '--bound-surface-canvas',
      tokenValue('--bound-surface-canvas', 'dark'),
    );
    expect(canvas).toBe(darkCanvas);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#12161b');
  });

  test('OS increased contrast paints the light high contrast token set', async ({ page }) => {
    await page.emulateMedia({ contrast: 'more' });
    await gotoHydrated(page, '/');
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
    await expect(page.locator('html')).not.toHaveAttribute('data-contrast', /.+/);
    const [action, contrastAction] = await resolvedAndExpected(
      page,
      '--bound-action-primary-bg',
      tokenValue('--bound-action-primary-bg', 'light-contrast'),
    );
    expect(action).toBe(contrastAction);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#eef0f3');
  });

  test('OS dark mode combined with increased contrast paints the dark high contrast token set', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark', contrast: 'more' });
    await gotoHydrated(page, '/');
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
    await expect(page.locator('html')).not.toHaveAttribute('data-contrast', /.+/);
    const [canvas, darkContrastCanvas] = await resolvedAndExpected(
      page,
      '--bound-surface-canvas',
      tokenValue('--bound-surface-canvas', 'dark-contrast'),
    );
    const [action, darkContrastAction] = await resolvedAndExpected(
      page,
      '--bound-action-primary-bg',
      tokenValue('--bound-action-primary-bg', 'dark-contrast'),
    );
    expect(canvas).toBe(darkContrastCanvas);
    expect(action).toBe(darkContrastAction);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#090b0e');
  });

  test('reduced motion collapses spatial tokens while keeping crossfade and calm spinner', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoHydrated(page, '/');
    const toMs = (raw: string): number => {
      const trimmed = raw.trim();
      if (trimmed.endsWith('ms')) return Number.parseFloat(trimmed);
      if (trimmed.endsWith('s')) return Number.parseFloat(trimmed) * 1000;
      return Number.NaN;
    };
    for (const token of [
      '--bound-duration-fast',
      '--bound-duration-base',
      '--bound-duration-spring',
      '--bound-duration-ambient',
    ]) {
      expect(toMs(await cssVar(page, token)), token).toBe(0);
    }
    expect(toMs(await cssVar(page, '--bound-duration-crossfade'))).toBe(100);
    expect(toMs(await cssVar(page, '--bound-duration-spinner'))).toBe(2000);
    expect(await cssVar(page, '--bound-motion-enabled')).toBe('0');
  });

  test('motion workbench propagates tuned physics, viewport portals, OS reduced startup, and remediation focus', async ({
    page,
  }) => {
    await gotoHydrated(page, '/motion/');

    // Open Dialog at 1x and verify compiled spring duration and full-viewport backdrop.
    await page.getByRole('button', { name: 'Open Dialog' }).click();
    const dialog = page.getByRole('dialog', { name: 'Sample dialog' });
    await expect(dialog).toBeVisible();
    const at1x = await dialog.evaluate((el) => {
      const backdrop = document.querySelector('[class*="backdrop"]');
      return {
        duration: getComputedStyle(el).transitionDuration,
        backdrop: backdrop ? backdrop.getBoundingClientRect().toJSON() : null,
      };
    });
    expect(at1x.duration).toContain('0.33s');
    expect(at1x.backdrop?.width).toBe(DESKTOP.width);
    expect(at1x.backdrop?.height).toBe(DESKTOP.height);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Mid-motion reversal track clips safely and keeps the dot strictly inside bounds on flip.
    const track = page.getByTestId('interrupt-track');
    const puck = page.getByTestId('interrupt-puck');
    const beforeFlip = await Promise.all([
      track.evaluate((el) => ({
        overflow: getComputedStyle(el).overflow,
        rect: el.getBoundingClientRect().toJSON(),
      })),
      puck.evaluate((el) => el.getBoundingClientRect().toJSON()),
    ]);
    expect(beforeFlip[0].overflow).toBe('hidden');
    expect(beforeFlip[1].left).toBeGreaterThanOrEqual(beforeFlip[0].rect.left);
    expect(beforeFlip[1].right).toBeLessThanOrEqual(beforeFlip[0].rect.right);

    await page.getByRole('button', { name: 'Flip' }).click();
    await page.waitForTimeout(420);
    const afterFlip = await Promise.all([
      track.evaluate((el) => el.getBoundingClientRect().toJSON()),
      puck.evaluate((el) => el.getBoundingClientRect().toJSON()),
    ]);
    expect(afterFlip[1].left).toBeGreaterThan(beforeFlip[1].left);
    expect(afterFlip[1].right).toBeLessThanOrEqual(afterFlip[0].right);

    // Switch Playback to 0.25x and enable Show tokens; backdrop remains full-viewport and duration scales 4x.
    await page.getByRole('button', { name: '0.25x' }).click();
    await page.getByRole('button', { name: 'Show tokens' }).click();
    await page.getByRole('button', { name: 'Open Dialog' }).click();
    await expect(dialog).toBeVisible();
    const at025x = await dialog.evaluate((el) => {
      const backdrop = document.querySelector('[class*="backdrop"]');
      return {
        duration: getComputedStyle(el).transitionDuration,
        backdrop: backdrop ? backdrop.getBoundingClientRect().toJSON() : null,
      };
    });
    expect(at025x.duration).toContain('1.32s');
    expect(at025x.backdrop?.width).toBe(DESKTOP.width);
    expect(at025x.backdrop?.height).toBe(DESKTOP.height);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Too bouncy fails guardrails; Fix automatically restores compliance and focuses Motion guardrails.
    await page.getByRole('combobox', { name: 'System preset' }).click();
    await page.getByRole('option', { name: /Too bouncy/ }).click();
    const remediateBtn = page.getByTestId('motion-remediate').getByRole('button');
    await expect(remediateBtn).toBeVisible();
    await remediateBtn.click();
    await expect(remediateBtn).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Motion guardrails' })).toBeFocused();

    // In-stage governed toast returns keyboard focus to Trigger Toast on dismissal.
    const triggerToastBtn = page.getByRole('button', { name: 'Trigger Toast' });
    await triggerToastBtn.click();
    const dismissToastBtn = page
      .getByTestId('motion-stage')
      .getByRole('button', { name: 'Dismiss', exact: true });
    await expect(dismissToastBtn).toBeVisible();
    await dismissToastBtn.click();
    await expect(triggerToastBtn).toBeFocused();

    // Switching Editing motion group to Controls updates Export Dialog cleanly and exposes full JSON, CSS, and JS tabs.
    await page
      .getByRole('group', { name: 'Editing motion group' })
      .getByRole('button', { name: 'Controls' })
      .click();
    await page.getByTestId('motion-export').getByRole('button').click();
    const exportDialog = page.getByRole('dialog', { name: 'Export motion tokens' });
    await expect(exportDialog).toBeVisible();
    await expect(
      exportDialog.getByRole('textbox', { name: 'Exported W3C DTCG JSON motion tokens' }),
    ).toHaveValue(/"bound\.springDurationOf": "ease\.spring-snappy"/);
    await exportDialog.getByRole('tab', { name: 'CSS (tokens.css)' }).click();
    await expect(
      exportDialog.getByRole('textbox', { name: 'Exported CSS motion tokens' }),
    ).toHaveValue(/--_bound-full-duration-spring-snappy:/);
    await exportDialog.getByRole('tab', { name: 'JS / Motion' }).click();
    await expect(
      exportDialog.getByRole('textbox', { name: 'Exported JavaScript motion snippet' }),
    ).toHaveValue(/customSnappySpring/);
    await page.keyboard.press('Escape');
    await expect(exportDialog).toBeHidden();

    // OS reduced motion starts /motion/ in Reduced mode and allows nested Full restoration.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoHydrated(page, '/motion/');
    const stageProvider = page.getByTestId('motion-stage').locator('[data-motion]').first();
    await expect(stageProvider).toHaveAttribute('data-motion', 'reduced');
    await page
      .getByRole('group', { name: 'Stage motion mode' })
      .getByRole('button', { name: 'Full' })
      .click();
    await expect(stageProvider).toHaveAttribute('data-motion', 'full');
    const nestedMetrics = await stageProvider.evaluate((el) => ({
      rootEnabled: getComputedStyle(document.documentElement)
        .getPropertyValue('--bound-motion-enabled')
        .trim(),
      stageEnabled: getComputedStyle(el).getPropertyValue('--bound-motion-enabled').trim(),
      stageSpring: getComputedStyle(el).getPropertyValue('--bound-duration-spring').trim(),
    }));
    expect(nestedMetrics.rootEnabled).toBe('0');
    expect(nestedMetrics.stageEnabled).toBe('1');
    expect(nestedMetrics.stageSpring).toBe('330ms');
  });

  test('component pages expose motion toggle only where choreographed and Tabs indicator follows LTR and RTL', async ({
    page,
  }) => {
    await gotoHydrated(page, '/components/badge/');
    await expect(page.getByRole('group', { name: 'Motion' })).toHaveCount(0);

    await gotoHydrated(page, '/components/tabs/');
    await expect(page.getByRole('group', { name: 'Motion' })).toBeVisible();
    const tabsStage = page.locator('[data-testid="component-stage"], main');
    const tabsIndicator = tabsStage.getByRole('tablist').locator('[class*="indicator"]');
    await tabsStage.getByRole('tab', { name: 'Dark' }).click();
    const ltrLeft = await tabsIndicator.evaluate((el) =>
      parseFloat(getComputedStyle(el).getPropertyValue('--active-tab-left')),
    );
    expect(ltrLeft).toBeGreaterThan(0);

    await page
      .getByRole('group', { name: 'Direction' })
      .getByRole('button', { name: 'RTL' })
      .click();
    const rtlWidth = await tabsIndicator.evaluate((el) => el.getBoundingClientRect().width);
    expect(rtlWidth).toBeGreaterThan(10);
  });

  test('forced colors keeps control borders visible', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium emulates forced colors.');
    await page.emulateMedia({ forcedColors: 'active' });
    await gotoHydrated(page, '/tokens/');
    await page.getByRole('tab', { name: /^All tokens/ }).click();
    expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
    const controls = {
      'primary button': page.getByRole('button', { name: 'Download tokens (JSON)' }),
      'search input': page.getByRole('searchbox', { name: 'Search tokens' }),
      'pressed toggle button': page
        .getByRole('group', { name: 'Row density' })
        .getByRole('button', { pressed: true }),
    };
    for (const [name, control] of Object.entries(controls)) {
      const border = await control.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          width: parseFloat(style.borderTopWidth),
          style: style.borderTopStyle,
          color: style.borderTopColor,
          background: style.backgroundColor,
        };
      });
      expect(border.style, name).toBe('solid');
      expect(border.width, name).toBeGreaterThanOrEqual(1);
      expect(border.color, name).not.toBe(border.background);
    }
  });
});

test.describe('accessibility scan', () => {
  test.use({ viewport: DESKTOP });

  // Chromium audits every built page; Firefox and WebKit audit the core routes to stay fast.
  for (const theme of THEMES) {
    const { scheme, contrast } = themeAxes(theme);
    for (const route of builtRoutes()) {
      const core = (CORE_ROUTES as readonly string[]).includes(route);
      test(`${route} in ${theme} has no critical or serious axe violations and unique ids`, async ({
        page,
        browserName,
      }) => {
        test.skip(browserName !== 'chromium' && !core, 'Full route audit runs on Chromium.');
        await useStoredTheme(page, theme);
        await gotoHydrated(page, route);
        await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
        await expect(page.locator('html')).toHaveAttribute('data-contrast', contrast);
        expect(await blockingAxeViolations(page)).toEqual([]);
        expect(await duplicateIds(page)).toEqual([]);
      });
    }
  }
});

test.describe('accessibility scan on a phone', () => {
  test.use({ viewport: PHONE });

  for (const route of builtRoutes()) {
    test(`${route} at 390px has no critical or serious axe violations`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== 'chromium', 'Phone audit runs on Chromium.');
      await gotoHydrated(page, route);
      expect(await blockingAxeViolations(page)).toEqual([]);
    });
  }
});

test.describe('accessibility scan with overlays open', () => {
  test.use({ viewport: DESKTOP });

  const OVERLAYS: readonly (readonly [string, string, (page: Page) => Promise<void>])[] = [
    [
      'Dialog with an open Combobox list',
      '/components/dialog/',
      async (page) => {
        await page.getByRole('button', { name: 'Rename token set' }).click();
        await page.getByRole('combobox', { name: 'Category' }).focus();
        await page.keyboard.press('ArrowDown');
        await expect(page.getByRole('listbox')).toBeVisible();
      },
    ],
    [
      'AlertDialog',
      '/components/alert-dialog/',
      async (page) => {
        await page.getByRole('button', { name: 'Delete token set' }).click();
        await expect(page.getByRole('alertdialog')).toBeVisible();
      },
    ],
    [
      'Command palette',
      '/',
      async (page) => {
        await page.keyboard.press('ControlOrMeta+k');
        await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
      },
    ],
    [
      'Drawer',
      '/components/drawer/',
      async (page) => {
        await page.getByRole('button', { name: 'Open token details' }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
      },
    ],
    [
      'Select list',
      '/components/select/',
      async (page) => {
        await page.getByRole('combobox').first().click();
        await expect(page.getByRole('listbox')).toBeVisible();
      },
    ],
    [
      'Menu',
      '/components/menu/',
      async (page) => {
        await page.getByRole('button', { name: 'Token actions' }).click();
        await expect(page.getByRole('menu')).toBeVisible();
      },
    ],
  ];

  for (const [name, route, open] of OVERLAYS) {
    test(`${name} open has no critical or serious axe violations`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== 'chromium', 'Overlay audit runs on Chromium.');
      await gotoHydrated(page, route);
      await open(page);
      expect(await blockingAxeViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
    });
  }

  test('Create route loads directly, switches presets and composable axes, exports theme, and passes axe', async ({
    page,
    browserName,
  }) => {
    await gotoHydrated(page, '/create/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create a Bound UI theme');
    await expect(page.getByRole('heading', { name: 'Workspace members' })).toBeVisible();

    await page
      .getByRole('group', { name: 'Starter presets' })
      .getByRole('button', { name: 'Swiss Mono' })
      .click();
    await expect(page.getByTestId('workspace-brand-scope')).toHaveAttribute(
      'data-brand-example',
      'swiss',
    );

    await page.getByRole('button', { name: 'Export theme' }).click();
    const tokenDialog = page.getByRole('dialog', { name: /Export Swiss Mono theme/ });
    await expect(tokenDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tokenDialog).toBeHidden();

    if (browserName === 'chromium') {
      expect(await blockingAxeViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
    }
  });

  test('CheckboxGroup and RadioGroup toggles cause zero vertical layout shift', async ({
    page,
  }) => {
    const measureGroup = (els: Element[]) => {
      const group = els[0]?.closest('[role="group"], [role="radiogroup"]');
      const fieldRoot = group?.parentElement;
      const groupRect = fieldRoot?.getBoundingClientRect();
      const nextSiblingTop = fieldRoot?.nextElementSibling?.getBoundingClientRect().top ?? 0;
      return {
        rows: els.map((e) => {
          const r = e.closest('label')?.parentElement?.getBoundingClientRect();
          return {
            top: Math.round((r?.top ?? 0) * 10) / 10,
            h: Math.round((r?.height ?? 0) * 10) / 10,
          };
        }),
        groupBottom: Math.round((groupRect?.bottom ?? 0) * 10) / 10,
        nextSiblingTop: Math.round(nextSiblingTop * 10) / 10,
      };
    };

    await gotoHydrated(page, '/components/checkbox-group/');
    const cbs = page.getByRole('checkbox');
    const cbBefore = await cbs.evaluateAll(measureGroup);
    expect(cbBefore.groupBottom).toBeGreaterThan(0);
    expect(cbBefore.nextSiblingTop).toBeGreaterThan(cbBefore.groupBottom);
    await cbs.nth(0).click();
    expect(await cbs.evaluateAll(measureGroup)).toEqual(cbBefore);
    await cbs.nth(1).click();
    expect(await cbs.evaluateAll(measureGroup)).toEqual(cbBefore);

    await gotoHydrated(page, '/components/radio-group/');
    const radios = page.getByRole('radio');
    const radioBefore = await radios.evaluateAll(measureGroup);
    expect(radioBefore.groupBottom).toBeGreaterThan(0);
    expect(radioBefore.nextSiblingTop).toBeGreaterThan(radioBefore.groupBottom);
    await radios.nth(1).click();
    expect(await radios.evaluateAll(measureGroup)).toEqual(radioBefore);
    await radios.nth(2).click();
    expect(await radios.evaluateAll(measureGroup)).toEqual(radioBefore);
  });
});
