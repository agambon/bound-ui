// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMPONENT_IDS } from '@boundui/contracts/literals';
import { SITE_CONFIG } from '../../../site.config';

// Reads the real static build. `npm run build` produces apps/web/dist and its .htaccess; ci:check
// builds packages only, so locally this suite is skipped (and reported as skipped) when dist is
// absent. CI and REQUIRE_DIST=1 turn a missing build into a failure instead.
const ROOT = path.resolve(import.meta.dirname, '../../..');
const DIST = path.resolve(import.meta.dirname, '../dist');
const ASSETS = path.join(DIST, '_astro');
const HAS_DIST = fs.existsSync(path.join(DIST, 'index.html'));
const REQUIRE_DIST = Boolean(process.env.CI) || process.env.REQUIRE_DIST === '1';

/** Strings that survive minification and identify each heavy dependency. */
const SIGNATURES = {
  '@babel/parser': 'This experimental syntax requires enabling',
  postcss: 'CssSyntaxError',
  zod: '$ZodError',
} as const;

function read(relative: string): string {
  return fs.readFileSync(path.join(DIST, relative), 'utf8');
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function htmlPages(): string[] {
  return walk(DIST).filter(
    (file) =>
      file.endsWith('.html') && !fs.readFileSync(file, 'utf8').includes('http-equiv="refresh"'),
  );
}

/** Every JS chunk a page can load: its scripts, island components and renderers, and their imports. */
function chunkClosure(html: string): Set<string> {
  const roots = [
    ...html.matchAll(/<script\b[^>]*\bsrc="(\/_astro\/[^"]+\.js)"/g),
    ...html.matchAll(/<link\b[^>]*rel="modulepreload"[^>]*href="(\/_astro\/[^"]+\.js)"/g),
    ...html.matchAll(/\b(?:component|renderer)-url="(\/_astro\/[^"]+\.js)"/g),
  ].map((match) => path.basename(match[1] ?? ''));
  const seen = new Set<string>();
  const queue = [...roots];
  while (queue.length > 0) {
    const name = queue.pop() as string;
    if (seen.has(name)) continue;
    seen.add(name);
    const source = fs.readFileSync(path.join(ASSETS, name), 'utf8');
    for (const match of source.matchAll(/["'`](?:\.\/|\/_astro\/)([\w.-]+\.js)["'`]/g)) {
      if (match[1]) queue.push(match[1]);
    }
  }
  return seen;
}

function workerChunk(): string {
  const worker = fs.readdirSync(ASSETS).find((name) => /^checker\.worker.*\.js$/.test(name));
  if (!worker) throw new Error('No checker worker chunk in dist/_astro.');
  return worker;
}

/** The one chunk that constructs the worker; only the /checker/ island may load it. */
function workerLoaderChunk(): string {
  const worker = workerChunk();
  const loaders = fs
    .readdirSync(ASSETS)
    .filter((name) => name.endsWith('.js') && name !== worker)
    .filter((name) => fs.readFileSync(path.join(ASSETS, name), 'utf8').includes(worker));
  expect(loaders).toHaveLength(1);
  return loaders[0] as string;
}

describe('apps/web dist presence', () => {
  it.runIf(REQUIRE_DIST)('exists when CI or REQUIRE_DIST=1 asks for the built site', () => {
    expect(HAS_DIST, `${DIST} is missing. Run npm run build first.`).toBe(true);
  });
});

describe.skipIf(!HAS_DIST)('apps/web static build', () => {
  it('keeps @babel/parser, postcss, and zod out of every chunk except the checker worker', () => {
    const worker = workerChunk();
    for (const page of ['index.html', 'tokens/index.html', 'motion/index.html']) {
      const closure = chunkClosure(read(page));
      expect(closure.size, page).toBeGreaterThan(0);
      expect(closure.has(worker), page).toBe(false);
      for (const name of closure) {
        const source = fs.readFileSync(path.join(ASSETS, name), 'utf8');
        for (const [dependency, signature] of Object.entries(SIGNATURES)) {
          expect(source.includes(signature), `${dependency} loaded by ${page} in ${name}`).toBe(
            false,
          );
        }
      }
    }
    for (const file of walk(ASSETS).filter((name) => path.basename(name) !== worker)) {
      const source = fs.readFileSync(file, 'utf8');
      for (const [dependency, signature] of Object.entries(SIGNATURES)) {
        expect(source.includes(signature), `${dependency} found in ${path.basename(file)}`).toBe(
          false,
        );
      }
    }
    for (const page of htmlPages()) {
      const html = fs.readFileSync(page, 'utf8');
      for (const [dependency, signature] of Object.entries(SIGNATURES)) {
        expect(
          html.includes(signature),
          `${dependency} inlined in ${path.relative(DIST, page)}`,
        ).toBe(false);
      }
    }
  });

  it('confines the lint engine to the lazy checker worker, which only /checker/ loads', () => {
    const worker = workerChunk();
    const source = fs.readFileSync(path.join(ASSETS, worker), 'utf8');
    // Positive controls: the signatures do identify the bundled parsers.
    expect(source).toContain(SIGNATURES['@babel/parser']);
    expect(source).toContain(SIGNATURES.postcss);
    expect(
      fs.readFileSync(path.join(ROOT, 'node_modules/zod/v4/core/errors.js'), 'utf8'),
    ).toContain(SIGNATURES.zod);
    expect(source).not.toContain(SIGNATURES.zod);

    const loader = workerLoaderChunk();
    const loadingPages = htmlPages()
      .filter((page) => chunkClosure(fs.readFileSync(page, 'utf8')).has(loader))
      .map((page) => path.relative(DIST, page).replaceAll('\\', '/'));
    expect(loadingPages).toEqual(['checker/index.html']);
  });

  it('publishes non-empty machine mirrors, docs.md, tokens.dtcg.json, robots, and sitemap', () => {
    for (const file of [
      'llms.txt',
      'docs.md',
      'tokens.dtcg.json',
      'robots.txt',
      'sitemap-index.xml',
      '.htaccess',
    ]) {
      expect(read(file).trim().length, file).toBeGreaterThan(0);
    }
    expect(read('llms.txt')).toBe(
      fs.readFileSync(path.join(ROOT, 'packages/contracts/dist/llms.txt'), 'utf8'),
    );
    expect(read('docs.md')).toContain('## Quickstart');
    expect(() => JSON.parse(read('tokens.dtcg.json'))).not.toThrow();
    expect(read('robots.txt')).toMatch(/^Sitemap: https?:\/\/\S+\/sitemap-index\.xml$/m);
    const demoStub = read('demo/index.html');
    expect(demoStub).toContain('http-equiv="refresh" content="0;url=/create/"');
    expect(demoStub).toContain('name="robots" content="noindex"');
    const sitemapChunk = read('sitemap-0.xml');
    expect(sitemapChunk).toContain('/create/</loc>');
    expect(sitemapChunk).not.toContain('/demo/</loc>');
  });

  it('serves the AGENTS.md starter raw at /agents.md, byte for byte', () => {
    expect(read('agents.md')).toBe(fs.readFileSync(path.join(ROOT, 'examples/AGENTS.md'), 'utf8'));
  });

  it('serves a real ICO at the root /favicon.ico', () => {
    const ico = fs.readFileSync(path.join(DIST, 'favicon.ico'));
    expect([...ico.subarray(0, 4)]).toEqual([0x00, 0x00, 0x01, 0x00]);
    // The single entry's payload is a PNG starting right after the 22-byte header.
    expect(ico.readUInt32LE(18)).toBe(22);
    expect(ico.readUInt32LE(14)).toBe(ico.length - 22);
    expect([...ico.subarray(22, 26)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it('mirrors every component contract as Markdown with token usage and llms.txt back-link', () => {
    const footerMarker = `\n[Full index (llms.txt)](${SITE_CONFIG.origin}/llms.txt)`;
    for (const id of COMPONENT_IDS) {
      const mirror = read(`contracts/${id}.md`);
      const source = fs.readFileSync(
        path.join(ROOT, `packages/contracts/dist/markdown/${id}.md`),
        'utf8',
      );
      expect(mirror.trim().length, id).toBeGreaterThan(0);
      const baseBody = source.split(footerMarker)[0]!;
      expect(mirror.startsWith(baseBody), `${id} should preserve base contract Markdown`).toBe(
        true,
      );
      expect(mirror, `${id} should link back to llms.txt`).toContain(footerMarker.trim());
    }
    // Mirrors are read outside the site, so their demo links must be absolute (https://boundui.com).
    expect(read('contracts/button.md')).toContain(
      `Live demo: ${SITE_CONFIG.origin}/components/button/`,
    );
    expect(read('contracts/button.md')).toContain('## Tokens used');
    expect(SITE_CONFIG.origin).toMatch(/^https:\/\//);
  });

  it('gives every page a unique short title, a unique snippet length description, and valid JSON-LD', () => {
    const decode = (text: string) =>
      text
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&#x27;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
    const titles = new Map<string, string>();
    const descriptions = new Map<string, string>();
    const pages = htmlPages();
    expect(pages).toHaveLength(COMPONENT_IDS.length + 10);
    for (const page of pages) {
      const where = path.relative(DIST, page).replaceAll('\\', '/');
      const html = fs.readFileSync(page, 'utf8');
      const title = decode(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '');
      const description = decode(
        /<meta\b[^>]*\bname="description"[^>]*\bcontent="([^"]*)"/.exec(html)?.[1] ?? '',
      );
      expect(title.length, `${where} title "${title}"`).toBeGreaterThan(0);
      expect(title.length, `${where} title "${title}"`).toBeLessThan(60);
      expect(titles.get(title), `${where} repeats a title`).toBeUndefined();
      titles.set(title, where);
      expect(description.length, `${where} description`).toBeGreaterThanOrEqual(50);
      expect(description.length, `${where} description`).toBeLessThanOrEqual(160);
      expect(descriptions.get(description), `${where} repeats a description`).toBeUndefined();
      descriptions.set(description, where);

      const blocks = [
        ...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
      ];
      for (const [, json = ''] of blocks) {
        expect(() => JSON.parse(json), `${where} JSON-LD`).not.toThrow();
      }
    }
  });

  it('builds one page per component plus the site routes, with no repeated element id', () => {
    const pages = htmlPages();
    expect(pages).toHaveLength(COMPONENT_IDS.length + 10);
    for (const page of pages) {
      const html = fs.readFileSync(page, 'utf8');
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
      const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
      expect(duplicates, path.relative(DIST, page)).toEqual([]);
    }
  });

  it('wires dedicated route Open Graph PNG cards that exist in dist/', () => {
    const expectedRouteCards: Readonly<Record<string, string>> = {
      'index.html': '/og-image.png',
      'tokens/index.html': '/og-tokens.png',
      'motion/index.html': '/og-motion.png',
      'checker/index.html': '/og-checker.png',
      'components/index.html': '/og-components.png',
      'components/button/index.html': '/og-components.png',
      'create/index.html': '/og-create.png',
      'benchmarks/index.html': '/og-benchmarks.png',
      'docs/index.html': '/og-docs.png',
    };

    for (const [page, cardPath] of Object.entries(expectedRouteCards)) {
      const html = read(page);
      const expectedUrl = `${SITE_CONFIG.origin}${cardPath}`;
      expect(html, `${page} og:image`).toContain(
        `<meta property="og:image" content="${expectedUrl}">`,
      );
      expect(html, `${page} twitter:image`).toContain(
        `<meta name="twitter:image" content="${expectedUrl}">`,
      );
      const pngPath = path.join(DIST, cardPath.replace(/^\//, ''));
      expect(fs.existsSync(pngPath), `Missing ${cardPath} in dist/`).toBe(true);
      const header = [...fs.readFileSync(pngPath).subarray(0, 4)];
      expect(header, `${cardPath} PNG signature`).toEqual([0x89, 0x50, 0x4e, 0x47]);
    }
  });

  it('keeps heavy studio-only @boundui/ui primitives out of the /docs/ route JS closure', () => {
    const docsClosure = chunkClosure(read('docs/index.html'));
    const docsCode = [...docsClosure]
      .map((name) => fs.readFileSync(path.join(ASSETS, name), 'utf8'))
      .join('\n');
    const allOtherCode = fs
      .readdirSync(ASSETS)
      .filter((name) => name.endsWith('.js') && !docsClosure.has(name) && name !== workerChunk())
      .map((name) => fs.readFileSync(path.join(ASSETS, name), 'utf8'))
      .join('\n');

    // Positive control + exclusion check: these Base UI runtime markers ship in interactive route
    // chunks (Tabs, Slider, NumberField, RadioGroup, Menu) but must never leak into /docs/.
    for (const marker of [
      'aria-valuetext',
      'aria-valuemin',
      'role:`tablist`',
      'role:`tabpanel`',
      'role:`radiogroup`',
      'role:`menu`',
      'type:`range`',
    ]) {
      expect(allOtherCode, `positive control missing "${marker}" in interactive chunks`).toContain(
        marker,
      );
      expect(docsCode, `/docs/ JS closure leaked "${marker}"`).not.toContain(marker);
    }

    // Regression ceiling for the shared shell chunk (was 409.7 KB before preserved-module ESM).
    const shellChunk = [...docsClosure].find((name) => /^AppShell\..+\.js$/.test(name));
    expect(shellChunk, 'Expected AppShell chunk in /docs/ closure').toBeDefined();
    const shellBytes = fs.statSync(path.join(ASSETS, shellChunk!)).size;
    expect(shellBytes, `${shellChunk} (${shellBytes} B > 220 KB ceiling)`).toBeLessThanOrEqual(
      220_000,
    );
  });
});
