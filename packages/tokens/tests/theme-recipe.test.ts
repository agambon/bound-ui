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
});
