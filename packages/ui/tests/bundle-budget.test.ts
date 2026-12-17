/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import postcss, { type AnyNode } from 'postcss';
import { build as viteBuild } from 'vite';
import { describe, expect, it } from 'vitest';
import { CSS_LAYER_ORDER } from '@boundui/contracts/literals';
import { ALL_TOKEN_NAMES } from '@boundui/tokens';

// Reads the real build output; run `npm run build:ui` first (ci:check builds before testing).
const SRC = path.resolve(import.meta.dirname, '../src');
const DIST = path.resolve(import.meta.dirname, '../dist');
const TOKENS_CSS = path.resolve(import.meta.dirname, '../../tokens/dist/tokens.css');
const COMBINED_BUDGET_BYTES = 30_720;
const DATE_PICKER_COMBINED_BUDGET_BYTES = 7_168;

// Explicit gzip (level 9) ceilings for fixed top-level artifacts and preserved module categories.
// Every emitted .js and .css file under packages/ui/dist/ must match either a fixed artifact or a
// 1-to-1 preserved source module under packages/ui/src/; any stray output fails the suite.
const FIXED_ARTIFACT_BUDGETS_BYTES: Readonly<Record<string, number>> = {
  'base.css': 2_048,
  'base.unlayered.css': 2_048,
  'date-picker.css': 2_048,
  'date-picker.js': 1_024,
  'date-picker.unlayered.css': 2_048,
  'index.js': 2_048,
  'styles.css': 13_312,
  'styles.unlayered.css': 13_312,
  'theme-script.js': 1_024,
  'theme.js': 1_024,
  'theme/theme-store.js': 2_048,
};

function budgetForArtifact(file: string): number {
  const fixed = FIXED_ARTIFACT_BUDGETS_BYTES[file];
  if (fixed !== undefined) return fixed;
  if (file.endsWith('.module.css.js')) return 1_024;
  if (file.startsWith('theme/')) return 1_024;
  if (file.startsWith('components/')) return 3_072;
  throw new Error(`Unexpected dist artifact without a gzip budget: ${file}`);
}

function expectedDistArtifacts(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      expectedDistArtifacts(full, out);
    } else if (entry.name.endsWith('.module.css')) {
      const rel = path.relative(SRC, full).replace(/\\/g, '/');
      out.push(`${rel}.js`);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      const rel = path.relative(SRC, full).replace(/\\/g, '/');
      out.push(rel.replace(/\.(ts|tsx)$/, '.js'));
    }
  }
  return out;
}

