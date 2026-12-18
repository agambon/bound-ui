import { BRAND_ACCENT_TOKEN_SPECS } from './brand-accent.js';
import { CSS_LAYER_ORDER, type ThemeMode } from './index.js';
import { solveSpring } from './motion-solver.js';
import {
  formatOklch,
  hexToOklch,
  normalizeHue,
  oklchToHex,
  round3,
  type OklchColor,
} from './oklch-math.js';
import {
  buildNeutralSurfaces,
  solveAccentForTheme,
  type NeutralSurfaceTokens,
  type SolvedThemeAccent,
} from './theme-palettes.js';
import {
  getMotionFeel,
  getRadiusPreset,
  getTypographyPreset,
  type ThemeRecipe,
} from './theme-axes.js';
import { decodeThemePreset, encodeThemePreset } from './theme-presets.js';
import type { TokenSourceOverrides } from './build/build-tokens.js';
import type { JsonObject } from './build/emit-dtcg.js';

export {
  NEUTRAL_BASE_IDS,
  NEUTRAL_BASES,
  buildNeutralSurfaces,
  getNeutralBase,
  solveAccentForTheme,
  type AccentRecipe,
  type BrandContrastGrade,
  type NeutralBaseId,
  type NeutralBaseMeta,
  type NeutralSurfaceTokens,
  type SolvedThemeAccent,
} from './theme-palettes.js';

export {
  ACCENT_CHROMA_RANGE,
  ACCENT_HUE_RANGE,
  ACCENT_STOPS,
  MOTION_FEELS,
  MOTION_FEEL_IDS,
  RADIUS_PRESETS,
  RADIUS_PRESET_IDS,
  TYPOGRAPHY_PRESETS,
  TYPOGRAPHY_PRESET_IDS,
  getMotionFeel,
  getRadiusPreset,
  getTypographyPreset,
  hexToAccentRecipe,
  type AccentStopSpec,
  type MotionFeelId,
  type MotionFeelSpec,
  type RadiusPresetId,
  type RadiusPresetSpec,
  type ThemeRecipe,
  type TypographyPresetId,
  type TypographyPresetSpec,
} from './theme-axes.js';

export { hexToOklch, oklchToHex };

export {
  DEFAULT_THEME_RECIPE,
  THEME_PRESETS,
  THEME_PRESET_IDS,
  decodeThemePreset,
  encodeThemePreset,
  findMatchingPreset,
  recipesEqual,
  type ThemePresetId,
  type ThemePresetSpec,
} from './theme-presets.js';

const THEMES: readonly ThemeMode[] = ['light', 'dark', 'light-contrast', 'dark-contrast'];
const CSS_REM = (rem: number) => (rem === 0 ? '0px' : `${rem}rem`);

const COMPACT_DENSITY_VARS: Readonly<Record<string, string>> = {
  '--bound-control-height-sm': '1.75rem',
  '--bound-control-height-md': '2rem',
  '--bound-control-height-lg': '2.5rem',
  '--bound-cell-pad-x': '0.5rem',
  '--bound-cell-pad-y': '0.375rem',
  '--bound-surface-pad': '0.75rem',
  '--bound-panel-pad': '1rem',
  '--bound-panel-gap': '0.75rem',
};

/** Complete list of public CSS custom properties a compiled ThemeRecipe may emit. */
export const RECIPE_VAR_NAMES: readonly string[] = [
  '--bound-surface-canvas',
  '--bound-surface-subtle',
  '--bound-surface-elevated',
  '--bound-surface-inset',
  '--bound-text-primary',
  '--bound-text-secondary',
  '--bound-text-muted',
  '--bound-border-subtle',
  '--bound-border-default',
  '--bound-border-strong',
  '--bound-action-secondary-bg',
  '--bound-action-secondary-hover',
  '--bound-action-secondary-fg',
  ...BRAND_ACCENT_TOKEN_SPECS.map((spec) => spec.name),
  '--bound-font-display',
  '--bound-font-sans',
  '--bound-font-mono',
  '--bound-weight-bold',
  '--bound-weight-semibold',
  '--bound-tracking-tight',
  '--bound-radius-sm',
  '--bound-radius-md',
  '--bound-radius-lg',
  '--bound-comp-button-radius',
  '--bound-comp-input-radius',
  '--bound-comp-badge-radius',
  '--bound-duration-fast',
  '--bound-duration-base',
  '--bound-duration-slow',
  '--bound-duration-stagger',
  '--bound-duration-spinner',
  '--bound-duration-ambient',
  '--bound-duration-spring',
  '--bound-duration-spring-snappy',
  '--bound-ease-spring',
  '--bound-ease-spring-snappy',
  '--bound-motion-distance-sm',
  '--bound-motion-distance-md',
];

