import type { ThemeMode } from '@boundui/tokens';
import {
  ACCENT_CHROMA_RANGE,
  ACCENT_HUE_RANGE,
  ACCENT_STOPS,
  DEFAULT_THEME_RECIPE,
  MOTION_FEELS,
  NEUTRAL_BASES,
  RADIUS_PRESETS,
  RECIPE_VAR_NAMES,
  THEME_PRESETS,
  TYPOGRAPHY_PRESETS,
  compileThemeRecipe,
  decodeThemePreset,
  encodeThemePreset,
  findMatchingPreset,
  getMotionFeel,
  recipesEqual,
  type AccentRecipe,
  type CompiledThemeRecipe,
  type MotionFeelId,
  type NeutralBaseId,
  type RadiusPresetId,
  type ThemePresetId,
  type ThemePresetSpec,
  type ThemeRecipe,
  type TypographyPresetId,
} from '@boundui/tokens/theme-recipe';

export type WorkspaceRailStyle = 'panel' | 'floating' | 'inverted';

/** Preview-only page layout choices shown on /create/ separately from exported theme tokens. */
export interface DemoLayoutOptions {
  readonly railStyle: WorkspaceRailStyle;
  readonly hybridAccentCard: boolean;
  readonly chartBarRadius: number;
}

export const PRESET_DEMO_LAYOUTS: Readonly<Record<ThemePresetId, DemoLayoutOptions>> = {
  default: { railStyle: 'panel', hybridAccentCard: false, chartBarRadius: 3 },
  editorial: { railStyle: 'panel', hybridAccentCard: false, chartBarRadius: 2 },
  swiss: { railStyle: 'panel', hybridAccentCard: false, chartBarRadius: 0 },
  industrial: { railStyle: 'inverted', hybridAccentCard: true, chartBarRadius: 2 },
  frosted: { railStyle: 'floating', hybridAccentCard: false, chartBarRadius: 5 },
  clinical: { railStyle: 'panel', hybridAccentCard: false, chartBarRadius: 3 },
  'carbon-lime': { railStyle: 'inverted', hybridAccentCard: true, chartBarRadius: 2 },
  eucalyptus: { railStyle: 'floating', hybridAccentCard: false, chartBarRadius: 5 },
  violet: { railStyle: 'panel', hybridAccentCard: false, chartBarRadius: 5 },
};

export function getPresetDemoLayout(id: ThemePresetId): DemoLayoutOptions {
  return PRESET_DEMO_LAYOUTS[id] ?? PRESET_DEMO_LAYOUTS.default;
}

export {
  ACCENT_CHROMA_RANGE,
  ACCENT_HUE_RANGE,
  ACCENT_STOPS,
  DEFAULT_THEME_RECIPE,
  MOTION_FEELS,
  NEUTRAL_BASES,
  RADIUS_PRESETS,
  THEME_PRESETS,
  TYPOGRAPHY_PRESETS,
  compileThemeRecipe,
  decodeThemePreset,
  encodeThemePreset,
  findMatchingPreset,
  getMotionFeel,
  recipesEqual,
  type AccentRecipe,
  type CompiledThemeRecipe,
  type MotionFeelId,
  type NeutralBaseId,
  type RadiusPresetId,
  type ThemePresetId,
  type ThemePresetSpec,
  type ThemeRecipe,
  type TypographyPresetId,
};

/** Returns the opposite color-scheme theme mode while preserving standard or high contrast. */
export function getInvertedThemeMode(theme: ThemeMode): ThemeMode {
  if (theme === 'light') return 'dark';
  if (theme === 'dark') return 'light';
  if (theme === 'light-contrast') return 'dark-contrast';
  return 'light-contrast';
}

export const ALL_RECIPE_VAR_NAMES: readonly string[] = [
  ...RECIPE_VAR_NAMES,
  '--bound-comp-progress-fill-bg',
  '--bound-comp-slider-range-bg',
];

/** Applies compiled public `--bound-*` variables to a preview host element, clearing stale keys. */
export function applyCompiledRecipeVars(
  node: HTMLElement,
  compiled: CompiledThemeRecipe | null,
  theme: ThemeMode,
  motionActive: boolean,
): void {
  if (!compiled) {
    for (const name of ALL_RECIPE_VAR_NAMES) node.style.removeProperty(name);
    return;
  }
  const vars = compiled.varsForTheme(theme, motionActive);
  const primaryBg = vars['--bound-action-primary-bg'];
  for (const name of ALL_RECIPE_VAR_NAMES) {
    if (name === '--bound-comp-progress-fill-bg' || name === '--bound-comp-slider-range-bg') {
      if (primaryBg !== undefined) node.style.setProperty(name, primaryBg);
      else node.style.removeProperty(name);
      continue;
    }
    const value = vars[name];
    if (value !== undefined) node.style.setProperty(name, value);
    else node.style.removeProperty(name);
  }
}

/** Clears every preview CSS variable written by `applyCompiledRecipeVars`. */
export function clearCompiledRecipeVars(node: HTMLElement): void {
  for (const name of ALL_RECIPE_VAR_NAMES) node.style.removeProperty(name);
}
