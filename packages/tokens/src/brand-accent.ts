import type { ContrastMode, ContrastRole, ThemeMode, TokenName } from './index.js';

export interface BrandAccentTokenSpec {
  readonly name: TokenName;
  readonly path: readonly string[];
}

// Canonical 12 brand-hued semantic tokens shared by contrast proofs, the OKLCH solver, and the patch CLI.
export const BRAND_ACCENT_TOKEN_SPECS = [
  { name: '--bound-text-link', path: ['text', 'link'] },
  { name: '--bound-text-link-hover', path: ['text', 'link-hover'] },
  { name: '--bound-action-primary-bg', path: ['action', 'primary', 'bg'] },
  { name: '--bound-action-primary-hover', path: ['action', 'primary', 'hover'] },
  { name: '--bound-action-primary-active', path: ['action', 'primary', 'active'] },
  { name: '--bound-action-primary-fg', path: ['action', 'primary', 'fg'] },
  { name: '--bound-selected-bg', path: ['selected', 'bg'] },
  { name: '--bound-selected-fg', path: ['selected', 'fg'] },
  { name: '--bound-selected-border', path: ['selected', 'border'] },
  { name: '--bound-selection-bg', path: ['selection', 'bg'] },
  { name: '--bound-selection-fg', path: ['selection', 'fg'] },
  { name: '--bound-focus-ring', path: ['focus', 'ring'] },
] as const satisfies readonly BrandAccentTokenSpec[];

export type BrandTokenName = (typeof BRAND_ACCENT_TOKEN_SPECS)[number]['name'];

type SpecNames<T extends readonly BrandAccentTokenSpec[]> = T extends readonly [
  infer Head extends BrandAccentTokenSpec,
  ...infer Tail extends readonly BrandAccentTokenSpec[],
]
  ? readonly [Head['name'], ...SpecNames<Tail>]
  : readonly [];

export const BRAND_TOKEN_NAMES = BRAND_ACCENT_TOKEN_SPECS.map(
  (spec) => spec.name,
) as unknown as SpecNames<typeof BRAND_ACCENT_TOKEN_SPECS>;

export const BRAND_THEME_FILES = {
  light: 'semantic.light.tokens.json',
  dark: 'semantic.dark.tokens.json',
  'light-contrast': 'semantic.light-contrast.tokens.json',
  'dark-contrast': 'semantic.dark-contrast.tokens.json',
} as const satisfies Readonly<Record<ThemeMode, string>>;

// WCAG 2.1 contrast minimums per contrast mode and role. High contrast raises every floor one tier.
export const WCAG_CONTRAST_FLOORS = {
  standard: { display: 4.5, text: 4.5, ui: 3, focus: 3 },
  high: { display: 7, text: 7, ui: 4.5, focus: 4.5 },
} as const satisfies Readonly<Record<ContrastMode, Readonly<Record<ContrastRole, number>>>>;
