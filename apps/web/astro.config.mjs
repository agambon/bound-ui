import { execFileSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { SITE_CONFIG } from '../../site.config.ts';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
const GIT_DATE_CACHE = new Map();

function fallbackModifiedDate() {
  const epoch = process.env.SOURCE_DATE_EPOCH?.trim();
  if (epoch && /^\d+$/.test(epoch)) {
    return new Date(Number(epoch) * 1000).toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function gitModifiedDate(repoRelativePaths = []) {
  const key = repoRelativePaths.join('\0');
  const cached = GIT_DATE_CACHE.get(key);
  if (cached) return cached;

  let date = '';
  try {
    const args = ['log', '-1', '--format=%cs'];
    if (repoRelativePaths.length > 0) args.push('--', ...repoRelativePaths);
    const output = execFileSync('git', args, {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(output)) date = output;
  } catch {
    date = '';
  }
  if (!date && repoRelativePaths.length > 0) {
    date = gitModifiedDate([]);
  }
  const resolved = date || fallbackModifiedDate();
  GIT_DATE_CACHE.set(key, resolved);
  return resolved;
}

const ROUTE_SOURCES = {
  '/': [
    'apps/web/src/pages/index.astro',
    'apps/web/src/components/OverviewPage.tsx',
    'apps/web/src/components/OverviewHero.tsx',
  ],
  '/tokens/': [
    'apps/web/src/pages/tokens.astro',
    'packages/tokens/src',
    'apps/web/src/components/workbench',
  ],
  '/motion/': [
    'apps/web/src/pages/motion.astro',
    'packages/tokens/src/protected/motion.tokens.json',
    'apps/web/src/components/motion',
  ],
  '/create/': [
    'apps/web/src/pages/create.astro',
    'apps/web/src/components/CreatePage.tsx',
    'apps/web/src/components/WorkspacePreview.tsx',
    'packages/tokens/src/theme-recipe.ts',
  ],
  '/checker/': [
    'apps/web/src/pages/checker.astro',
    'apps/web/src/components/DriftChecker.tsx',
    'packages/lint/src',
  ],
  '/benchmarks/': [
    'apps/web/src/pages/benchmarks.astro',
    'apps/web/src/components/BenchmarksPage.tsx',
    'apps/web/src/data/agent-eval-results.json',
  ],
  '/components/': [
    'apps/web/src/pages/components/index.astro',
    'apps/web/src/components/ComponentCatalog.tsx',
  ],
  '/docs/': [
    'apps/web/src/pages/docs.astro',
    'apps/web/src/components/docs',
    'apps/web/src/lib/docs-snippets.ts',
  ],
  '/privacy/': ['apps/web/src/pages/privacy.astro'],
};

function sourcesForPathname(pathname) {
  if (pathname in ROUTE_SOURCES) return ROUTE_SOURCES[pathname];
  const componentMatch = /^\/components\/([a-z0-9-]+)\/$/.exec(pathname);
  if (componentMatch?.[1]) {
    const id = componentMatch[1];
    return [
      `packages/contracts/src/data/components/${id}.ts`,
      `packages/ui/src/components/${id}`,
      'apps/web/src/pages/components/[id].astro',
    ];
  }
  return [];
}

export default defineConfig({
  site: SITE_CONFIG.origin,
  integrations: [
    react(),
    sitemap({
      filter: (page) => !page.endsWith('/demo/'),
      serialize(item) {
        const pathname = new URL(item.url).pathname;
        return { ...item, lastmod: gitModifiedDate(sourcesForPathname(pathname)) };
      },
    }),
  ],
  build: {
    // Prevent Astro from auto-inlining CSS chunks as <style> tags that fail strict style-src CSP.
    inlineStylesheets: 'never',
  },
  vite: {
    build: {
      // Never inline small assets as data: URIs so img-src 'self' stays clean with zero data: allowance.
      assetsInlineLimit: 0,
    },
    worker: {
      // Module worker format supports clean ES imports for @babel/parser and postcss in /checker/.
      format: 'es',
    },
  },
});
