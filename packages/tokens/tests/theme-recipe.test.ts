import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTokens } from '../src/build/build-tokens.js';
import {
  ACCENT_STOPS,
  MOTION_FEEL_IDS,
  NEUTRAL_BASE_IDS,
  RADIUS_PRESET_IDS,
  THEME_PRESETS,
  TYPOGRAPHY_PRESET_IDS,
  compileThemeRecipe,
  decodeThemePreset,
  encodeThemePreset,
  parseThemeJsonFile,
  recipesEqual,
} from '../src/theme-recipe.js';

const tmpDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('composable 6-axis OKLCH theme recipe engine', () => {
  it('passes 4-theme WCAG contrast and sRGB gamut across every neutral x curated accent stop', () => {
    for (const neutral of NEUTRAL_BASE_IDS) {
      for (const stop of ACCENT_STOPS) {
        const compiled = compileThemeRecipe({
          neutral,
          accent: stop.accent,
          radius: 'balanced',
          typography: 'sans',
          density: 'comfortable',
          motionFeel: 'crisp',
        });
        expect(
          compiled.allThemesPassContrast,
          `${neutral} + ${stop.id} must pass all 4 themes`,
        ).toBe(true);
      }
    }
  });

  it('round-trips URL preset encoding and bound.theme.json parsing across all 9 named presets', () => {
    for (const preset of THEME_PRESETS) {
      const encoded = encodeThemePreset(preset.recipe);
      const decoded = decodeThemePreset(encoded);
      expect(decoded).toBeDefined();
      expect(recipesEqual(decoded!, preset.recipe)).toBe(true);

      const compiled = compileThemeRecipe(preset.recipe);
      const reparsed = parseThemeJsonFile(compiled.themeJson);
      expect(recipesEqual(reparsed, preset.recipe)).toBe(true);

      // Never emits private --_bound-full-* channels into consumer preview variables.
      const vars = compiled.varsForTheme('light', true);
      expect(Object.keys(vars).some((k) => k.startsWith('--_bound-'))).toBe(false);
    }
  });

  it.each(THEME_PRESETS.map((p) => [p.id, p] as const))(
    'compiles preset "%s" through full buildTokens() with all 388 contrast pairs and 8 motion proofs passing',
    async (_id, preset) => {
      const outDir = makeTempDir(`boundui-preset-${preset.id}-`);
      const compiled = compileThemeRecipe(preset.recipe);
      const built = await buildTokens({
        outDir,
        overrides: compiled.tokenOverrides,
      });
      expect(built.manifest.tokens).toHaveLength(197);
      expect(built.manifest.contrastPairs).toHaveLength(388);
      expect(built.manifest.contrastPairs.every((p) => p.passesWcag && p.passesApca)).toBe(true);
      expect(built.motionProofResult.proofs.every((p) => p.passed)).toBe(true);
      expect(fs.existsSync(path.join(outDir, 'tokens.tailwind.css'))).toBe(true);
    },
  );

  it('covers all axis combinations across radii, typography, and motion feels cleanly', () => {
    expect(NEUTRAL_BASE_IDS).toHaveLength(6);
    expect(ACCENT_STOPS).toHaveLength(10);
    expect(RADIUS_PRESET_IDS).toHaveLength(5);
    expect(TYPOGRAPHY_PRESET_IDS).toHaveLength(4);
    expect(MOTION_FEEL_IDS).toHaveLength(6);
  });

  it('wraps cssText in @layer bound.tokens with OS dark, contrast, reduced-motion, and compact density rules', async () => {
    const compactRecipe = {
      ...THEME_PRESETS[1]!.recipe,
      density: 'compact' as const,
    };
    const compiled = compileThemeRecipe(compactRecipe);

    expect(compiled.cssText).toContain('@layer bound.tokens {');
    expect(compiled.cssText).toContain('@media (prefers-color-scheme: dark)');
    expect(compiled.cssText).toContain('@media (prefers-contrast: more)');
    expect(compiled.cssText).toContain('@media (prefers-reduced-motion: no-preference)');
    expect(compiled.cssText).toContain('@supports (animation-timing-function: linear(0, 1))');
    expect(compiled.cssText).toContain(':root:not([data-density="comfortable"])');
    // Unlayered `:root, [data-theme="light"]` must never contain `--bound-duration-base`.
    const lightBlock = compiled.cssText.split('[data-theme="dark"]')[0] ?? '';
    expect(lightBlock).not.toContain('--bound-duration-base');

    const outDir = makeTempDir('boundui-compact-');
    await buildTokens({
      outDir,
      overrides: compiled.tokenOverrides,
      defaultDensity: 'compact',
    });
    const builtCss = fs.readFileSync(path.join(outDir, 'tokens.css'), 'utf8');
    expect(builtCss).toContain(':root, [data-density="compact"]');
    expect(builtCss).toContain('[data-density="comfortable"]');
  });

  it('treats explicit bound.theme.json axes as source of truth and rejects stale preset mismatches or unknown override keys', async () => {
    const base = compileThemeRecipe(THEME_PRESETS[0]!.recipe).themeJson;
    const ext = structuredClone(base) as {
      $extensions: { 'bound.recipe': Record<string, unknown> };
    };
    ext.$extensions['bound.recipe']['radius'] = 'pill';
    expect(() => parseThemeJsonFile(ext)).toThrow(/conflicts with explicit axes/);

    delete ext.$extensions['bound.recipe']['preset'];
    const parsedEdited = parseThemeJsonFile(ext);
    expect(parsedEdited.radius).toBe('pill');

    const outDir = makeTempDir('boundui-bad-override-');
    await expect(
      buildTokens({
        outDir,
        overrides: { Light: {} } as unknown as Parameters<typeof buildTokens>[0]['overrides'],
      }),
    ).rejects.toThrow(/Unknown overrides key "Light"/);
  });
});
