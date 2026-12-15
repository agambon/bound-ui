import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ALL_TOKEN_NAMES,
  BRAND_ACCENT_TOKEN_SPECS,
  BRAND_THEME_FILES,
  BRAND_TOKEN_NAMES,
  CSS_LAYER_NAMES,
  CSS_LAYER_ORDER,
  PROTECTED_TOKEN_NAMES,
  SCOPED_TOKEN_NAMES,
  TOKEN_CATEGORIES,
  WCAG_CONTRAST_FLOORS,
  type ContrastRole,
  type MotionProofId,
  type ThemeMode,
  type TokenManifest,
  type TokenName,
} from '../src/index.js';
import {
  CASCADE_GAPS,
  DEFAULT_MOTION_BOUNDS,
  DEFAULT_SPRING_GRID,
  MAX_SETTLING_MS,
  evaluateMotionGuardrails,
  remediateSpring,
  resolveMotionForElement,
  selectMotionTransition,
  solveSpring,
  type BoundSpringConfig,
} from '../src/motion-solver.js';
import { proveMotionTokens } from '../src/motion-proof.js';

const PACKAGE_DIR = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(PACKAGE_DIR, 'dist');
const SRC_DIR = path.join(PACKAGE_DIR, 'src');

function readDist(file: string): string {
  const full = path.join(DIST_DIR, file);
  if (!fs.existsSync(full)) throw new Error(`${file} is missing; run npm run build:tokens first.`);
  return fs.readFileSync(full, 'utf8');
}

type JsonObject = Record<string, unknown>;
const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Collects every DTCG token node keyed by its dotted path. */
function flattenTokens(tree: JsonObject, at: string[] = [], out = new Map<string, JsonObject>()) {
  for (const [key, node] of Object.entries(tree)) {
    if (key.startsWith('$') || !isObject(node)) continue;
    if ('$value' in node) out.set([...at, key].join('.'), node);
    else flattenTokens(node, [...at, key], out);
  }
  return out;
}

const readSource = (rel: string): JsonObject =>
  JSON.parse(fs.readFileSync(path.join(SRC_DIR, rel), 'utf8')) as JsonObject;

const manifest = JSON.parse(readDist('tokens.manifest.json')) as TokenManifest;
const css = readDist('tokens.css');
const unlayeredCss = readDist('tokens.unlayered.css');
const toCssName = (dotted: string) => `--bound-${dotted.replace(/\./g, '-')}`;

describe('token registry coverage', () => {
  it('defines every registered token exactly once with zero extras', () => {
    const names = manifest.tokens.map((t) => t.name);
    expect(names).toEqual([...ALL_TOKEN_NAMES]);
    expect(new Set(names).size).toBe(ALL_TOKEN_NAMES.length);
  });

  it('keeps manifest tiers aligned with the canonical token registry', () => {
    const scoped = new Set<string>(SCOPED_TOKEN_NAMES);
    for (const token of manifest.tokens) {
      expect(token.tier, token.name).toBe(scoped.has(token.name) ? 'scoped' : 'protected');
    }
  });

  it('assigns every token a category from TOKEN_CATEGORIES and uses each category', () => {
    const used = new Set(manifest.tokens.map((t) => t.category));
    expect([...used].sort()).toEqual([...TOKEN_CATEGORIES].sort());
  });

  it('declares bound.tier in every source file to match its folder', () => {
    const files: [string, 'protected' | 'scoped'][] = [
      ['protected/primitives.tokens.json', 'protected'],
      ['protected/semantic.light.tokens.json', 'protected'],
      ['protected/semantic.dark.tokens.json', 'protected'],
      ['protected/semantic.light-contrast.tokens.json', 'protected'],
      ['protected/semantic.dark-contrast.tokens.json', 'protected'],
      ['protected/density.tokens.json', 'protected'],
      ['protected/motion.tokens.json', 'protected'],
      ['scoped/components.tokens.json', 'scoped'],
      ['scoped/spacing-roles.tokens.json', 'scoped'],
      ['scoped/typography.tokens.json', 'scoped'],
    ];
    for (const [file, tier] of files) {
      for (const [tokenPath, node] of flattenTokens(readSource(file))) {
        const extensions = isObject(node.$extensions) ? node.$extensions : {};
        expect(extensions['bound.tier'], `${file} ${tokenPath}`).toBe(tier);
      }
    }
  });

  it('defines the same semantic tokens in all four theme sources', () => {
    const keys = (theme: ThemeMode) => [
      ...flattenTokens(readSource(`protected/semantic.${theme}.tokens.json`)).keys(),
    ];
    expect(keys('dark')).toEqual(keys('light'));
    expect(keys('light-contrast')).toEqual(keys('light'));
    expect(keys('dark-contrast')).toEqual(keys('light'));
  });

  it('never lets a scoped token redefine a protected token name', () => {
    const protectedNames = new Set<string>(PROTECTED_TOKEN_NAMES);
    const scopedSourceNames = [
      ...flattenTokens(readSource('scoped/components.tokens.json')).keys(),
      ...flattenTokens(readSource('scoped/spacing-roles.tokens.json')).keys(),
      ...flattenTokens(readSource('scoped/typography.tokens.json')).keys(),
    ].map(toCssName);
    expect(scopedSourceNames.filter((n) => protectedNames.has(n))).toEqual([]);

    const scopedBlock =
      /:root, \[data-theme\], \[data-contrast\], \[data-density\], \[data-motion\] \{([^}]*)\}/.exec(
        css,
      )?.[1] ?? '';
    const declared = [...scopedBlock.matchAll(/(--bound-[a-z0-9-]+):/g)].map((m) => m[1]);
    expect([...declared].sort()).toEqual([...SCOPED_TOKEN_NAMES].sort());
  });

  it('registers measure.page as protected typography and the four spacing roles as scoped spacing aliases', () => {
    const byName = new Map(manifest.tokens.map((t) => [t.name, t]));
    const pageMeasure = byName.get('--bound-measure-page');
    expect(pageMeasure).toMatchObject({
      path: 'measure.page',
      tier: 'protected',
      category: 'typography',
      dtcgType: 'dimension',
      values: {
        light: '76rem',
        dark: '76rem',
        'light-contrast': '76rem',
        'dark-contrast': '76rem',
      },
    });
    expect(css).toContain('--bound-measure-page: 76rem;');

    const spacingRoles: readonly [TokenName, string, string][] = [
      ['--bound-inline-gap', 'inline.gap', 'var(--bound-space-2)'],
      ['--bound-stack-gap', 'stack.gap', 'var(--bound-space-4)'],
      ['--bound-group-gap', 'group.gap', 'var(--bound-space-6)'],
      ['--bound-section-gap', 'section.gap', 'var(--bound-space-12)'],
    ];
    for (const [name, expectedPath, alias] of spacingRoles) {
      expect(byName.get(name), name).toMatchObject({
        path: expectedPath,
        tier: 'scoped',
        category: 'spacing',
        dtcgType: 'dimension',
        values: {
          light: alias,
          dark: alias,
          'light-contrast': alias,
          'dark-contrast': alias,
        },
      });
      expect(css).toContain(`${name}: ${alias};`);
    }
  });

  it('registers the six heading role tokens as scoped typography aliases', () => {
    const byName = new Map(manifest.tokens.map((t) => [t.name, t]));
    const headingRoles: readonly [TokenName, string, string][] = [
      ['--bound-type-h1-size', 'type.h1.size', 'var(--bound-text-3xl)'],
      ['--bound-type-h2-size', 'type.h2.size', 'var(--bound-text-2xl)'],
      ['--bound-type-h3-size', 'type.h3.size', 'var(--bound-text-xl)'],
      ['--bound-type-h4-size', 'type.h4.size', 'var(--bound-text-lg)'],
      ['--bound-type-h5-size', 'type.h5.size', 'var(--bound-text-base)'],
      ['--bound-type-h6-size', 'type.h6.size', 'var(--bound-text-sm)'],
    ];
    for (const [name, expectedPath, alias] of headingRoles) {
      expect(byName.get(name), name).toMatchObject({
        path: expectedPath,
        tier: 'scoped',
        category: 'typography',
        dtcgType: 'dimension',
        values: {
          light: alias,
          dark: alias,
          'light-contrast': alias,
          'dark-contrast': alias,
        },
      });
      expect(css).toContain(`${name}: ${alias};`);
    }
  });
});

