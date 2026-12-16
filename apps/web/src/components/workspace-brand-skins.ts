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
  getNeutralBase,
  hexToAccentRecipe,
  oklchToHex,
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
  getNeutralBase,
  hexToAccentRecipe,
  oklchToHex,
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

export const ALL_RECIPE_VAR_NAMES: readonly string[] = [
  ...RECIPE_VAR_NAMES,
  '--bound-comp-progress-fill-bg',
  '--bound-comp-slider-range-bg',
];

function targetNodes(root: HTMLElement): HTMLElement[] {
  const hosts = Array.from(root.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement &&
      (child.hasAttribute('data-theme') ||
        child.hasAttribute('data-contrast') ||
        child.hasAttribute('data-bound-portal-host')),
  );
  return [root, ...hosts];
}

/** Applies compiled public `--bound-*` variables to a preview host element and its ThemeProvider children. */
export function applyCompiledRecipeVars(
  node: HTMLElement,
  compiled: CompiledThemeRecipe | null,
  theme: ThemeMode,
  motionActive: boolean,
): void {
  const targets = targetNodes(node);
  if (!compiled) {
    for (const el of targets) {
      for (const name of ALL_RECIPE_VAR_NAMES) el.style.removeProperty(name);
    }
    return;
  }
  const vars = compiled.varsForTheme(theme, motionActive);
  const primaryBg = vars['--bound-action-primary-bg'];
  for (const el of targets) {
    for (const name of ALL_RECIPE_VAR_NAMES) {
      if (name === '--bound-comp-progress-fill-bg' || name === '--bound-comp-slider-range-bg') {
        if (primaryBg !== undefined) el.style.setProperty(name, primaryBg);
        else el.style.removeProperty(name);
        continue;
      }
      const value = vars[name];
      if (value !== undefined) el.style.setProperty(name, value);
      else el.style.removeProperty(name);
    }
  }
}

/** Clears every preview CSS variable written by `applyCompiledRecipeVars`. */
export function clearCompiledRecipeVars(node: HTMLElement): void {
  for (const el of targetNodes(node)) {
    for (const name of ALL_RECIPE_VAR_NAMES) el.style.removeProperty(name);
  }
}
