import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as prettier from 'prettier';
import StyleDictionary from 'style-dictionary';
import { afterEach, describe, expect, it } from 'vitest';
import { THEME_MODES } from '@boundui/contracts/literals';
import type { ThemeMode, TokenName } from '@boundui/tokens';
import { BRAND_ACCENT_TOKEN_SPECS, BRAND_THEME_FILES } from '@boundui/tokens/brand-accent';
import { CONTRAST_PAIRS, measurePair } from '../packages/tokens/scripts/contrast-proof';
import { dtcgValueToCss } from '../packages/tokens/scripts/dtcg-css';

const ROOT = path.resolve(import.meta.dirname, '..');
const SCRIPT_PATH = path.join(ROOT, 'scripts', 'apply-brand-accent.mjs');
const SRC_PROTECTED = path.join(ROOT, 'packages', 'tokens', 'src', 'protected');
const SRC_SCOPED = path.join(ROOT, 'packages', 'tokens', 'src', 'scoped');

const SD_NAME_TRANSFORM = 'bound-apply-test/name';
const SD_VALUE_TRANSFORM = 'bound-apply-test/dtcg-css';

StyleDictionary.registerTransform({
  name: SD_NAME_TRANSFORM,
  type: 'name',
  transform: (token) => `bound-${token.path.join('-')}`,
});
StyleDictionary.registerTransform({
  name: SD_VALUE_TRANSFORM,
  type: 'value',
  transform: (token) => dtcgValueToCss(String(token.$type), token.$value),
});

const tempDirs: string[] = [];

function createTempProtectedCopy(): { tmpDir: string; protectedDir: string } {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bound-apply-brand-test-'));
  tempDirs.push(tmpDir);
  const protectedDir = path.join(tmpDir, 'protected');
  fs.cpSync(SRC_PROTECTED, protectedDir, { recursive: true });
  return { tmpDir, protectedDir };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});

type OklchTuple = readonly [number, number, number];

function buildBundle(
  themeTokens: Readonly<Record<ThemeMode, Readonly<Record<string, OklchTuple>>>>,
): Record<string, unknown> {
  const files: Record<string, Record<string, unknown>> = {};
  for (const theme of THEME_MODES) {
    const tree: Record<string, unknown> = {};
    for (const spec of BRAND_ACCENT_TOKEN_SPECS) {
      const tuple = themeTokens[theme][spec.name];
      if (!tuple) throw new Error(`Missing test fixture for ${theme}:${spec.name}`);
      let cursor = tree;
      for (let i = 0; i < spec.path.length - 1; i += 1) {
        const segment = spec.path[i]!;
        const existing = cursor[segment];
        if (typeof existing === 'object' && existing !== null && !Array.isArray(existing)) {
          cursor = existing as Record<string, unknown>;
        } else {
          const branch: Record<string, unknown> = {};
          cursor[segment] = branch;
          cursor = branch;
        }
      }
      cursor[spec.path[spec.path.length - 1]!] = {
        $type: 'color',
        $value: { colorSpace: 'oklch', components: [...tuple], alpha: 1 },
        $description: 'Fixture override (must not overwrite target $description)',
        $extensions: { 'bound.tier': 'protected' },
      };
    }
    files[BRAND_THEME_FILES[theme]] = tree;
  }
  return { $description: 'Test brand accent bundle', files };
}

function getAtPath(root: Record<string, unknown>, segments: readonly string[]): unknown {
  let cursor: unknown = root;
  for (const segment of segments) {
    if (typeof cursor !== 'object' || cursor === null || !(segment in cursor)) return undefined;
    cursor = (cursor as Record<string, unknown>)[segment];
  }
  return cursor;
}

async function measureAll316Pairs(protectedDir: string) {
  const failures: ReturnType<typeof measurePair>[] = [];
  let total = 0;

  for (const theme of THEME_MODES) {
    const primFile = path.join(protectedDir, 'primitives.tokens.json').replace(/\\/g, '/');
    const densityFile = path.join(protectedDir, 'density.tokens.json').replace(/\\/g, '/');
    const themeFile = path.join(protectedDir, BRAND_THEME_FILES[theme]).replace(/\\/g, '/');
    const compFile = path.join(SRC_SCOPED, 'components.tokens.json').replace(/\\/g, '/');

    const sd = new StyleDictionary({
      source: [primFile, densityFile, themeFile, compFile],
      usesDtcg: true,
      log: { verbosity: 'silent', warnings: 'error', errors: { brokenReferences: 'throw' } },
      platforms: {
        mem: {
          transforms: [SD_NAME_TRANSFORM, SD_VALUE_TRANSFORM],
        },
      },
    });
    const dict = await sd.getPlatformTokens('mem');
    const resolved = new Map<string, string>(
      dict.allTokens.map((token) => [`--${token.name}`, String(token.$value)]),
    );

    for (const spec of CONTRAST_PAIRS) {
      total += 1;
      const result = measurePair(theme, spec, (name: TokenName) => {
        const value = resolved.get(name);
        if (!value) throw new Error(`Missing resolved token ${name} in ${theme}`);
        return value;
      });
      if (!result.passesWcag || !result.passesApca || !result.inSrgbGamut) {
        failures.push(result);
      }
    }
  }

  return { total, failures };
}

