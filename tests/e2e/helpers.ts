import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';

export { CORE_ROUTES } from '../../apps/web/src/lib/routes';

export const DIST_DIR = path.resolve(import.meta.dirname, '..', '..', 'apps', 'web', 'dist');

export const THEMES = ['light', 'dark', 'light-contrast', 'dark-contrast'] as const;
export type Theme = (typeof THEMES)[number];

export function themeAxes(theme: Theme): {
  readonly scheme: 'light' | 'dark';
  readonly contrast: 'standard' | 'high';
} {
  switch (theme) {
    case 'light':
      return { scheme: 'light', contrast: 'standard' };
    case 'dark':
      return { scheme: 'dark', contrast: 'standard' };
    case 'light-contrast':
      return { scheme: 'light', contrast: 'high' };
    case 'dark-contrast':
      return { scheme: 'dark', contrast: 'high' };
  }
}

/** Every page in the build: each sitemap entry plus the 404 page, which the sitemap omits. */
export function builtRoutes(): string[] {
  const sitemapPath = path.join(DIST_DIR, 'sitemap-0.xml');
  if (!fs.existsSync(sitemapPath)) {
    throw new Error('apps/web/dist/sitemap-0.xml is missing. Run npm run build first.');
  }
  const sitemap = fs.readFileSync(sitemapPath, 'utf8');
  const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (match) => new URL(match[1] ?? '').pathname,
  );
  if (routes.length === 0) throw new Error('apps/web/dist/sitemap-0.xml lists no routes.');
  return [...routes, '/404.html'];
}

interface BuiltManifest {
  tokens: { name: string; values: Record<Theme, string> }[];
  contrastPairs: {
    theme: Theme;
    foregroundToken: string;
    backgroundToken: string;
    wcagRatio: number;
  }[];
}

function readManifest(): BuiltManifest {
  const manifestPath = path.resolve(
    import.meta.dirname,
    '..',
    '..',
    'packages',
    'tokens',
    'dist',
    'tokens.manifest.json',
  );
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as BuiltManifest;
}

/** The measured WCAG ratio of one foreground on one background, formatted as the site shows it. */
export function pairRatio(foreground: string, background: string, theme: Theme): string {
  const pair = readManifest().contrastPairs.find(
    (entry) =>
      entry.theme === theme &&
      entry.foregroundToken === foreground &&
      entry.backgroundToken === background,
  );
  if (!pair) throw new Error(`No ${theme} contrast pair for ${foreground} on ${background}.`);
  return `${pair.wcagRatio.toFixed(2)}:1`;
}

/** A token's authored value in one theme, read from the built manifest the site ships. */
export function tokenValue(name: string, theme: Theme): string {
  const manifest = readManifest();
  const value = manifest.tokens.find((token) => token.name === name)?.values[theme];
  if (!value) throw new Error(`${name} has no ${theme} value in the token manifest.`);
  return value;
}

/** global-setup serves apps/web/dist on a random port and publishes it here. */
export function siteUrl(route: string): string {
  const base = process.env.TEST_BASE_URL;
  if (!base) throw new Error('TEST_BASE_URL is unset; tests/e2e/global-setup.ts must run first.');
  return new URL(route, base).href;
}

/** Every `Header always set` response header that scripts/build-htaccess.mjs wrote for production. */
export function productionHeaders(): Record<string, string> {
  const file = path.join(DIST_DIR, '.htaccess');
  if (!fs.existsSync(file)) throw new Error(`${file} is missing. Run npm run build first.`);
  const headers: Record<string, string> = {};
  for (const match of fs
    .readFileSync(file, 'utf8')
    .matchAll(/^\s*Header always set ([\w-]+) "([^"]+)"$/gm)) {
    if (match[1] && match[2]) headers[match[1]] = match[2];
  }
  return headers;
}

/** The exact Content-Security-Policy scripts/build-htaccess.mjs wrote for production. */
export function productionCsp(): string {
  const csp = productionHeaders()['Content-Security-Policy'];
  if (!csp) throw new Error('apps/web/dist/.htaccess has no Content-Security-Policy header.');
  return csp;
}

/** Stores both theme axes the way the site does, so the inline head script applies them before first paint. */
export async function useStoredTheme(page: Page, theme: Theme): Promise<void> {
  const { scheme, contrast } = themeAxes(theme);
  await page.addInitScript(
    ([storedTheme, storedContrast]) => {
      localStorage.setItem('bound-theme', storedTheme);
      localStorage.setItem('bound-contrast', storedContrast);
    },
    [scheme, contrast] as const,
  );
}

/**
 * Waits until every island has hydrated and the shell's effects have run. Astro drops `ssr` when
 * hydration starts, before React flushes effects, so the shell's `data-shell-ready` flag is what
 * proves its global keyboard listener is attached.
 */
export async function waitHydrated(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      document.querySelectorAll('astro-island').length > 0 &&
      document.querySelectorAll('astro-island[ssr]').length === 0 &&
      document.documentElement.dataset.shellReady === 'true',
  );
}

export async function gotoHydrated(page: Page, route: string): Promise<void> {
  await page.goto(siteUrl(route));
  await waitHydrated(page);
}

export async function isFocused(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => element === document.activeElement);
}

/** Presses Tab until `target` has focus, failing loudly instead of looping forever. */
export async function tabTo(page: Page, target: Locator, maxPresses = 80): Promise<void> {
  for (let press = 0; press < maxPresses; press += 1) {
    if (await isFocused(target)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Focus never reached the target after ${maxPresses} Tab presses.`);
}

export function duplicateIds(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const seen = new Set<string>();
    const repeated = new Set<string>();
    for (const element of document.querySelectorAll('[id]')) {
      if (seen.has(element.id)) repeated.add(element.id);
      seen.add(element.id);
    }
    return [...repeated];
  });
}