describe('color gamut', () => {
  const colorTokens = manifest.tokens.filter((t) => t.dtcgType === 'color');

  it('covers every color token with a hex preview and gamut flags', () => {
    expect(colorTokens.length).toBeGreaterThan(0);
    for (const token of colorTokens) {
      expect(token.hexPreview, token.name).toBeDefined();
      expect(token.inSrgbGamut, token.name).toBeDefined();
      for (const hex of Object.values(token.hexPreview ?? {})) {
        expect(hex, token.name).toMatch(/^#[0-9a-f]{6}([0-9a-f]{2})?$/);
      }
    }
  });

  it('keeps 100% of color tokens inside sRGB across all four themes', () => {
    const outside = colorTokens.filter(
      (t) =>
        !(
          t.inSrgbGamut?.light &&
          t.inSrgbGamut.dark &&
          t.inSrgbGamut['light-contrast'] &&
          t.inSrgbGamut['dark-contrast']
        ),
    );
    expect(outside.map((t) => t.name)).toEqual([]);
  });
});

describe('contrast proof', () => {
  const ALL_THEMES: readonly ThemeMode[] = ['light', 'dark', 'light-contrast', 'dark-contrast'];
  const MIN: Record<ThemeMode, Record<ContrastRole, number>> = {
    light: { display: 4.5, text: 4.5, ui: 3, focus: 3 },
    dark: { display: 4.5, text: 4.5, ui: 3, focus: 3 },
    'light-contrast': { display: 7, text: 7, ui: 4.5, focus: 4.5 },
    'dark-contrast': { display: 7, text: 7, ui: 4.5, focus: 4.5 },
  };

  it('measures every role in every theme with an identical pair set', () => {
    const counts = (theme: ThemeMode) => manifest.contrastPairs.filter((p) => p.theme === theme);
    expect(counts('light').length).toBeGreaterThan(0);
    for (const theme of ALL_THEMES) {
      expect(counts(theme).length, theme).toBe(counts('light').length);
      const roles = new Set(counts(theme).map((p) => p.role));
      expect([...roles].sort(), theme).toEqual(['display', 'focus', 'text', 'ui']);
    }
  });

  it('passes the WCAG 2.1 floor for each theme and role', () => {
    for (const pair of manifest.contrastPairs) {
      expect(pair.minWcagRequired, pair.id).toBe(MIN[pair.theme][pair.role]);
      expect(pair.wcagRatio, pair.id).toBeGreaterThanOrEqual(MIN[pair.theme][pair.role]);
      expect(pair.passesWcag, pair.id).toBe(true);
      expect(pair.passesApca, pair.id).toBe(true);
      expect(pair.inSrgbGamut, pair.id).toBe(true);
    }
  });

  it('keeps dark display text below APCA Lc 90 while exceeding 7:1', () => {
    const darkDisplay = manifest.contrastPairs.filter(
      (p) => p.theme === 'dark' && p.role === 'display',
    );
    expect(darkDisplay.length).toBeGreaterThan(0);
    for (const pair of darkDisplay) {
      expect(Math.abs(pair.apcaLc), pair.id).toBeLessThan(90);
      expect(pair.wcagRatio, pair.id).toBeGreaterThanOrEqual(7);
    }
  });

  it('agrees with an independent WCAG calculation for every pair, compositing translucent layers', () => {
    const byName = new Map(manifest.tokens.map((t) => [t.name, t]));
    type Rgba = readonly [number, number, number, number];
    const hexOf = (name: string, theme: ThemeMode): string => {
      const hex = byName.get(name as TokenName)?.hexPreview?.[theme];
      if (hex === undefined) throw new Error(`${name} has no ${theme} hex preview.`);
      return hex;
    };
    const rgba = (hex: string): Rgba => {
      const byte = (i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
      return [byte(0), byte(1), byte(2), hex.length === 9 ? byte(3) : 1];
    };
    // Source-over in gamma-encoded sRGB, the way browsers paint a translucent layer.
    const over = (top: Rgba, base: Rgba): Rgba => {
      const mix = (t: number, b: number) => t * top[3] + b * (1 - top[3]);
      return [mix(top[0], base[0]), mix(top[1], base[1]), mix(top[2], base[2]), 1];
    };
    const luminance = ([r, g, b]: Rgba) => {
      const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };

    for (const pair of manifest.contrastPairs) {
      // Pair ids end in /over/<surface> when the background is composited over a page surface.
      const surface = /\/over\/([a-z0-9-]+)$/.exec(pair.id)?.[1];
      const rawBg = rgba(hexOf(pair.backgroundToken, pair.theme));
      if (rawBg[3] < 1) expect(surface, `${pair.id} has a translucent background`).toBeDefined();
      const bg =
        surface === undefined ? rawBg : over(rawBg, rgba(hexOf(`--bound-${surface}`, pair.theme)));
      const rawFg = rgba(hexOf(pair.foregroundToken, pair.theme));
      const fg = rawFg[3] < 1 ? over(rawFg, bg) : rawFg;

      const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a) as [number, number];
      // 8-bit hex quantization shifts ratios slightly, so compare within 1%.
      const expected = (hi + 0.05) / (lo + 0.05);
      expect(Math.abs(pair.wcagRatio - expected) / expected, pair.id).toBeLessThan(0.01);
      expect(expected, pair.id).toBeGreaterThanOrEqual(pair.minWcagRequired * 0.99);
    }
    expect(manifest.contrastPairs.some((pair) => pair.id.includes('/over/'))).toBe(true);
  });
});

describe('emitted CSS', () => {
  it('declares the canonical cascade layer order first and wraps tokens.css in bound.tokens', () => {
    const expectedLayerOrder =
      '@layer reset, bound.tokens, bound.base, bound.components, bound.app, utilities;';
    expect(css.startsWith(`${expectedLayerOrder}\n`)).toBe(true);
    expect(css).toContain('@layer bound.tokens {');
  });

  it('scopes OS preference blocks cleanly across scheme and contrast axes', () => {
    expect(css).toMatch(
      /@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme\]\) \{/,
    );
    expect(css).toMatch(
      /@media \(prefers-contrast: more\) \{\s*:root:not\(\[data-theme="dark"\]\):not\(\[data-contrast\]\) \{/,
    );
    expect(css).toMatch(
      /@media \(prefers-color-scheme: dark\) and \(prefers-contrast: more\) \{\s*:root:not\(\[data-theme\]\):not\(\[data-contrast\]\) \{/,
    );
  });

  it('emits dark high contrast after light high contrast so OS dark plus high contrast stays dark', () => {
    const lightHcIndex = css.indexOf('[data-theme="light"][data-contrast="high"]');
    const darkHcIndex = css.indexOf('[data-theme="dark"][data-contrast="high"]');
    expect(lightHcIndex).toBeGreaterThan(-1);
    expect(darkHcIndex).toBeGreaterThan(lightHcIndex);
    // Two spaces of indent means the explicit high contrast rules sit directly in the layer.
    expect(css).toMatch(/\n {2}\[data-theme="dark"\]\[data-contrast="high"\] \{/);
    expect(unlayeredCss).toMatch(/\n\[data-theme="dark"\]\[data-contrast="high"\] \{/);
  });

  it('gives every dimension declaration a CSS length unit, including zero', () => {
    const dimensions = manifest.tokens.filter((t) => t.dtcgType === 'dimension');
    expect(dimensions.length).toBeGreaterThan(0);
    const LENGTH_OR_ALIAS = /^(-?\d+(\.\d+)?(px|rem|ch)|var\(--_?bound-[a-z0-9-]+\))$/;
    for (const token of dimensions) {
      const declared = [...css.matchAll(new RegExp(`(?<![\\w-])${token.name}: ([^;]+);`, 'g'))];
      expect(declared.length, token.name).toBeGreaterThan(0);
      for (const [, value] of declared) expect(value, token.name).toMatch(LENGTH_OR_ALIAS);
    }
    expect(css).toContain('--bound-space-0: 0px;');
    expect(css).toContain('--bound-radius-none: 0px;');
    // Zero keeps the unit its DTCG source declares.
    expect(css).toContain('--bound-tracking-normal: 0px;');
    expect(css).toContain('--bound-measure-prose: 66ch;');
    expect(css).toContain('--bound-motion-distance-sm: 0px;');
    expect(css).toContain('--bound-motion-distance-md: 0px;');
  });

  it('emits explicit theme, contrast, density, motion, and scoped selectors with color-scheme', () => {
    expect(css).toContain(':root, [data-theme="light"] {');
    expect(css).toContain('[data-theme="dark"] {');
    expect(css).toContain('[data-theme="light"][data-contrast="high"]');
    expect(css).toContain('[data-theme="dark"][data-contrast="high"] {');
    expect(css).toContain('[data-density="compact"] {');
    expect(css).toContain(':root, [data-motion="full"] {');
    expect(css).toContain('[data-motion="reduced"] {');
    expect(css).toContain('[data-motion="none"] {');
    expect(css).toContain(':root, [data-theme], [data-contrast], [data-density], [data-motion] {');
    expect(css).toContain('color-scheme: light;');
    expect(css).toContain('color-scheme: dark;');
  });

  it('orders private full-mode motion sources, @supports linear(), full bindings, reduced, none, and OS media cleanly', () => {
    const privateIdx = css.indexOf('--_bound-full-duration-fast: 120ms;');
    const supportsIdx = css.indexOf('@supports (animation-timing-function: linear(0, 1)) {');
    const fullBindingIdx = css.indexOf(':root, [data-motion="full"] {');
    const reducedIdx = css.indexOf('[data-motion="reduced"] {');
    const noneIdx = css.indexOf('[data-motion="none"] {');
    const mediaIdx = css.indexOf('@media (prefers-reduced-motion: reduce) {');

    expect(privateIdx).toBeGreaterThan(-1);
    expect(supportsIdx).toBeGreaterThan(privateIdx);
    expect(fullBindingIdx).toBeGreaterThan(supportsIdx);
    expect(reducedIdx).toBeGreaterThan(fullBindingIdx);
    expect(noneIdx).toBeGreaterThan(reducedIdx);
    expect(mediaIdx).toBeGreaterThan(noneIdx);

    // Each spring linear() curve is emitted exactly once inside @supports (plus the condition).
    const springLinearMatches = [
      ...css.matchAll(/--_bound-full-ease-spring(?:-snappy)?: linear\(/g),
    ];
    expect(springLinearMatches).toHaveLength(2);
    expect(css).toContain('--bound-ease-spring: var(--_bound-full-ease-spring);');
    expect(css).toContain('--bound-ease-spring-snappy: var(--_bound-full-ease-spring-snappy);');
  });

  it('applies reduced and none motion overrides and scopes OS prefers-reduced-motion cleanly', () => {
    const reducedBlock = /\[data-motion="reduced"\] \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(reducedBlock).toContain('--bound-duration-fast: 0ms;');
    expect(reducedBlock).toContain('--bound-duration-base: 0ms;');
    expect(reducedBlock).toContain('--bound-duration-spring: 0ms;');
    expect(reducedBlock).toContain('--bound-duration-crossfade: 100ms;');
    expect(reducedBlock).toContain('--bound-duration-spinner: 2000ms;');
    expect(reducedBlock).toContain('--bound-duration-ambient: 0ms;');
    expect(reducedBlock).toContain('--bound-motion-distance-sm: 0px;');
    expect(reducedBlock).toContain('--bound-motion-distance-md: 0px;');
    expect(reducedBlock).toContain('--bound-motion-scale-enter: 1;');
    expect(reducedBlock).toContain('--bound-motion-enabled: 0;');
    expect(reducedBlock).toContain('--bound-ease-spring: cubic-bezier(0, 0, 0.2, 1);');

    const noneBlock = /\[data-motion="none"\] \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(noneBlock).toContain('--bound-duration-fast: 0ms;');
    expect(noneBlock).toContain('--bound-duration-crossfade: 0ms;');
    expect(noneBlock).toContain('--bound-duration-spinner: 0ms;');
    expect(noneBlock).toContain('--bound-motion-enabled: 0;');

    const mediaBlock = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n {2}\}/.exec(
      css,
    )?.[1];
    expect(mediaBlock).toContain(':root:not([data-motion="full"]):not([data-motion="none"]) {');
    expect(mediaBlock).toContain('--bound-duration-fast: 0ms;');
    expect(mediaBlock).toContain('--bound-duration-crossfade: 100ms;');
    expect(mediaBlock).toContain('--bound-duration-spinner: 2000ms;');
    expect(mediaBlock).toContain('--bound-motion-enabled: 0;');
  });

  it('keeps tokens.css level-9 gzipped size within budget', () => {
    const gzipBytes = zlib.gzipSync(Buffer.from(css, 'utf8'), { level: 9 }).length;
    // Pre-motion baseline was 3,743 B gzip; Stage 1 caps total motion growth at <= 1,200 B.
    expect(gzipBytes).toBeLessThanOrEqual(4943);
  });

  it('ships tokens.unlayered.css with identical declarations and no layer', () => {
    expect(unlayeredCss).not.toContain('@layer');
    const declarations = (text: string) =>
      text
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.startsWith('--bound-') || line.startsWith('--_bound-'));
    expect(declarations(unlayeredCss)).toEqual(declarations(css));
  });
});

describe('DTCG export', () => {
  it('parses and carries every token with theme, density, and motion modes', () => {
    const dtcg = JSON.parse(readDist('tokens.dtcg.json')) as JsonObject;
    const tokens = flattenTokens(dtcg);
    expect([...tokens.keys()].map(toCssName).sort()).toEqual([...ALL_TOKEN_NAMES].sort());

    const canvas = tokens.get('surface.canvas');
    const modes = isObject(canvas?.$extensions) ? canvas.$extensions['bound.modes'] : undefined;
    expect(modes).toMatchObject({
      dark: { colorSpace: 'oklch' },
      'light-contrast': { colorSpace: 'oklch' },
      'dark-contrast': { colorSpace: 'oklch' },
    });

    const spring = tokens.get('ease.spring');
    const springExt = isObject(spring?.$extensions) ? spring.$extensions : {};
    expect(springExt['bound.spring']).toEqual({ stiffness: 380, damping: 26, mass: 1 });
    expect(springExt['bound.modes']).toEqual({
      reduced: [0, 0, 0.2, 1],
      none: [0, 0, 0.2, 1],
    });

    const crossfade = tokens.get('duration.crossfade');
    const crossfadeModes = isObject(crossfade?.$extensions)
      ? crossfade.$extensions['bound.modes']
      : undefined;
    expect(crossfadeModes).toEqual({
      reduced: { value: 100, unit: 'ms' },
      none: { value: 0, unit: 'ms' },
    });
  });
});

describe('motion solver', () => {
  const originalGetComputedStyle = (globalThis as Record<string, unknown>).getComputedStyle;
  const originalMatchMedia = (globalThis as Record<string, unknown>).matchMedia;
  const originalDocument = (globalThis as Record<string, unknown>).document;
  const originalCSS = (globalThis as Record<string, unknown>).CSS;

  afterEach(() => {
    const g = globalThis as Record<string, unknown>;
    if (originalGetComputedStyle === undefined) delete g.getComputedStyle;
    else g.getComputedStyle = originalGetComputedStyle;
    if (originalMatchMedia === undefined) delete g.matchMedia;
    else g.matchMedia = originalMatchMedia;
    if (originalDocument === undefined) delete g.document;
    else g.document = originalDocument;
    if (originalCSS === undefined) delete g.CSS;
    else g.CSS = originalCSS;
  });

  it('solves both shipped springs to exact analytical settling durations and telemetry', () => {
    const snappy = solveSpring({ stiffness: 520, damping: 30, mass: 1 });
    expect(snappy.settlingMs).toBe(280);
    expect(snappy.t90Ms).toBe(110);
    expect(snappy.capped).toBe(false);
    expect(snappy.dampingRatio).toBeCloseTo(0.6578, 4);
    expect(snappy.overshootPercent).toBeCloseTo(6.43, 2);
    expect(snappy.stopCount).toBeGreaterThanOrEqual(10);
    expect(snappy.rawBytes).toBe(snappy.cssLinear.length);
    expect(snappy.sample(0)).toBe(0);
    expect(snappy.sample(-0.1)).toBe(0);

    const spring = solveSpring({ stiffness: 380, damping: 26, mass: 1 });
    expect(spring.settlingMs).toBe(330);
    expect(spring.t90Ms).toBe(130);
    expect(spring.capped).toBe(false);
    expect(spring.dampingRatio).toBeCloseTo(0.6669, 4);
    expect(spring.overshootPercent).toBeCloseTo(6.01, 2);
  });

  it('solves critically damped, overdamped, and capped sluggish springs accurately', () => {
    const critical = solveSpring({ stiffness: 400, damping: 40, mass: 1 });
    expect(critical.dampingRatio).toBeCloseTo(1, 6);
    expect(critical.overshootPercent).toBe(0);
    expect(critical.capped).toBe(false);
    expect(critical.sample(0)).toBe(0);
    expect(critical.sample(0.1)).toBeGreaterThan(0);
    expect(critical.sample(0.1)).toBeLessThan(critical.sample(0.2));
    expect(critical.sample(1.0)).toBeLessThanOrEqual(1);

    const overdamped = solveSpring({ stiffness: 100, damping: 40, mass: 1 });
    expect(overdamped.dampingRatio).toBeCloseTo(2, 6);
    expect(overdamped.overshootPercent).toBe(0);
    let prev = 0;
    for (let t = 0.05; t <= 1.0; t += 0.05) {
      const val = overdamped.sample(t);
      expect(val).toBeGreaterThanOrEqual(prev);
      expect(val).toBeLessThanOrEqual(1);
      prev = val;
    }

    const sluggish = solveSpring({ stiffness: 50, damping: 80, mass: 3 });
    expect(sluggish.capped).toBe(true);
    expect(sluggish.settlingMs).toBe(3000);

    // Lightly damped spring crossing 1.0 right near t = 3.0s still swings > 1% at its next
    // extremum after 3.0s and must report capped: true.
    const zeroCrossAt3s = solveSpring({ stiffness: 1.67, damping: 2, mass: 1 });
    expect(zeroCrossAt3s.dampingRatio).toBeLessThan(1);
    expect(Math.abs(zeroCrossAt3s.sample(3.0) - 1)).toBeLessThan(0.01);
    expect(zeroCrossAt3s.capped).toBe(true);
    expect(zeroCrossAt3s.settlingMs).toBe(3000);

    expect(() => solveSpring({ stiffness: 0, damping: 20, mass: 1 })).toThrow(RangeError);
    expect(() => solveSpring({ stiffness: 300, damping: -1, mass: 1 })).toThrow(RangeError);
    expect(() => solveSpring({ stiffness: 300, damping: 20, mass: Number.NaN })).toThrow(
      RangeError,
    );
  });

  it('compiles strictly ordered CSS linear() stops within vertical RDP error tolerance', () => {
    const sol = solveSpring({ stiffness: 380, damping: 26, mass: 1 });
    const inner = /^linear\((.+)\)$/.exec(sol.cssLinear)?.[1];
    expect(inner).toBeDefined();
    const parts = (inner ?? '').split(', ');
    expect(parts[0]).toBe('0');
    expect(parts[parts.length - 1]).toBe('1');
    expect(parts.length).toBe(sol.stopCount);

    const parsed: { u: number; y: number }[] = [{ u: 0, y: 0 }];
    for (let i = 1; i < parts.length - 1; i += 1) {
      const match = /^(-?\d+(?:\.\d+)?) (\d+(?:\.\d+)?)%$/.exec(parts[i] ?? '');
      expect(match, parts[i]).not.toBeNull();
      const y = Number(match?.[1]);
      const u = Number(match?.[2]) / 100;
      expect(u).toBeGreaterThan(parsed[parsed.length - 1]!.u);
      expect(u).toBeLessThan(1);
      parsed.push({ u, y });
    }
    parsed.push({ u: 1, y: 1 });

    // Evaluate linear() interpolation error against analytical curve over [0, 0.99].
    const settlingSec = sol.settlingMs / 1000;
    let maxErr = 0;
    for (let k = 0; k <= 990; k += 1) {
      const u = k / 1000;
      let seg = 0;
      while (seg < parsed.length - 2 && parsed[seg + 1]!.u < u) seg += 1;
      const a = parsed[seg]!;
      const b = parsed[seg + 1]!;
      const interp = a.y + ((u - a.u) / (b.u - a.u)) * (b.y - a.y);
      const exact = sol.sample(u * settlingSec);
      const err = Math.abs(interp - exact);
      if (err > maxErr) maxErr = err;
    }
    expect(maxErr).toBeLessThan(0.004);
  });

  it('evaluates guardrails accurately and remediates every point on the workbench slider grid', () => {
    const shippedReport = evaluateMotionGuardrails({ stiffness: 380, damping: 26, mass: 1 }, 40);
    expect(shippedReport.passed).toBe(true);
    expect(shippedReport.cascadeMs).toBe(490);
    expect(shippedReport.checks.every((c) => c.passed)).toBe(true);

    const bouncyReport = evaluateMotionGuardrails({ stiffness: 420, damping: 11, mass: 1 }, 40);
    expect(bouncyReport.passed).toBe(false);
    expect(bouncyReport.checks.find((c) => c.id === 'damping-floor')?.passed).toBe(false);
    expect(bouncyReport.checks.find((c) => c.id === 'settling-ceiling')?.passed).toBe(false);

    const unchanged = remediateSpring({ stiffness: 380, damping: 26, mass: 1 }, 40);
    expect(unchanged.changed).toBe(false);
    expect(unchanged.converged).toBe(true);
    expect(unchanged.report.passed).toBe(true);
    expect(unchanged.params).toEqual({ stiffness: 380, damping: 26, mass: 1 });
    expect(unchanged.staggerMs).toBe(40);

    // Monotonic tier ordering flags k=800, c=40, m=1 (230ms < 280ms) on 'spring', passes 'spring-snappy'.
    const fastForSpring = evaluateMotionGuardrails({ stiffness: 800, damping: 40, mass: 1 }, 40);
    expect(fastForSpring.solution.settlingMs).toBe(230);
    expect(fastForSpring.passed).toBe(false);
    expect(fastForSpring.checks.find((c) => c.id === 'monotonic-ordering')?.passed).toBe(false);

    const validForSnappy = evaluateMotionGuardrails(
      { stiffness: 800, damping: 40, mass: 1 },
      40,
      undefined,
      'spring-snappy',
    );
    expect(validForSnappy.passed).toBe(true);
    expect(validForSnappy.checks.find((c) => c.id === 'monotonic-ordering')?.passed).toBe(true);

    // Preserves compliant 40ms stagger when remediating a sluggish spring (k=100, c=28, m=1).
    const preserved = remediateSpring({ stiffness: 100, damping: 28, mass: 1 }, 40);
    expect(preserved.converged).toBe(true);
    expect(preserved.report.passed).toBe(true);
    expect(preserved.staggerMs).toBe(40);

    // Property test covering all corners and interior points of the workbench slider hypercube
    // for both 'spring' and 'spring-snappy' targets.
    const ks = [50, 100, 200, 380, 520, 650, 800];
    const cs = [5, 11, 20, 30, 45, 60, 80];
    const ms = [0.5, 1.0, 1.5, 2.0, 3.0];
    const staggers = [0, 40, 80, 100, 120];
    const targets = ['spring', 'spring-snappy'] as const;
    for (const target of targets) {
      for (const stiffness of ks) {
        for (const damping of cs) {
          for (const mass of ms) {
            for (const staggerMs of staggers) {
              const result = remediateSpring(
                { stiffness, damping, mass },
                staggerMs,
                undefined,
                target,
              );
              const label = `${target} (${stiffness}, ${damping}, ${mass}, ${staggerMs}) -> ${JSON.stringify(result.params)} stag=${result.staggerMs}`;
              expect(result.converged, label).toBe(true);
              expect(result.report.passed, label).toBe(true);
              expect(result.params.stiffness, label).toBeGreaterThanOrEqual(50);
              expect(result.params.stiffness, label).toBeLessThanOrEqual(800);
              expect(result.params.stiffness % 10, label).toBe(0);
              expect(result.params.damping, label).toBeGreaterThanOrEqual(5);
              expect(result.params.damping, label).toBeLessThanOrEqual(80);
              expect(Number.isInteger(result.params.damping), label).toBe(true);
              expect(result.params.mass, label).toBeGreaterThanOrEqual(0.5);
              expect(result.params.mass, label).toBeLessThanOrEqual(3.0);
              expect(Number(result.params.mass.toFixed(1)), label).toBe(result.params.mass);
              expect(result.staggerMs, label).toBeGreaterThanOrEqual(0);
              expect(result.staggerMs, label).toBeLessThanOrEqual(
                DEFAULT_MOTION_BOUNDS.maxStaggerMs,
              );
              expect(result.staggerMs % 5, label).toBe(0);
            }
          }
        }
      }
    }
  }, 15_000);

  it('resolves scoped CSS motion tokens first and falls back cleanly in SSR or media mode', () => {
    const g = globalThis as Record<string, unknown>;
    delete g.getComputedStyle;
    delete g.matchMedia;
    delete g.document;
    delete g.CSS;

    const ssrConfig = resolveMotionForElement();
    expect(ssrConfig).toEqual({ mode: 'full', enabled: true, reduced: false, source: 'default' });

    const sampleSpring: BoundSpringConfig = {
      full: {
        stiffness: 380,
        damping: 26,
        mass: 1,
        dampingRatio: 0.6669,
        overshootPercent: 6.01,
        t90Ms: 130,
        settlingMs: 330,
        stopCount: 25,
        cssLinear: 'linear(0, 1)',
        fallbackBezier: [0.22, 1, 0.36, 1],
        fallbackCss: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      reduced: {
        durationMs: 0,
        easing: 'cubic-bezier(0, 0, 0.2, 1)',
        bezier: [0, 0, 0.2, 1],
      },
      none: {
        durationMs: 0,
        easing: 'cubic-bezier(0, 0, 0.2, 1)',
        bezier: [0, 0, 0.2, 1],
      },
    };

    const fullTransition = selectMotionTransition(sampleSpring);
    expect(fullTransition.mode).toBe('full');
    expect(fullTransition.reduced).toBe(false);
    expect(fullTransition.waapi).toEqual({ duration: 330, easing: 'linear(0, 1)' });
    expect(fullTransition.motionReact).toEqual({
      type: 'spring',
      stiffness: 380,
      damping: 26,
      mass: 1,
    });

    // Respects CSS.supports feature detection for CSS linear() WAAPI easing.
    g.CSS = { supports: () => false };
    const fallbackTransition = selectMotionTransition(sampleSpring);
    expect(fallbackTransition.waapi).toEqual({
      duration: 330,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    });

    g.CSS = { supports: () => true };
    const supportedTransition = selectMotionTransition(sampleSpring);
    expect(supportedTransition.waapi).toEqual({
      duration: 330,
      easing: 'linear(0, 1)',
    });
    delete g.CSS;

    const el = { nodeType: 1 };
    g.matchMedia = () => ({ matches: true });
    g.getComputedStyle = () => ({
      getPropertyValue: (prop: string) =>
        prop === '--bound-motion-enabled'
          ? '1'
          : prop === '--bound-duration-spinner'
            ? '700ms'
            : '',
    });
    expect(resolveMotionForElement(el)).toEqual({
      mode: 'full',
      enabled: true,
      reduced: false,
      source: 'css-token',
    });

    g.getComputedStyle = () => ({
      getPropertyValue: (prop: string) =>
        prop === '--bound-motion-enabled'
          ? '0'
          : prop === '--bound-duration-spinner'
            ? '2000ms'
            : '',
    });
    expect(resolveMotionForElement(el)).toEqual({
      mode: 'reduced',
      enabled: false,
      reduced: true,
      source: 'css-token',
    });
    const reducedTransition = selectMotionTransition(sampleSpring, el);
    expect(reducedTransition.mode).toBe('reduced');
    expect(reducedTransition.reduced).toBe(true);
    expect(reducedTransition.waapi).toEqual({
      duration: 0,
      easing: 'cubic-bezier(0, 0, 0.2, 1)',
    });
    expect(reducedTransition.motionReact).toEqual({
      type: 'tween',
      duration: 0,
      ease: [0, 0, 0.2, 1],
    });

    g.getComputedStyle = () => ({
      getPropertyValue: (prop: string) =>
        prop === '--bound-motion-enabled' ? '0' : prop === '--bound-duration-spinner' ? '0ms' : '',
    });
    expect(resolveMotionForElement(el)).toEqual({
      mode: 'none',
      enabled: false,
      reduced: true,
      source: 'css-token',
    });

    // Empty CSS var falls back to matchMedia.
    g.getComputedStyle = () => ({ getPropertyValue: () => '' });
    expect(resolveMotionForElement(el)).toEqual({
      mode: 'reduced',
      enabled: false,
      reduced: true,
      source: 'media',
    });
  });
});

describe('motion proofs and built motion module', () => {
  const EXPECTED_PROOF_IDS: readonly MotionProofId[] = [
    'duration-monotonicity',
    'interactive-autofix-distinct',
    'interactive-settling-ceiling',
    'spring-damping-floor',
    'stagger-cascade-budget',
    'spatial-displacement-bounds',
    'bezier-validity',
    'reduced-motion-completeness',
  ];

  const cloneMotionSource = (): JsonObject =>
    structuredClone(readSource('protected/motion.tokens.json'));

  it('publishes all 8 passing motion proofs in tokens.manifest.json', () => {
    expect(manifest.motionProofs.map((p) => p.id)).toEqual(EXPECTED_PROOF_IDS);
    for (const proof of manifest.motionProofs) {
      expect(proof.passed, proof.id).toBe(true);
      expect(proof.tokens.length, proof.id).toBeGreaterThan(0);
    }
  });

  it('throws with the exact expected millisecond duration when bound.springDurationOf drifts', () => {
    const drifted = cloneMotionSource();
    const durationGroup = drifted.duration as Record<string, Record<string, unknown>>;
    durationGroup.spring!.$value = { value: 340, unit: 'ms' };
    expect(() => proveMotionTokens(drifted)).toThrow(/330ms/);
  });

  it('rejects synthetic violations across the motion governance invariants', () => {
    // Underdamped spring violates spring-damping-floor.
    const underdamped = cloneMotionSource();
    const easeGroup = underdamped.ease as Record<string, Record<string, unknown>>;
    const durGroup = underdamped.duration as Record<string, Record<string, unknown>>;
    const springExt = easeGroup.spring!.$extensions as Record<string, unknown>;
    springExt['bound.spring'] = { stiffness: 420, damping: 11, mass: 1 };
    durGroup.spring!.$value = { value: 830, unit: 'ms' };
    const underdampedProofs = proveMotionTokens(underdamped).proofs;
    expect(underdampedProofs.find((p) => p.id === 'spring-damping-floor')?.passed).toBe(false);
    expect(underdampedProofs.find((p) => p.id === 'interactive-settling-ceiling')?.passed).toBe(
      false,
    );

    // Inverted durations fail monotonicity; static zero-motion fork passes monotonicity & distinct.
    const inverted = cloneMotionSource();
    const invDur = inverted.duration as Record<string, Record<string, unknown>>;
    invDur.fast!.$value = { value: 250, unit: 'ms' };
    expect(
      proveMotionTokens(inverted).proofs.find((p) => p.id === 'duration-monotonicity')?.passed,
    ).toBe(false);

    const staticFork = cloneMotionSource();
    const staticDur = staticFork.duration as Record<string, Record<string, unknown>>;
    staticDur.fast!.$value = { value: 0, unit: 'ms' };
    staticDur.base!.$value = { value: 0, unit: 'ms' };
    staticDur.slow!.$value = { value: 0, unit: 'ms' };
    const staticProofs = proveMotionTokens(staticFork).proofs;
    expect(staticProofs.find((p) => p.id === 'duration-monotonicity')?.passed).toBe(true);
    expect(staticProofs.find((p) => p.id === 'interactive-autofix-distinct')?.passed).toBe(true);

    // Excessive spatial displacement and bouncing bezier fail their proofs.
    const badSpatial = cloneMotionSource();
    const motionGroup = badSpatial.motion as Record<string, Record<string, unknown>>;
    motionGroup['distance-sm']!.$value = { value: 12, unit: 'px' };
    expect(
      proveMotionTokens(badSpatial).proofs.find((p) => p.id === 'spatial-displacement-bounds')
        ?.passed,
    ).toBe(false);

    const badBezier = cloneMotionSource();
    const badEase = badBezier.ease as Record<string, Record<string, unknown>>;
    badEase.standard!.$value = [0.2, 1.4, 0, 1];
    expect(
      proveMotionTokens(badBezier).proofs.find((p) => p.id === 'bezier-validity')?.passed,
    ).toBe(false);

    // Missing none mode fails reduced-motion-completeness.
    const missingNone = cloneMotionSource();
    const missingDur = missingNone.duration as Record<string, Record<string, unknown>>;
    const fastExt = missingDur.fast!.$extensions as Record<string, Record<string, unknown>>;
    delete fastExt['bound.modes']!.none;
    expect(
      proveMotionTokens(missingNone).proofs.find((p) => p.id === 'reduced-motion-completeness')
        ?.passed,
    ).toBe(false);
  });

  it('proves passing workbench configs merged into motion.tokens.json across all 8 build proofs', () => {
    const springCandidates = [
      remediateSpring({ stiffness: 420, damping: 11, mass: 1 }, 100, undefined, 'spring'),
      remediateSpring({ stiffness: 800, damping: 40, mass: 1 }, 40, undefined, 'spring'),
      remediateSpring({ stiffness: 100, damping: 28, mass: 1 }, 40, undefined, 'spring'),
    ];
    for (const candidate of springCandidates) {
      expect(candidate.converged).toBe(true);
      const merged = cloneMotionSource();
      const easeGroup = merged.ease as Record<string, Record<string, unknown>>;
      const durGroup = merged.duration as Record<string, Record<string, unknown>>;
      (easeGroup.spring!.$extensions as Record<string, unknown>)['bound.spring'] = candidate.params;
      durGroup.spring!.$value = { value: candidate.solution.settlingMs, unit: 'ms' };
      durGroup.stagger!.$value = { value: candidate.staggerMs, unit: 'ms' };
      const result = proveMotionTokens(merged);
      expect(result.proofs).toHaveLength(8);
      for (const proof of result.proofs) {
        expect(proof.passed, `${proof.id}: ${proof.detail}`).toBe(true);
      }
    }

    const snappyCandidate = remediateSpring(
      { stiffness: 800, damping: 40, mass: 1 },
      40,
      undefined,
      'spring-snappy',
    );
    expect(snappyCandidate.converged).toBe(true);
    const mergedSnappy = cloneMotionSource();
    const snappyEase = mergedSnappy.ease as Record<string, Record<string, unknown>>;
    const snappyDur = mergedSnappy.duration as Record<string, Record<string, unknown>>;
    (snappyEase['spring-snappy']!.$extensions as Record<string, unknown>)['bound.spring'] =
      snappyCandidate.params;
    snappyDur['spring-snappy']!.$value = { value: snappyCandidate.solution.settlingMs, unit: 'ms' };
    const snappyResult = proveMotionTokens(mergedSnappy);
    expect(snappyResult.proofs).toHaveLength(8);
    for (const proof of snappyResult.proofs) {
      expect(proof.passed, `${proof.id}: ${proof.detail}`).toBe(true);
    }
  });

  it('enforces default-deny duration, distance, ambient floor, and spring bijection rules', () => {
    // New duration.custom with non-zero reduced mode fails reduced-motion-completeness.
    const customReduced = cloneMotionSource();
    (customReduced.duration as Record<string, Record<string, unknown>>).custom = {
      $type: 'duration',
      $value: { value: 200, unit: 'ms' },
      $description: 'Custom test duration.',
      $extensions: {
        'bound.tier': 'protected',
        'bound.modes': {
          reduced: { value: 80, unit: 'ms' },
          none: { value: 0, unit: 'ms' },
        },
      },
    };
    expect(
      proveMotionTokens(customReduced).proofs.find((p) => p.id === 'reduced-motion-completeness')
        ?.passed,
    ).toBe(false);

    // New duration.custom exceeding 600ms ceiling fails interactive-settling-ceiling.
    const customSlow = cloneMotionSource();
    (customSlow.duration as Record<string, Record<string, unknown>>).custom = {
      $type: 'duration',
      $value: { value: 750, unit: 'ms' },
      $description: 'Over-ceiling custom duration.',
      $extensions: {
        'bound.tier': 'protected',
        'bound.modes': {
          reduced: { value: 0, unit: 'ms' },
          none: { value: 0, unit: 'ms' },
        },
      },
    };
    expect(
      proveMotionTokens(customSlow).proofs.find((p) => p.id === 'interactive-settling-ceiling')
        ?.passed,
    ).toBe(false);

    // New motion.distance-lg at 40px fails spatial-displacement-bounds.
    const customDistance = cloneMotionSource();
    (customDistance.motion as Record<string, Record<string, unknown>>)['distance-lg'] = {
      $type: 'dimension',
      $value: { value: 40, unit: 'px' },
      $description: 'Oversized spatial distance.',
      $extensions: {
        'bound.tier': 'protected',
        'bound.modes': {
          reduced: { value: 0, unit: 'px' },
          none: { value: 0, unit: 'px' },
        },
      },
    };
    expect(
      proveMotionTokens(customDistance).proofs.find((p) => p.id === 'spatial-displacement-bounds')
        ?.passed,
    ).toBe(false);

    // bound.spring token with zero bound.springDurationOf references throws.
    const orphanSpring = cloneMotionSource();
    const orphanDur = orphanSpring.duration as Record<string, Record<string, unknown>>;
    delete (orphanDur.spring!.$extensions as Record<string, unknown>)['bound.springDurationOf'];
    expect(() => proveMotionTokens(orphanSpring)).toThrow(/bound\.springDurationOf/);

    // Duplicate bound.springDurationOf pointing to the same spring throws.
    const dupSpringDur = cloneMotionSource();
    const dupDurGroup = dupSpringDur.duration as Record<string, Record<string, unknown>>;
    dupDurGroup['spring-copy'] = {
      $type: 'duration',
      $value: { value: 330, unit: 'ms' },
      $description: 'Duplicate spring duration lock.',
      $extensions: {
        'bound.tier': 'protected',
        'bound.springDurationOf': 'ease.spring',
        'bound.modes': {
          reduced: { value: 0, unit: 'ms' },
          none: { value: 0, unit: 'ms' },
        },
      },
    };
    expect(() => proveMotionTokens(dupSpringDur)).toThrow(/1-to-1|multiple/);

    // duration.ambient below the 800ms calm floor fails interactive-settling-ceiling.
    const fastAmbient = cloneMotionSource();
    const ambDur = fastAmbient.duration as Record<string, Record<string, unknown>>;
    ambDur.ambient!.$value = { value: 100, unit: 'ms' };
    expect(
      proveMotionTokens(fastAmbient).proofs.find((p) => p.id === 'interactive-settling-ceiling')
        ?.passed,
    ).toBe(false);
  });

  it('emits dist/motion.js exporting built springs, durations, easings, and solver helpers', async () => {
    const motionModule = (await import('../dist/motion.js')) as {
      BOUND_MOTION_SPRINGS: Record<string, BoundSpringConfig & { token: string }>;
      BOUND_MOTION_DURATIONS: Record<string, { fullMs: number; reducedMs: number; noneMs: number }>;
      BOUND_MOTION_EASINGS: Record<string, { full: string; fallback: string; reduced: string }>;
      solveSpring: typeof solveSpring;
      resolveMotionForElement: typeof resolveMotionForElement;
      selectMotionTransition: typeof selectMotionTransition;
    };

    expect(Object.keys(motionModule.BOUND_MOTION_SPRINGS).sort()).toEqual([
      'spring',
      'spring-snappy',
    ]);
    expect(motionModule.BOUND_MOTION_SPRINGS.spring?.full.settlingMs).toBe(330);
    expect(motionModule.BOUND_MOTION_SPRINGS['spring-snappy']?.full.settlingMs).toBe(280);
    expect(motionModule.BOUND_MOTION_DURATIONS.crossfade).toMatchObject({
      fullMs: 120,
      reducedMs: 100,
      noneMs: 0,
    });
    expect(motionModule.BOUND_MOTION_DURATIONS.spinner).toMatchObject({
      fullMs: 700,
      reducedMs: 2000,
      noneMs: 0,
    });
    expect(motionModule.BOUND_MOTION_EASINGS.spring?.full).toMatch(/^linear\(0, .+, 1\)$/);
    expect(motionModule.BOUND_MOTION_EASINGS.spring?.fallback).toBe(
      'cubic-bezier(0.22, 1, 0.36, 1)',
    );
    expect(typeof motionModule.solveSpring).toBe('function');
    expect(typeof motionModule.resolveMotionForElement).toBe('function');
    expect(typeof motionModule.selectMotionTransition).toBe('function');
  });

  it('exports canonical cascade layers, brand accent schema, and configurable spring grid remediation', async () => {
    expect(CSS_LAYER_NAMES).toEqual([
      'reset',
      'bound.tokens',
      'bound.base',
      'bound.components',
      'bound.app',
      'utilities',
    ]);
    expect(CSS_LAYER_ORDER).toBe(
      '@layer reset, bound.tokens, bound.base, bound.components, bound.app, utilities;',
    );
    expect(BRAND_ACCENT_TOKEN_SPECS).toHaveLength(12);
    expect(BRAND_TOKEN_NAMES).toEqual(BRAND_ACCENT_TOKEN_SPECS.map((spec) => spec.name));
    for (const spec of BRAND_ACCENT_TOKEN_SPECS) {
      expect(spec.name).toBe(`--bound-${spec.path.join('-')}`);
      expect(PROTECTED_TOKEN_NAMES).toContain(spec.name);
    }
    expect(BRAND_THEME_FILES).toEqual({
      light: 'semantic.light.tokens.json',
      dark: 'semantic.dark.tokens.json',
      'light-contrast': 'semantic.light-contrast.tokens.json',
      'dark-contrast': 'semantic.dark-contrast.tokens.json',
    });
    expect(WCAG_CONTRAST_FLOORS).toEqual({
      standard: { display: 4.5, text: 4.5, ui: 3, focus: 3 },
      high: { display: 7, text: 7, ui: 4.5, focus: 4.5 },
    });

    const brandSubpath = await import('../dist/brand-accent.js');
    expect(brandSubpath.BRAND_TOKEN_NAMES).toEqual(BRAND_TOKEN_NAMES);
    expect(brandSubpath.WCAG_CONTRAST_FLOORS).toEqual(WCAG_CONTRAST_FLOORS);

    expect(MAX_SETTLING_MS).toBe(3000);
    expect(CASCADE_GAPS).toBe(4);
    expect(DEFAULT_SPRING_GRID).toEqual({
      stiffness: { min: 50, max: 800, step: 10 },
      damping: { min: 5, max: 80, step: 1 },
      mass: { min: 0.5, max: 3.0, step: 0.1 },
      stagger: { min: 0, max: 120, step: 5 },
    });

    const customGrid = {
      stiffness: { min: 100, max: 600, step: 25 },
      damping: { min: 10, max: 60, step: 2 },
      stagger: { min: 0, max: 60, step: 10 },
    };
    const customResult = remediateSpring(
      { stiffness: 420, damping: 11, mass: 1 },
      95,
      undefined,
      'spring',
      undefined,
      customGrid,
    );
    expect(customResult.converged).toBe(true);
    expect(customResult.report.passed).toBe(true);
    expect((customResult.params.stiffness - 100) % 25).toBe(0);
    expect((customResult.params.damping - 10) % 2).toBe(0);
    expect(customResult.staggerMs % 10).toBe(0);
    expect(customResult.staggerMs).toBeLessThanOrEqual(60);
  });
});
