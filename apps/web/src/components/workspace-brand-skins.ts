import type { ThemeMode } from '@boundui/tokens';
import {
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
  type DemoLayoutOptions,
  type MotionFeelId,
  type NeutralBaseId,
  type RadiusPresetId,
  type ThemePresetId,
  type ThemePresetSpec,
  type ThemeRecipe,
  type TypographyPresetId,
  type WorkspaceRailStyle,
} from '@boundui/tokens/theme-recipe';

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
  type DemoLayoutOptions,
  type MotionFeelId,
  type NeutralBaseId,
  type RadiusPresetId,
  type ThemePresetId,
  type ThemePresetSpec,
  type ThemeRecipe,
  type TypographyPresetId,
  type WorkspaceRailStyle,
};

/** Returns the opposite color-scheme theme mode while preserving standard or high contrast. */
export function getInvertedThemeMode(theme: ThemeMode): ThemeMode {
  if (theme === 'light') return 'dark';
  if (theme === 'dark') return 'light';
  if (theme === 'light-contrast') return 'dark-contrast';
  return 'light-contrast';
}

const TRACKED_VAR_NAMES = new Set<string>(
  Object.keys(compileThemeRecipe(THEME_PRESETS[4]!.recipe).varsForTheme('light', true)).concat([
    '--bound-comp-badge-radius',
    '--bound-comp-button-radius',
    '--bound-comp-input-radius',
    '--bound-comp-table-header-bg',
    '--bound-comp-progress-fill-bg',
    '--bound-comp-slider-range-bg',
  ]),
);

export const ALL_RECIPE_VAR_NAMES: readonly string[] = [...TRACKED_VAR_NAMES];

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
