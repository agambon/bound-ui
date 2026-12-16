import type { ThemeMode } from '@boundui/tokens';

export interface ExampleBrandThemeColors {
  readonly '--bound-surface-canvas': string;
  readonly '--bound-surface-subtle': string;
  readonly '--bound-surface-elevated': string;
  readonly '--bound-surface-inset': string;
  readonly '--bound-text-primary': string;
  readonly '--bound-text-secondary': string;
  readonly '--bound-text-muted': string;
  readonly '--bound-border-subtle': string;
  readonly '--bound-border-default': string;
  readonly '--bound-border-strong': string;
  readonly '--bound-action-secondary-bg': string;
  readonly '--bound-action-secondary-hover': string;
  readonly '--bound-action-secondary-fg': string;
  readonly '--bound-action-ghost-hover': string;
  readonly '--bound-shadow-sm': string;
  readonly '--bound-shadow-popover': string;
}

export type ThemePaletteMap = Readonly<Record<ThemeMode, ExampleBrandThemeColors>>;
export type ExplicitAccentMap = Readonly<Record<ThemeMode, Readonly<Record<string, string>>>>;

export interface SurfaceSpec {
  readonly canvas: string;
  readonly subtle: string;
  readonly elevated: string;
  readonly inset: string;
  readonly text: readonly [primary: string, secondary: string, muted: string];
  readonly border: readonly [subtle: string, defaultColor: string, strong: string];
  readonly secondary: readonly [bg: string, hover: string, fg: string];
  readonly ghostHover: string;
  readonly shadow: readonly [sm: string, popover: string];
}

export interface AccentSpec {
  readonly primary: readonly [bg: string, hover: string, active: string, fg: string];
  readonly link: readonly [base: string, hover: string];
  readonly focus: string;
  readonly selected: readonly [bg: string, fg: string, border: string];
  readonly selection: readonly [bg: string, fg: string];
}

function toThemeColors(s: SurfaceSpec): ExampleBrandThemeColors {
  return {
    '--bound-surface-canvas': s.canvas,
    '--bound-surface-subtle': s.subtle,
    '--bound-surface-elevated': s.elevated,
    '--bound-surface-inset': s.inset,
    '--bound-text-primary': s.text[0],
    '--bound-text-secondary': s.text[1],
    '--bound-text-muted': s.text[2],
    '--bound-border-subtle': s.border[0],
    '--bound-border-default': s.border[1],
    '--bound-border-strong': s.border[2],
    '--bound-action-secondary-bg': s.secondary[0],
    '--bound-action-secondary-hover': s.secondary[1],
    '--bound-action-secondary-fg': s.secondary[2],
    '--bound-action-ghost-hover': s.ghostHover,
    '--bound-shadow-sm': s.shadow[0],
    '--bound-shadow-popover': s.shadow[1],
  };
}

export function toPaletteMap(specs: Readonly<Record<ThemeMode, SurfaceSpec>>): ThemePaletteMap {
  return {
    light: toThemeColors(specs.light),
    dark: toThemeColors(specs.dark),
    'light-contrast': toThemeColors(specs['light-contrast']),
    'dark-contrast': toThemeColors(specs['dark-contrast']),
  };
}

function toAccentVars(a: AccentSpec): Readonly<Record<string, string>> {
  return {
    '--bound-action-primary-bg': a.primary[0],
    '--bound-action-primary-hover': a.primary[1],
    '--bound-action-primary-active': a.primary[2],
    '--bound-action-primary-fg': a.primary[3],
    '--bound-text-link': a.link[0],
    '--bound-text-link-hover': a.link[1],
    '--bound-focus-ring': a.focus,
    '--bound-selected-bg': a.selected[0],
    '--bound-selected-fg': a.selected[1],
    '--bound-selected-border': a.selected[2],
    '--bound-selection-bg': a.selection[0],
    '--bound-selection-fg': a.selection[1],
  };
}

export function toAccentMap(specs: Readonly<Record<ThemeMode, AccentSpec>>): ExplicitAccentMap {
  return {
    light: toAccentVars(specs.light),
    dark: toAccentVars(specs.dark),
    'light-contrast': toAccentVars(specs['light-contrast']),
    'dark-contrast': toAccentVars(specs['dark-contrast']),
  };
}