/** Solved sRGB-clamped OKLCH brand palettes across two distinct hue families (Indigo 262, Terracotta 38). */
const BRAND_FIXTURES: readonly {
  readonly id: string;
  readonly tokens: Readonly<Record<ThemeMode, Readonly<Record<string, OklchTuple>>>>;
}[] = [
  {
    id: 'indigo',
    tokens: {
      light: {
        '--bound-action-primary-bg': [0.442, 0.16, 262],
        '--bound-action-primary-fg': [1, 0, 0],
        '--bound-action-primary-hover': [0.39, 0.144, 262],
        '--bound-action-primary-active': [0.34, 0.124, 262],
        '--bound-text-link': [0.442, 0.16, 262],
        '--bound-text-link-hover': [0.37, 0.131, 262],
        '--bound-focus-ring': [0.442, 0.16, 262],
        '--bound-selected-bg': [0.95, 0.023, 262],
        '--bound-selected-fg': [0.36, 0.124, 262],
        '--bound-selected-border': [0.442, 0.16, 262],
        '--bound-selection-bg': [0.88, 0.055, 262],
        '--bound-selection-fg': [0.2, 0.012, 250],
      },
      dark: {
        '--bound-action-primary-bg': [0.76, 0.122, 262],
        '--bound-action-primary-fg': [0.16, 0.015, 262],
        '--bound-action-primary-hover': [0.81, 0.095, 262],
        '--bound-action-primary-active': [0.71, 0.151, 262],
        '--bound-text-link': [0.8, 0.1, 262],
        '--bound-text-link-hover': [0.86, 0.068, 262],
        '--bound-focus-ring': [0.8, 0.1, 262],
        '--bound-selected-bg': [0.3, 0.055, 262],
        '--bound-selected-fg': [0.86, 0.068, 262],
        '--bound-selected-border': [0.76, 0.122, 262],
        '--bound-selection-bg': [0.42, 0.075, 262],
        '--bound-selection-fg': [0.96, 0.004, 250],
      },
      'light-contrast': {
        '--bound-action-primary-bg': [0.29, 0.134, 262],
        '--bound-action-primary-fg': [1, 0, 0],
        '--bound-action-primary-hover': [0.23, 0.106, 262],
        '--bound-action-primary-active': [0.18, 0.083, 262],
        '--bound-text-link': [0.29, 0.134, 262],
        '--bound-text-link-hover': [0.218, 0.1, 262],
        '--bound-focus-ring': [0.29, 0.134, 262],
        '--bound-selected-bg': [0.9, 0.04, 262],
        '--bound-selected-fg': [0.21, 0.097, 262],
        '--bound-selected-border': [0.29, 0.134, 262],
        '--bound-selection-bg': [0.29, 0.134, 262],
        '--bound-selection-fg': [1, 0, 0],
      },
      'dark-contrast': {
        '--bound-action-primary-bg': [0.84, 0.079, 262],
        '--bound-action-primary-fg': [0.08, 0.005, 250],
        '--bound-action-primary-hover': [0.89, 0.053, 262],
        '--bound-action-primary-active': [0.79, 0.105, 262],
        '--bound-text-link': [0.86, 0.068, 262],
        '--bound-text-link-hover': [0.92, 0.038, 262],
        '--bound-focus-ring': [0.88, 0.058, 262],
        '--bound-selected-bg': [0.25, 0.045, 262],
        '--bound-selected-fg': [0.95, 0.023, 262],
        '--bound-selected-border': [0.84, 0.079, 262],
        '--bound-selection-bg': [0.84, 0.079, 262],
        '--bound-selection-fg': [0.08, 0.005, 250],
      },
    },
  },
  {
    id: 'terracotta',
    tokens: {
      light: {
        '--bound-action-primary-bg': [0.442, 0.144, 38],
        '--bound-action-primary-fg': [1, 0, 0],
        '--bound-action-primary-hover': [0.39, 0.127, 38],
        '--bound-action-primary-active': [0.34, 0.111, 38],
        '--bound-text-link': [0.442, 0.144, 38],
        '--bound-text-link-hover': [0.37, 0.121, 38],
        '--bound-focus-ring': [0.442, 0.144, 38],
        '--bound-selected-bg': [0.95, 0.025, 38],
        '--bound-selected-fg': [0.36, 0.117, 38],
        '--bound-selected-border': [0.442, 0.144, 38],
        '--bound-selection-bg': [0.88, 0.055, 38],
        '--bound-selection-fg': [0.2, 0.012, 250],
      },
      dark: {
        '--bound-action-primary-bg': [0.76, 0.146, 38],
        '--bound-action-primary-fg': [0.16, 0.015, 38],
        '--bound-action-primary-hover': [0.81, 0.11, 38],
        '--bound-action-primary-active': [0.71, 0.15, 38],
        '--bound-text-link': [0.8, 0.117, 38],
        '--bound-text-link-hover': [0.86, 0.077, 38],
        '--bound-focus-ring': [0.8, 0.117, 38],
        '--bound-selected-bg': [0.3, 0.055, 38],
        '--bound-selected-fg': [0.86, 0.077, 38],
        '--bound-selected-border': [0.76, 0.146, 38],
        '--bound-selection-bg': [0.42, 0.075, 38],
        '--bound-selection-fg': [0.96, 0.004, 250],
      },
      'light-contrast': {
        '--bound-action-primary-bg': [0.29, 0.094, 38],
        '--bound-action-primary-fg': [1, 0, 0],
        '--bound-action-primary-hover': [0.23, 0.075, 38],
        '--bound-action-primary-active': [0.18, 0.058, 38],
        '--bound-text-link': [0.29, 0.094, 38],
        '--bound-text-link-hover': [0.218, 0.071, 38],
        '--bound-focus-ring': [0.29, 0.094, 38],
        '--bound-selected-bg': [0.9, 0.04, 38],
        '--bound-selected-fg': [0.21, 0.068, 38],
        '--bound-selected-border': [0.29, 0.094, 38],
        '--bound-selection-bg': [0.29, 0.094, 38],
        '--bound-selection-fg': [1, 0, 0],
      },
      'dark-contrast': {
        '--bound-action-primary-bg': [0.84, 0.09, 38],
        '--bound-action-primary-fg': [0.08, 0.005, 250],
        '--bound-action-primary-hover': [0.89, 0.059, 38],
        '--bound-action-primary-active': [0.79, 0.124, 38],
        '--bound-text-link': [0.86, 0.077, 38],
        '--bound-text-link-hover': [0.92, 0.042, 38],
        '--bound-focus-ring': [0.88, 0.065, 38],
        '--bound-selected-bg': [0.25, 0.045, 38],
        '--bound-selected-fg': [0.95, 0.025, 38],
        '--bound-selected-border': [0.84, 0.09, 38],
        '--bound-selection-bg': [0.84, 0.09, 38],
        '--bound-selection-fg': [0.08, 0.005, 250],
      },
    },
  },
];