function readDist(file: string): string {
  const full = path.join(DIST, file);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing ${file}; run npm run build:ui before the test suite.`);
  }
  return fs.readFileSync(full, 'utf8');
}

function listDistArtifacts(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) {
    throw new Error(`Missing ${dir}; run npm run build:ui before the test suite.`);
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listDistArtifacts(full, out);
    } else if (/\.(js|css)$/.test(entry.name)) {
      out.push(path.relative(DIST, full).replace(/\\/g, '/'));
    }
  }
  return out.sort();
}

function readTokensCss(): string {
  if (!fs.existsSync(TOKENS_CSS)) {
    throw new Error('Missing tokens.css; run npm run build:tokens before the test suite.');
  }
  return fs.readFileSync(TOKENS_CSS, 'utf8');
}

const LEGACY_PSEUDO_ELEMENT_RE = /^:(?:before|after|first-line|first-letter)(?![\w-])/i;

/** Returns every pseudo-element (`::...` or legacy single-colon) found inside any `:where(...)` call. */
function pseudoElementsInsideWhere(selector: string): string[] {
  const found: string[] = [];
  let bracket = 0;
  let quote: string | undefined;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote !== undefined) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = undefined;
      continue;
    }
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '[') bracket += 1;
    else if (ch === ']' && bracket > 0) bracket -= 1;
    else if (bracket === 0 && selector.slice(i, i + 7).toLowerCase() === ':where(') {
      let depth = 1;
      let innerBracket = 0;
      let innerQuote: string | undefined;
      let j = i + 7;
      for (; j < selector.length && depth > 0; j += 1) {
        const inner = selector[j];
        if (innerQuote !== undefined) {
          if (inner === '\\') j += 1;
          else if (inner === innerQuote) innerQuote = undefined;
          continue;
        }
        if (inner === '\\') {
          j += 1;
          continue;
        }
        if (inner === '"' || inner === "'") innerQuote = inner;
        else if (inner === '[') innerBracket += 1;
        else if (inner === ']' && innerBracket > 0) innerBracket -= 1;
        else if (innerBracket === 0) {
          if (inner === '(') depth += 1;
          else if (inner === ')') depth -= 1;
          else if (inner === ':') {
            const tail = selector.slice(j);
            const doubleMatch = /^::[\w-]+/.exec(tail);
            if (doubleMatch) {
              found.push(doubleMatch[0]);
              j += doubleMatch[0].length - 1;
            } else {
              const legacyMatch = LEGACY_PSEUDO_ELEMENT_RE.exec(tail);
              if (legacyMatch) {
                found.push(legacyMatch[0]);
                j += legacyMatch[0].length - 1;
              }
            }
          }
        }
      }
      i = j - 1;
    }
  }
  return found;
}

/** Verifies a stylesheet declares CSS_LAYER_ORDER first and wraps every rule in a single layer. */
function expectSingleLayerAfterOrder(rawCss: string, layerName: string): void {
  expect(rawCss.startsWith(`${CSS_LAYER_ORDER}\n`)).toBe(true);
  const body = rawCss
    .slice(CSS_LAYER_ORDER.length)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim();
  const escaped = layerName.replace('.', '\\.');
  expect(body).toMatch(new RegExp(`^@layer ${escaped}\\s*\\{`));
  // The layer's opening brace must close only at the final character, so no rule sits outside it.
  let depth = 0;
  const closesAt = [...body].findIndex((char) => {
    if (char === '{') depth += 1;
    if (char === '}') depth -= 1;
    return char === '}' && depth === 0;
  });
  expect(closesAt).toBe(body.length - 1);
}

describe('@boundui/ui build output', () => {
  it('assigns an explicit gzip budget to every emitted JS and CSS artifact with zero surprises', () => {
    const emitted = listDistArtifacts(DIST);
    const expected = [
      'base.css',
      'base.unlayered.css',
      'date-picker.css',
      'date-picker.unlayered.css',
      'styles.css',
      'styles.unlayered.css',
      ...expectedDistArtifacts(SRC),
    ].sort();
    expect(emitted).toEqual(expected);

    for (const file of emitted) {
      const ceiling = budgetForArtifact(file);
      const gzipped = gzipSync(readDist(file), { level: 9 }).byteLength;
      expect(gzipped, `${file} (${gzipped} B gzip > ${ceiling} B budget)`).toBeLessThanOrEqual(
        ceiling,
      );
    }
  });

  // Measures the full @boundui/ui core wrapper surface bundled as a consumer would ship it
  // (excluding externalized react, react-dom, and @base-ui/react) plus styles.css, and verifies
  // the optional @boundui/ui/date-picker subpath adds 0 bytes to core.
  it('keeps @boundui/ui core within 30 KB gzip and isolates @boundui/ui/date-picker into its own subpath bundle', async () => {
    const bundleEntry = async (entryFile: string) => {
      const result = await viteBuild({
        configFile: false,
        logLevel: 'silent',
        build: {
          write: false,
          minify: true,
          rollupOptions: {
            input: path.join(DIST, entryFile),
            preserveEntrySignatures: 'strict',
            external: [
              'react',
              'react-dom',
              'react/jsx-runtime',
              /^@base-ui\/react/,
              /^@boundui\//,
            ],
            output: { format: 'es' },
          },
        },
      });
      const output = Array.isArray(result)
        ? result.flatMap((bundle) => bundle.output)
        : 'output' in result
          ? result.output
          : [];
      const chunks = output.filter(
        (item): item is Extract<typeof item, { type: 'chunk' }> => item.type === 'chunk',
      );
      return {
        code: chunks.map((chunk) => chunk.code).join('\n'),
        moduleIds: chunks.flatMap((chunk) => chunk.moduleIds.map((id) => id.replace(/\\/g, '/'))),
      };
    };

    const coreBundle = await bundleEntry('index.js');
    expect(coreBundle.code.length).toBeGreaterThan(0);
    expect(coreBundle.moduleIds.filter((id) => id.includes('/components/date-picker/'))).toEqual(
      [],
    );
    expect(coreBundle.code).not.toContain('Previous month');
    const coreCss = readDist('styles.css');
    expect(coreCss).not.toContain('data-outside');

    const coreGzipped =
      gzipSync(coreBundle.code, { level: 9 }).byteLength +
      gzipSync(coreCss, { level: 9 }).byteLength;
    expect(coreGzipped).toBeLessThanOrEqual(COMBINED_BUDGET_BYTES);

    const dpBundle = await bundleEntry('date-picker.js');
    const dpCss = readDist('date-picker.css');
    expect(
      dpBundle.moduleIds.some((id) => id.includes('/components/date-picker/DatePicker.js')),
    ).toBe(true);
    expect(
      dpBundle.moduleIds.some((id) => id.includes('/components/date-picker/DateRangePicker.js')),
    ).toBe(true);
    expect(dpBundle.code).toContain('Previous month');
    expect(dpCss).toContain('data-outside');
    const dpGzipped =
      gzipSync(dpBundle.code, { level: 9 }).byteLength + gzipSync(dpCss, { level: 9 }).byteLength;
    expect(dpGzipped).toBeLessThanOrEqual(DATE_PICKER_COMBINED_BUDGET_BYTES);
  });

  it('keeps dist/theme-script.js zero-dependency, React-free, and free of use client', () => {
    const themeScript = readDist('theme-script.js');
    expect(themeScript).not.toMatch(/^\s*import\s/m);
    expect(themeScript).not.toMatch(/\bimport\s*[({'"]/);
    expect(themeScript).not.toMatch(/\brequire\s*\(/);
    expect(themeScript).not.toMatch(/\breact\b/i);
    expect(themeScript).not.toMatch(/['"]use client['"]/);
  });

  it('marks client entrypoints and preserved modules with use client and emits type declarations', () => {
    const clientJs = listDistArtifacts(DIST).filter(
      (file) => file.endsWith('.js') && file !== 'theme-script.js',
    );
    expect(clientJs).toContain('index.js');
    expect(clientJs).toContain('theme.js');
    expect(clientJs).toContain('theme/theme-store.js');
    for (const file of clientJs) {
      expect(readDist(file), `${file} missing use client directive`).toMatch(
        /^['"]use client['"];/,
      );
    }
    expect(fs.existsSync(path.join(DIST, 'index.d.ts'))).toBe(true);
    expect(fs.existsSync(path.join(DIST, 'date-picker.d.ts'))).toBe(true);
    expect(fs.existsSync(path.join(DIST, 'theme.d.ts'))).toBe(true);
    expect(fs.existsSync(path.join(DIST, 'theme-script.d.ts'))).toBe(true);
  });

  it('begins tokens.css, styles.css, date-picker.css, and base.css with the unified CSS_LAYER_ORDER', () => {
    expect(readTokensCss().startsWith(`${CSS_LAYER_ORDER}\n`)).toBe(true);
    expect(readDist('styles.css').startsWith(`${CSS_LAYER_ORDER}\n`)).toBe(true);
    expect(readDist('date-picker.css').startsWith(`${CSS_LAYER_ORDER}\n`)).toBe(true);
    expect(readDist('base.css').startsWith(`${CSS_LAYER_ORDER}\n`)).toBe(true);
  });

  it('emits no data: URIs, which production CSP blocks', () => {
    expect(readDist('styles.css')).not.toMatch(/data:/i);
    expect(readDist('date-picker.css')).not.toMatch(/data:/i);
    expect(readDist('base.css')).not.toMatch(/data:/i);
  });

  it('keeps every styles.css and date-picker.css rule inside bound.components with zero bare global selectors', () => {
    const stylesCss = readDist('styles.css');
    expectSingleLayerAfterOrder(stylesCss, 'bound.components');
    expectSingleLayerAfterOrder(readDist('date-picker.css'), 'bound.components');

    const forbiddenBare = new Set(['html', 'body', 'h1', 'h2', '::selection', '.bound-prose']);
    const root = postcss.parse(stylesCss);
    const leaked: string[] = [];
    root.walkRules((rule) => {
      for (const selector of rule.selectors) {
        const trimmed = selector.trim();
        if (forbiddenBare.has(trimmed) || trimmed.includes('.bound-prose')) {
          leaked.push(trimmed);
        }
      }
    });
    expect(leaked).toEqual([]);
  });

  it('emits unlayered styles mirrors with zero @layer declarations or blocks', () => {
    expect(readDist('styles.unlayered.css')).not.toMatch(/@layer/);
    expect(readDist('date-picker.unlayered.css')).not.toMatch(/@layer/);
  });

  it('keeps every base.css rule inside bound.base and references only registered tokens', () => {
    const baseCss = readDist('base.css');
    expectSingleLayerAfterOrder(baseCss, 'bound.base');

    const registered = new Set<string>(ALL_TOKEN_NAMES);
    const used = new Set(baseCss.match(/--bound-[a-z0-9-]+/g) ?? []);
    expect(used.size).toBeGreaterThan(0);
    expect([...used].filter((name) => !registered.has(name))).toEqual([]);
  });

  it('emits base.unlayered.css with zero @layer rules, :where() wrapping, and unwrapped ::selection', () => {
    const unlayered = readDist('base.unlayered.css');
    expect(unlayered).not.toMatch(/@layer/);
    expect(unlayered).not.toContain(':where(::selection)');

    const root = postcss.parse(unlayered);
    const selectors: string[] = [];
    root.walkRules((rule) => {
      let parent: AnyNode | undefined = rule.parent;
      while (parent !== undefined) {
        if (parent.type === 'atrule' && parent.name.toLowerCase().endsWith('keyframes')) return;
        parent = parent.parent;
      }
      for (const selector of rule.selectors) {
        const trimmed = selector.trim();
        selectors.push(trimmed);
        expect(pseudoElementsInsideWhere(trimmed), trimmed).toEqual([]);
        if (trimmed.startsWith('::') || LEGACY_PSEUDO_ELEMENT_RE.test(trimmed)) {
          expect(trimmed.startsWith(':where('), trimmed).toBe(false);
        } else {
          expect(trimmed.startsWith(':where('), trimmed).toBe(true);
        }
      }
    });

    expect(selectors).toContain(':where(html)');
    expect(selectors).toContain(':where(body)');
    expect(selectors).toContain(':where(h1)');
    expect(selectors).toContain(':where(.bound-prose)');
    expect(selectors).toContain('::selection');
  });

  it('references only registered --bound-* tokens in styles.css and date-picker.css', () => {
    const registered = new Set<string>(ALL_TOKEN_NAMES);
    const used = new Set([
      ...(readDist('styles.css').match(/--bound-[a-z0-9-]+/g) ?? []),
      ...(readDist('date-picker.css').match(/--bound-[a-z0-9-]+/g) ?? []),
    ]);
    expect([...used].filter((name) => !registered.has(name))).toEqual([]);
  });
});
