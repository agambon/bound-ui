import { BRAND_ACCENT_TOKEN_SPECS } from './brand-accent.js';
import type { ThemeMode } from './index.js';
import { solveSpring } from './motion-solver.js';
import { formatOklch, normalizeHue, round3, type OklchColor } from './oklch-math.js';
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
  type AccentStopSpec,
  type DemoLayoutOptions,
  type MotionFeelId,
  type MotionFeelSpec,
  type RadiusPresetId,
  type RadiusPresetSpec,
  type ThemeRecipe,
  type TypographyPresetId,
  type TypographyPresetSpec,
  type WorkspaceRailStyle,
} from './theme-axes.js';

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

  // Build deep DTCG TokenSourceOverrides so `buildTokens({ overrides })` proves all 316 pairs & 8 motion proofs.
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
      'Bound UI theme recipe in W3C DTCG format. Compile via: npx @boundui/cli tokens build --theme bound.theme.json',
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

  const formatBlock = (selector: string, vars: Readonly<Record<string, string>>): string => {
    const lines = Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`);
    return `${selector} {\n${lines.join('\n')}\n}`;
  };

  const cssText =
    [
      `/* Bound UI theme preset: ${encodeThemePreset(recipe)} */`,
      `/* For full 316-pair build verification, save bound.theme.json and run: npx @boundui/cli tokens build --theme bound.theme.json */`,
      formatBlock(':root, [data-theme="light"]', {
        ...surfaces.light.cssVars,
        ...accents.light.cssVars,
        ...geometryVars,
        ...scopedVars,
        ...motionVars,
      }),
      formatBlock('[data-theme="dark"]', {
        ...surfaces.dark.cssVars,
        ...accents.dark.cssVars,
      }),
      formatBlock(
        '[data-contrast="high"]:not([data-theme="dark"]), [data-theme="light"][data-contrast="high"]',
        {
          ...surfaces['light-contrast'].cssVars,
          ...accents['light-contrast'].cssVars,
        },
      ),
      formatBlock('[data-theme="dark"][data-contrast="high"]', {
        ...surfaces['dark-contrast'].cssVars,
        ...accents['dark-contrast'].cssVars,
      }),
    ].join('\n\n') + '\n';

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
  const presetStr = (recipeBlock as Record<string, unknown>)['preset'];
  if (typeof presetStr === 'string') {
    const decoded = decodeThemePreset(presetStr);
    if (decoded) return decoded;
  }
  const rec = recipeBlock as Partial<ThemeRecipe>;
  const encoded =
    rec.neutral && rec.accent && rec.radius && rec.typography && rec.density && rec.motionFeel
      ? encodeThemePreset(rec as ThemeRecipe)
      : undefined;
  const decoded = decodeThemePreset(encoded);
  if (!decoded) throw new Error('Invalid bound.theme.json recipe axes.');
  return decoded;
}