const INDIGO_THEME_TOKENS = BRAND_FIXTURES[0]!.tokens;

describe('scripts/apply-brand-accent.mjs end-to-end write path', () => {
  it('patches all 4 protected theme files cleanly across brand palettes, preserves metadata and Prettier formatting, and passes all 316 contrast proofs each', async () => {
    const prettierConfig =
      (await prettier.resolveConfig(path.join(SRC_PROTECTED, BRAND_THEME_FILES.light))) ?? {};

    for (const fixture of BRAND_FIXTURES) {
      const { tmpDir, protectedDir } = createTempProtectedCopy();
      const originals = new Map<string, Record<string, unknown>>();
      for (const theme of THEME_MODES) {
        const filename = BRAND_THEME_FILES[theme];
        originals.set(
          filename,
          JSON.parse(fs.readFileSync(path.join(protectedDir, filename), 'utf8')) as Record<
            string,
            unknown
          >,
        );
      }

      const bundlePath = path.join(tmpDir, `${fixture.id}-brand.json`);
      fs.writeFileSync(bundlePath, JSON.stringify(buildBundle(fixture.tokens), null, 2), 'utf8');

      const stdout = execFileSync(
        process.execPath,
        [SCRIPT_PATH, bundlePath, '--protected-dir', protectedDir],
        { encoding: 'utf8' },
      );

      for (const theme of THEME_MODES) {
        const filename = BRAND_THEME_FILES[theme];
        expect(stdout).toContain('Patched 12 tokens in');
        expect(stdout).toContain(filename);

        const targetPath = path.join(protectedDir, filename);
        const writtenText = fs.readFileSync(targetPath, 'utf8');
        const formatted = await prettier.format(writtenText, {
          ...prettierConfig,
          filepath: path.join(SRC_PROTECTED, filename),
        });
        expect(writtenText, `${fixture.id} ${filename} should match Prettier formatting`).toBe(
          formatted,
        );

        const before = originals.get(filename)!;
        const after = JSON.parse(writtenText) as Record<string, unknown>;

        // Non-brand tokens (surface, neutral text, status, syntax) stay identical.
        expect(after.surface).toEqual(before.surface);
        expect(after.status).toEqual(before.status);
        expect(after.syntax).toEqual(before.syntax);

        // Every brand token receives the patched OKLCH tuple while retaining original metadata.
        for (const spec of BRAND_ACCENT_TOKEN_SPECS) {
          const prevNode = getAtPath(before, spec.path) as Record<string, unknown>;
          const nextNode = getAtPath(after, spec.path) as Record<string, unknown>;
          expect(nextNode.$type).toBe(prevNode.$type);
          expect(nextNode.$description).toBe(prevNode.$description);
          expect(nextNode.$extensions).toEqual(prevNode.$extensions);
          expect(nextNode.$value).toMatchObject({
            colorSpace: 'oklch',
            components: [...fixture.tokens[theme][spec.name]!],
          });
        }
      }

      // Light selection.fg starts as a "{neutral.900}" alias in the shipped file and converts cleanly.
      const lightAfter = JSON.parse(
        fs.readFileSync(path.join(protectedDir, BRAND_THEME_FILES.light), 'utf8'),
      ) as Record<string, unknown>;
      const lightSelectionFg = getAtPath(lightAfter, ['selection', 'fg']) as Record<
        string,
        unknown
      >;
      expect(lightSelectionFg.$value).toEqual({
        colorSpace: 'oklch',
        components: [...fixture.tokens.light['--bound-selection-fg']!],
        alpha: 1,
      });

      // All 316 contrast pairs (79 x 4 themes) pass WCAG, APCA, and sRGB gamut via contrast-proof.ts.
      const { total, failures } = await measureAll316Pairs(protectedDir);
      expect(total).toBe(CONTRAST_PAIRS.length * THEME_MODES.length);
      expect(total).toBe(316);
      expect(failures, `${fixture.id} contrast-proof failures`).toEqual([]);
    }
  });

  it('leaves every target file untouched under --dry-run and on atomic validation failure', () => {
    const { tmpDir, protectedDir } = createTempProtectedCopy();
    const snapshot = () =>
      Object.fromEntries(
        THEME_MODES.map((theme) => [
          BRAND_THEME_FILES[theme],
          fs.readFileSync(path.join(protectedDir, BRAND_THEME_FILES[theme]), 'utf8'),
        ]),
      );
    const before = snapshot();

    // 1. --dry-run must never modify disk.
    const validBundle = path.join(tmpDir, 'valid.json');
    fs.writeFileSync(
      validBundle,
      JSON.stringify(buildBundle(INDIGO_THEME_TOKENS), null, 2),
      'utf8',
    );
    const dryStdout = execFileSync(
      process.execPath,
      [SCRIPT_PATH, validBundle, '--dry-run', '--protected-dir', protectedDir],
      { encoding: 'utf8' },
    );
    expect(dryStdout).toContain('[dry-run] Would patch 12 tokens');
    expect(snapshot()).toEqual(before);

    // 2. Invalid OKLCH in the 4th theme file must abort before writing themes 1 to 3.
    const brokenBundleData = buildBundle(INDIGO_THEME_TOKENS) as {
      files: Record<string, Record<string, unknown>>;
    };
    const darkContrastTree = brokenBundleData.files[BRAND_THEME_FILES['dark-contrast']]!;
    (
      darkContrastTree.focus as { ring: { $value: { components: number[] } } }
    ).ring.$value.components = [1.5, 0.9, 999];
    const brokenBundle = path.join(tmpDir, 'broken.json');
    fs.writeFileSync(brokenBundle, JSON.stringify(brokenBundleData, null, 2), 'utf8');
    expect(() =>
      execFileSync(process.execPath, [SCRIPT_PATH, brokenBundle, '--protected-dir', protectedDir], {
        stdio: 'pipe',
      }),
    ).toThrow();
    expect(snapshot()).toEqual(before);

    // 3. Disallowed traversal target must exit non-zero without touching disk.
    const traversalBundle = path.join(tmpDir, 'traversal.json');
    fs.writeFileSync(
      traversalBundle,
      JSON.stringify({ files: { '../primitives.tokens.json': {} } }),
      'utf8',
    );
    expect(() =>
      execFileSync(
        process.execPath,
        [SCRIPT_PATH, traversalBundle, '--protected-dir', protectedDir],
        { stdio: 'pipe' },
      ),
    ).toThrow();
    expect(snapshot()).toEqual(before);
  });
});