function dtcgColor(color: OklchColor): JsonObject {
  return {
    $value: {
      colorSpace: 'oklch',
      components: [round3(color.l), round3(color.c), color.c === 0 ? 0 : normalizeHue(color.h)],
      alpha: 1,
    },
  };
}

function setNested(root: JsonObject, segments: readonly string[], value: JsonObject): void {
  let cursor = root;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const key = segments[i]!;
    const existing = cursor[key];
    if (typeof existing === 'object' && existing !== null && !Array.isArray(existing)) {
      cursor = existing as JsonObject;
    } else {
      const next: JsonObject = {};
      cursor[key] = next;
      cursor = next;
    }
  }
  const leaf = segments[segments.length - 1]!;
  cursor[leaf] = value;
}

export interface CompiledThemeRecipe {
  readonly recipe: ThemeRecipe;
  readonly surfaces: Readonly<Record<ThemeMode, NeutralSurfaceTokens>>;
  readonly accents: Readonly<Record<ThemeMode, SolvedThemeAccent>>;
  readonly geometryVars: Readonly<Record<string, string>>;
  readonly scopedVars: Readonly<Record<string, string>>;
  readonly motionVars: Readonly<Record<string, string>>;
  readonly allThemesPassContrast: boolean;
  /** Public CSS custom property map for one active ThemeMode (zero private `--_bound-*` vars). */
  readonly varsForTheme: (
    theme: ThemeMode,
    motionActive?: boolean,
  ) => Readonly<Record<string, string>>;
  /** Standalone `tokens.css` override block ready for download or copy. */
  readonly cssText: string;
  /** W3C DTCG-compatible `bound.theme.json` carrying `$extensions["bound.recipe"]` for CLI builds & Figma sync. */
  readonly themeJson: JsonObject;
  /** Deep DTCG overrides ready for `buildTokens({ overrides })`. */
  readonly tokenOverrides: TokenSourceOverrides;
}

/**
 * Compiles any 6-axis `ThemeRecipe` into verified 4-theme surface + accent palettes, public CSS
 * custom properties (never touching private `--_bound-full-*` channels), DTCG `bound.theme.json`,
 * and `TokenSourceOverrides` for `buildTokens()`.
 */
