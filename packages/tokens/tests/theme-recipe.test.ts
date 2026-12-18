import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTokens } from '../src/build/build-tokens.js';
import { runConsumerTokensBuild } from '../src/build/run-consumer-build.js';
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
  getMotionFeel,
  hexToAccentRecipe,
  hexToOklch,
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
      expect(built.manifest.tokens).toHaveLength(199);
      expect(built.manifest.contrastPairs).toHaveLength(388);
      expect(built.manifest.contrastPairs.every((p) => p.passesWcag && p.passesApca)).toBe(true);
      expect(built.motionProofResult.proofs.every((p) => p.passed)).toBe(true);
      const tailwindPath = path.join(outDir, 'tokens.tailwind.css');
      expect(fs.existsSync(tailwindPath)).toBe(true);
      const tailwindCss = fs.readFileSync(tailwindPath, 'utf8');
      expect(tailwindCss).toContain('--text-5xl: var(--bound-text-5xl);');
      expect(tailwindCss).toContain('--text-6xl: var(--bound-text-6xl);');
      expect(tailwindCss).not.toContain('--color-text-5xl');
      expect(tailwindCss).not.toContain('--color-text-6xl');
    },
  );

  it('covers all axis combinations across radii, typography, and motion feels cleanly', () => {
    expect(NEUTRAL_BASE_IDS).toHaveLength(6);
    expect(ACCENT_STOPS).toHaveLength(10);
    expect(RADIUS_PRESET_IDS).toHaveLength(5);
    expect(TYPOGRAPHY_PRESET_IDS).toHaveLength(6);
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

  it('keeps the crisp motion feel synced with shipped motion.tokens.json', () => {
    const rawMotion = JSON.parse(
      fs.readFileSync(
        path.resolve(import.meta.dirname, '../src/protected/motion.tokens.json'),
        'utf8',
      ),
    ) as {
      duration: Record<string, { $value: { value: number } }>;
      ease: Record<
        string,
        { $extensions: { 'bound.spring': { stiffness: number; damping: number; mass: number } } }
      >;
      motion: Record<string, { $value: { value: number } }>;
    };
    const crisp = getMotionFeel('crisp');
    expect(crisp.overlays).toEqual(rawMotion.ease['spring']!.$extensions['bound.spring']);
    expect(crisp.controls).toEqual(rawMotion.ease['spring-snappy']!.$extensions['bound.spring']);
    expect(crisp.fastMs).toBe(rawMotion.duration['fast']!.$value.value);
    expect(crisp.baseMs).toBe(rawMotion.duration['base']!.$value.value);
    expect(crisp.slowMs).toBe(rawMotion.duration['slow']!.$value.value);
    expect(crisp.staggerMs).toBe(rawMotion.duration['stagger']!.$value.value);
    expect(crisp.spinnerMs).toBe(rawMotion.duration['spinner']!.$value.value);
    expect(crisp.ambientMs).toBe(rawMotion.duration['ambient']!.$value.value);
    expect(crisp.distanceSmPx).toBe(rawMotion.motion['distance-sm']!.$value.value);
    expect(crisp.distanceMdPx).toBe(rawMotion.motion['distance-md']!.$value.value);
  });

  it('layers --motion motion.tokens.json over --theme bound.theme.json and rejects invalid motion files', async () => {
    const cwd = makeTempDir('bound-theme-motion-');
    const compiled = compileThemeRecipe(THEME_PRESETS[1]!.recipe);
    fs.writeFileSync(
      path.join(cwd, 'bound.theme.json'),
      JSON.stringify(compiled.themeJson, null, 2),
      'utf8',
    );
    const customMotion = JSON.parse(
      fs.readFileSync(
        path.resolve(import.meta.dirname, '../src/protected/motion.tokens.json'),
        'utf8',
      ),
    ) as { duration: { fast: { $value: { value: number; unit: string } } } };
    customMotion.duration.fast.$value = { value: 90, unit: 'ms' };
    fs.writeFileSync(
      path.join(cwd, 'motion.tokens.json'),
      JSON.stringify(customMotion, null, 2),
      'utf8',
    );

    const built = await runConsumerTokensBuild({
      cwd,
      themeFile: 'bound.theme.json',
      motionFile: 'motion.tokens.json',
      outDir: 'out',
      updateConfig: false,
    });
    expect(built.motionProofResult.proofs.every((proof) => proof.passed)).toBe(true);
    const css = fs.readFileSync(path.join(cwd, 'out', 'tokens.css'), 'utf8');
    expect(css).toContain('--_bound-full-duration-fast: 90ms;');

    fs.writeFileSync(path.join(cwd, 'bad-motion.json'), JSON.stringify({ hello: 'world' }), 'utf8');
    await expect(
      runConsumerTokensBuild({
        cwd,
        motionFile: 'bad-motion.json',
        outDir: 'out-bad',
        updateConfig: false,
      }),
    ).rejects.toThrow(/Invalid --motion file/);

    await expect(
      runConsumerTokensBuild({
        cwd,
        themeFile: 'bound.theme.json',
        overridesFile: 'bad-motion.json',
        outDir: 'out-conflict',
        updateConfig: false,
      }),
    ).rejects.toThrow(/Cannot combine --theme and --overrides/);
  });

  it('converts hex colors to OKLCH AccentRecipe and emits paired --bound-font-sans stacks', () => {
    expect(hexToOklch('not-a-color')).toBeUndefined();
    const cobalt = hexToOklch('#2563eb');
    expect(cobalt).toBeDefined();
    expect(cobalt!.h).toBeGreaterThan(245);
    expect(cobalt!.h).toBeLessThan(275);

    const accent = hexToAccentRecipe('#6E56CF');
    expect(accent?.mode).toBe('color');
    expect(hexToAccentRecipe('#18181b')).toEqual({ mode: 'mono' });
    expect(hexToAccentRecipe('#fff')).toEqual({ mode: 'mono' });

    const compiled = compileThemeRecipe({
      ...THEME_PRESETS[0]!.recipe,
      typography: 'system',
    });
    expect(compiled.geometryVars['--bound-font-sans']).toContain('system-ui');
    expect(compiled.geometryVars['--bound-font-display']).toContain('system-ui');
    expect(compiled.geometryVars['--bound-font-mono']).toContain('ui-monospace');
    expect(compiled.geometryVars['--bound-font-mono']).not.toContain('Bound Mono');
    expect(compiled.cssText).toContain('--bound-font-sans:');
    expect(compiled.cssText).toContain('--bound-font-mono:');
  });

  it('compiles Bound Humanist presets with paired display, sans, and mono stacks through buildTokens()', async () => {
    const humanistRecipe = {
      ...THEME_PRESETS[0]!.recipe,
      typography: 'humanist' as const,
    };
    const encoded = encodeThemePreset(humanistRecipe);
    expect(encoded).toContain('.humanist.');
    expect(recipesEqual(decodeThemePreset(encoded)!, humanistRecipe)).toBe(true);

    const humanist = compileThemeRecipe(humanistRecipe);
    expect(humanist.geometryVars['--bound-font-display']).toContain('Bound Humanist Sans');
    expect(humanist.geometryVars['--bound-font-sans']).toContain('Bound Humanist Sans');
    expect(humanist.geometryVars['--bound-font-mono']).toContain('Bound Humanist Mono');
    expect(
      (humanist.themeJson['typography'] as Record<string, { $value: string[] }>)['mono']!.$value[0],
    ).toBe('Bound Humanist Mono');

    const editorial = compileThemeRecipe(THEME_PRESETS[1]!.recipe);
    expect(editorial.geometryVars['--bound-font-display']).toContain('Bound Humanist Serif');
    expect(editorial.geometryVars['--bound-font-sans']).toContain('Bound Humanist Sans');
    expect(editorial.geometryVars['--bound-font-mono']).toContain('Bound Humanist Mono');

    const outDir = makeTempDir('boundui-humanist-');
    const built = await buildTokens({
      outDir,
      overrides: humanist.tokenOverrides,
    });
    expect(built.manifest.tokens).toHaveLength(199);
    expect(built.manifest.contrastPairs).toHaveLength(388);
    expect(built.manifest.contrastPairs.every((p) => p.passesWcag && p.passesApca)).toBe(true);
    expect(built.motionProofResult.proofs.every((p) => p.passed)).toBe(true);
    const builtCss = fs.readFileSync(path.join(outDir, 'tokens.css'), 'utf8');
    expect(builtCss).toContain("--bound-font-sans: 'Bound Humanist Sans'");
    expect(builtCss).toContain("--bound-font-mono: 'Bound Humanist Mono'");
  });

  it('updates both protectedTokenGlobs and tokensManifest in bound-guard.config.json during consumer build', async () => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'bound-consumer-config-'));
    const configPath = path.join(cwd, 'bound-guard.config.json');
    fs.writeFileSync(
      configPath,
      JSON.stringify(
        {
          schemaVersion: 1,
          tokenPrefix: '--bound-',
          tokensManifest: '@boundui/tokens/manifest',
          contractsManifest: '@boundui/contracts/contracts.json',
          protectedTokenGlobs: [],
          governedAppGlobs: ['src/**/*.{ts,tsx}'],
          componentMap: {},
        },
        null,
        2,
      ),
      'utf8',
    );

    const first = await runConsumerTokensBuild({
      cwd,
      outDir: 'src/styles/bound-tokens',
    });
    expect(first.updatedConfig).toBe(true);
    const updated = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      tokensManifest: string;
      protectedTokenGlobs: string[];
    };
    expect(updated.protectedTokenGlobs).toEqual(['src/styles/bound-tokens/tokens*.css']);
    expect(updated.tokensManifest).toBe('./src/styles/bound-tokens/tokens.manifest.json');

    const second = await runConsumerTokensBuild({
      cwd,
      outDir: 'src/styles/bound-tokens',
    });
    expect(second.updatedConfig).toBe(false);

    const untouched = await runConsumerTokensBuild({
      cwd,
      outDir: 'src/styles/other-tokens',
      updateConfig: false,
    });
    expect(untouched.updatedConfig).toBe(false);
    const afterSkip = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      tokensManifest: string;
    };
    expect(afterSkip.tokensManifest).toBe('./src/styles/bound-tokens/tokens.manifest.json');
  });
});