export function compileThemeRecipe(recipe: ThemeRecipe): CompiledThemeRecipe {
  const surfaces = Object.fromEntries(
    THEMES.map((theme) => [theme, buildNeutralSurfaces(recipe.neutral, theme)]),
  ) as Record<ThemeMode, NeutralSurfaceTokens>;

  const accents = Object.fromEntries(
    THEMES.map((theme) => [theme, solveAccentForTheme(surfaces[theme], recipe.accent, theme)]),
  ) as Record<ThemeMode, SolvedThemeAccent>;

  const radius = getRadiusPreset(recipe.radius);
  const typo = getTypographyPreset(recipe.typography);
  const feel = getMotionFeel(recipe.motionFeel);

  const overlaySpring = solveSpring(feel.overlays);
  const controlSpring = solveSpring(feel.controls);

  const geometryVars: Record<string, string> = {
    '--bound-font-display': typo.displayCss,
    '--bound-font-sans': typo.bodyCss,
    '--bound-font-mono': typo.monoCss,
    '--bound-weight-bold': String(typo.weightBold),
    '--bound-weight-semibold': String(typo.weightSemibold),
    '--bound-tracking-tight': `${typo.trackingTightRem}rem`,
    '--bound-radius-sm': CSS_REM(radius.smRem),
    '--bound-radius-md': CSS_REM(radius.mdRem),
    '--bound-radius-lg': CSS_REM(radius.lgRem),
  };

  const scopedVars: Record<string, string> = {};
  if (radius.pillControls) {
    scopedVars['--bound-comp-button-radius'] = 'var(--bound-radius-full)';
    scopedVars['--bound-comp-input-radius'] = 'var(--bound-radius-full)';
  } else if (radius.squareBadges) {
    scopedVars['--bound-comp-badge-radius'] = 'var(--bound-radius-sm)';
  }

  // Public motion tokens applied only when motion mode is `full` (so reduced/none remain 0ms).
  const motionVars: Record<string, string> = {
    '--bound-duration-fast': `${feel.fastMs}ms`,
    '--bound-duration-base': `${feel.baseMs}ms`,
    '--bound-duration-slow': `${feel.slowMs}ms`,
    '--bound-duration-stagger': `${feel.staggerMs}ms`,
    '--bound-duration-spinner': `${feel.spinnerMs}ms`,
    '--bound-duration-ambient': `${feel.ambientMs}ms`,
    '--bound-duration-spring': `${overlaySpring.settlingMs}ms`,
    '--bound-duration-spring-snappy': `${controlSpring.settlingMs}ms`,
    '--bound-ease-spring': overlaySpring.cssLinear,
    '--bound-ease-spring-snappy': controlSpring.cssLinear,
    '--bound-motion-distance-sm': `${feel.distanceSmPx}px`,
    '--bound-motion-distance-md': `${feel.distanceMdPx}px`,
  };

  // Build deep DTCG TokenSourceOverrides so `buildTokens({ overrides })` runs full contrast and motion proofs.
  const semanticOverrides: Record<ThemeMode, JsonObject> = {
    light: {},
    dark: {},
    'light-contrast': {},
    'dark-contrast': {},
  };

  for (const theme of THEMES) {
    const s = surfaces[theme];
    const a = accents[theme];
    const target = semanticOverrides[theme];
    setNested(target, ['surface', 'canvas'], dtcgColor(s.canvas));
    setNested(target, ['surface', 'subtle'], dtcgColor(s.subtle));
    setNested(target, ['surface', 'elevated'], dtcgColor(s.elevated));
    setNested(target, ['surface', 'inset'], dtcgColor(s.inset));
    setNested(target, ['text', 'primary'], dtcgColor(s.textPrimary));
    setNested(target, ['text', 'secondary'], dtcgColor(s.textSecondary));
    setNested(target, ['text', 'muted'], dtcgColor(s.textMuted));
    setNested(target, ['border', 'subtle'], dtcgColor(s.borderSubtle));
    setNested(target, ['border', 'default'], dtcgColor(s.borderDefault));
    setNested(target, ['border', 'strong'], dtcgColor(s.borderStrong));
    setNested(target, ['action', 'secondary', 'bg'], dtcgColor(s.secondaryBg));
    setNested(target, ['action', 'secondary', 'hover'], dtcgColor(s.secondaryHover));
    setNested(target, ['action', 'secondary', 'fg'], dtcgColor(s.secondaryFg));
    for (const spec of BRAND_ACCENT_TOKEN_SPECS) {
      setNested(target, spec.path, dtcgColor(a.tokens[spec.name]));
    }
  }

  const primitivesOverrides: JsonObject = {};
  setNested(primitivesOverrides, ['font', 'display'], { $value: [...typo.displayStack] });
  setNested(primitivesOverrides, ['font', 'sans'], { $value: [...typo.bodyStack] });
  setNested(primitivesOverrides, ['font', 'mono'], { $value: [...typo.monoStack] });
  setNested(primitivesOverrides, ['weight', 'bold'], { $value: typo.weightBold });
  setNested(primitivesOverrides, ['weight', 'semibold'], { $value: typo.weightSemibold });
  setNested(primitivesOverrides, ['tracking', 'tight'], {
    $value: { value: typo.trackingTightRem, unit: 'rem' },
  });
  setNested(primitivesOverrides, ['radius', 'sm'], {
    $value: { value: radius.smRem, unit: radius.smRem === 0 ? 'px' : 'rem' },
  });
  setNested(primitivesOverrides, ['radius', 'md'], {
    $value: { value: radius.mdRem, unit: radius.mdRem === 0 ? 'px' : 'rem' },
  });
  setNested(primitivesOverrides, ['radius', 'lg'], {
    $value: { value: radius.lgRem, unit: radius.lgRem === 0 ? 'px' : 'rem' },
  });

  const motionOverrides: JsonObject = {};
  setNested(motionOverrides, ['duration', 'fast'], { $value: { value: feel.fastMs, unit: 'ms' } });
  setNested(motionOverrides, ['duration', 'base'], { $value: { value: feel.baseMs, unit: 'ms' } });
  setNested(motionOverrides, ['duration', 'slow'], { $value: { value: feel.slowMs, unit: 'ms' } });
  setNested(motionOverrides, ['duration', 'stagger'], {
    $value: { value: feel.staggerMs, unit: 'ms' },
  });
  setNested(motionOverrides, ['duration', 'spinner'], {
    $value: { value: feel.spinnerMs, unit: 'ms' },
  });
  setNested(motionOverrides, ['duration', 'ambient'], {
    $value: { value: feel.ambientMs, unit: 'ms' },
  });
  setNested(motionOverrides, ['duration', 'spring'], {
    $value: { value: overlaySpring.settlingMs, unit: 'ms' },
  });
  setNested(motionOverrides, ['duration', 'spring-snappy'], {
    $value: { value: controlSpring.settlingMs, unit: 'ms' },
  });
  setNested(motionOverrides, ['ease', 'spring'], {
    $extensions: { 'bound.spring': { ...feel.overlays } },
  });
  setNested(motionOverrides, ['ease', 'spring-snappy'], {
    $extensions: { 'bound.spring': { ...feel.controls } },
  });
  setNested(motionOverrides, ['motion', 'distance-sm'], {
    $value: { value: feel.distanceSmPx, unit: 'px' },
  });
  setNested(motionOverrides, ['motion', 'distance-md'], {
    $value: { value: feel.distanceMdPx, unit: 'px' },
  });

  const scopedCompOverrides: JsonObject = {};
  if (radius.pillControls) {
    setNested(scopedCompOverrides, ['comp', 'button', 'radius'], { $value: '{radius.full}' });
    setNested(scopedCompOverrides, ['comp', 'input', 'radius'], { $value: '{radius.full}' });
  } else if (radius.squareBadges) {
    setNested(scopedCompOverrides, ['comp', 'badge', 'radius'], { $value: '{radius.sm}' });
  }

  const tokenOverrides: TokenSourceOverrides = {
    primitives: primitivesOverrides,
    light: semanticOverrides.light,
    dark: semanticOverrides.dark,
    'light-contrast': semanticOverrides['light-contrast'],
    'dark-contrast': semanticOverrides['dark-contrast'],
    motion: motionOverrides,
    ...(Object.keys(scopedCompOverrides).length > 0
      ? { 'scoped/components.tokens.json': scopedCompOverrides }
      : {}),
  };

  const themeJson: JsonObject = {
    $description:
      'Bound UI theme recipe (W3C DTCG). Run: npx @boundui/cli tokens build --theme bound.theme.json',
    $extensions: {
      'bound.recipe': {
        schemaVersion: 1,
        preset: encodeThemePreset(recipe),
        ...recipe,
      },
    },
    color: {
      surface: {
        canvas: { $type: 'color', $value: formatOklch(surfaces.light.canvas) },
        subtle: { $type: 'color', $value: formatOklch(surfaces.light.subtle) },
        elevated: { $type: 'color', $value: formatOklch(surfaces.light.elevated) },
        inset: { $type: 'color', $value: formatOklch(surfaces.light.inset) },
      },
      action: {
        primary: {
          bg: {
            $type: 'color',
            $value: formatOklch(accents.light.tokens['--bound-action-primary-bg']),
          },
          fg: {
            $type: 'color',
            $value: formatOklch(accents.light.tokens['--bound-action-primary-fg']),
          },
        },
      },
    },
    typography: {
      display: { $type: 'fontFamily', $value: [...typo.displayStack] },
      sans: { $type: 'fontFamily', $value: [...typo.bodyStack] },
      mono: { $type: 'fontFamily', $value: [...typo.monoStack] },
    },
    radius: {
      sm: { $type: 'dimension', $value: CSS_REM(radius.smRem) },
      md: { $type: 'dimension', $value: CSS_REM(radius.mdRem) },
      lg: { $type: 'dimension', $value: CSS_REM(radius.lgRem) },
    },
  };

  const varsForTheme = (
    theme: ThemeMode,
    motionActive = true,
  ): Readonly<Record<string, string>> => ({
    ...surfaces[theme].cssVars,
    ...accents[theme].cssVars,
    ...geometryVars,
    ...scopedVars,
    ...(motionActive ? motionVars : {}),
  });

  const indentCss = (text: string): string =>
    text
      .split('\n')
      .map((line) => (line === '' ? line : `  ${line}`))
      .join('\n');

  const formatBlock = (selector: string, vars: Readonly<Record<string, string>>): string => {
    const lines = Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`);
    return `${selector} {\n${lines.join('\n')}\n}`;
  };

  const lightColors = { ...surfaces.light.cssVars, ...accents.light.cssVars };
  const darkColors = { ...surfaces.dark.cssVars, ...accents.dark.cssVars };
  const lightHcColors = {
    ...surfaces['light-contrast'].cssVars,
    ...accents['light-contrast'].cssVars,
  };
  const darkHcColors = {
    ...surfaces['dark-contrast'].cssVars,
    ...accents['dark-contrast'].cssVars,
  };

  const motionFallbackVars: Record<string, string> = {
    ...motionVars,
    '--bound-ease-spring': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--bound-ease-spring-snappy': 'cubic-bezier(0.2, 0.9, 0.3, 1)',
  };
  const motionLinearVars: Record<string, string> = {
    '--bound-ease-spring': overlaySpring.cssLinear,
    '--bound-ease-spring-snappy': controlSpring.cssLinear,
  };
  const fullMotionSelector =
    ':root:not([data-motion="reduced"]):not([data-motion="none"]), [data-motion="full"]';

  // Wrapped in @layer bound.tokens with the same media + attribute selector matrix as tokens.css
  // so pasting this override preserves OS dark mode, OS high contrast, and reduced-motion collapse.
  const layeredBody = [
    formatBlock(':root', { ...geometryVars, ...scopedVars }),
    formatBlock(':root, [data-theme="light"]', lightColors),
    formatBlock('[data-theme="dark"]', darkColors),
    `@media (prefers-color-scheme: dark) {\n${indentCss(formatBlock(':root:not([data-theme])', darkColors))}\n}`,
    formatBlock(
      '[data-contrast="high"]:not([data-theme="dark"]), [data-theme="light"][data-contrast="high"]',
      lightHcColors,
    ),
    `@media (prefers-contrast: more) {\n${indentCss(
      [
        formatBlock(':root:not([data-theme="dark"]):not([data-contrast])', lightHcColors),
        formatBlock('[data-theme="light"]:not([data-contrast])', lightHcColors),
      ].join('\n\n'),
    )}\n}`,
    formatBlock('[data-theme="dark"][data-contrast="high"]', darkHcColors),
    `@media (prefers-color-scheme: dark) {\n${indentCss(formatBlock(':root:not([data-theme])[data-contrast="high"]', darkHcColors))}\n}`,
    `@media (prefers-contrast: more) {\n${indentCss(formatBlock('[data-theme="dark"]:not([data-contrast])', darkHcColors))}\n}`,
    `@media (prefers-color-scheme: dark) and (prefers-contrast: more) {\n${indentCss(formatBlock(':root:not([data-theme]):not([data-contrast])', darkHcColors))}\n}`,
    ...(recipe.density === 'compact'
      ? [formatBlock(':root:not([data-density="comfortable"])', COMPACT_DENSITY_VARS)]
      : []),
    `@media (prefers-reduced-motion: no-preference) {\n${indentCss(
      [
        formatBlock(fullMotionSelector, motionFallbackVars),
        `@supports (animation-timing-function: linear(0, 1)) {\n${indentCss(formatBlock(fullMotionSelector, motionLinearVars))}\n}`,
      ].join('\n\n'),
    )}\n}`,
    formatBlock('[data-motion="full"]', motionFallbackVars),
    `@supports (animation-timing-function: linear(0, 1)) {\n${indentCss(formatBlock('[data-motion="full"]', motionLinearVars))}\n}`,
    ...(Object.keys(scopedVars).length > 0
      ? [
          formatBlock(
            ':root, [data-theme], [data-contrast], [data-density], [data-motion]',
            scopedVars,
          ),
        ]
      : []),
  ].join('\n\n');

  const cssText =
    [
      CSS_LAYER_ORDER,
      `/* Bound UI theme preset: ${encodeThemePreset(recipe)} */`,
      `/* For full build verification, save bound.theme.json and run: npx @boundui/cli tokens build --theme bound.theme.json */`,
      `@layer bound.tokens {\n${indentCss(layeredBody)}\n}`,
    ].join('\n') + '\n';

  return {
    recipe,
    surfaces,
    accents,
    geometryVars,
    scopedVars,
    motionVars,
    allThemesPassContrast: THEMES.every((theme) => accents[theme].allPass),
    varsForTheme,
    cssText,
    themeJson,
    tokenOverrides,
  };
}

/** Parses an exported `bound.theme.json` file back into a validated `ThemeRecipe`. */
export function parseThemeJsonFile(raw: unknown): ThemeRecipe {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('bound.theme.json must contain a JSON object.');
  }
  const ext = (raw as Record<string, unknown>)['$extensions'];
  const recipeBlock =
    typeof ext === 'object' && ext !== null && !Array.isArray(ext)
      ? (ext as Record<string, unknown>)['bound.recipe']
      : raw;
  if (typeof recipeBlock !== 'object' || recipeBlock === null || Array.isArray(recipeBlock)) {
    throw new Error('bound.theme.json is missing $extensions["bound.recipe"].');
  }

  const block = recipeBlock as Record<string, unknown>;
  const presetStr = typeof block['preset'] === 'string' ? block['preset'].trim() : undefined;
  const hasExplicitAxes =
    block['neutral'] !== undefined ||
    block['accent'] !== undefined ||
    block['radius'] !== undefined ||
    block['typography'] !== undefined ||
    block['density'] !== undefined ||
    block['motionFeel'] !== undefined;

  if (hasExplicitAxes) {
    const rec = block as Partial<ThemeRecipe>;
    const encodedFromAxes =
      rec.neutral && rec.accent && rec.radius && rec.typography && rec.density && rec.motionFeel
        ? encodeThemePreset(rec as ThemeRecipe)
        : undefined;
    const decodedAxes = decodeThemePreset(encodedFromAxes);
    if (!decodedAxes) {
      throw new Error('Invalid bound.theme.json recipe axes.');
    }
    if (presetStr) {
      const decodedPreset = decodeThemePreset(presetStr);
      if (!decodedPreset || encodeThemePreset(decodedPreset) !== encodeThemePreset(decodedAxes)) {
        throw new Error(
          `bound.theme.json preset "${presetStr}" conflicts with explicit axes "${encodeThemePreset(decodedAxes)}". Update or remove the "preset" field.`,
        );
      }
    }
    return decodedAxes;
  }

  if (presetStr) {
    const decoded = decodeThemePreset(presetStr);
    if (decoded) return decoded;
  }

  throw new Error('Invalid bound.theme.json recipe axes.');
}
