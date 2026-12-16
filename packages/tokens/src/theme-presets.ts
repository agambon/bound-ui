import { normalizeHue, round3 } from './oklch-math.js';
import { NEUTRAL_BASE_IDS, type AccentRecipe, type NeutralBaseId } from './theme-palettes.js';
import {
  ACCENT_CHROMA_RANGE,
  MOTION_FEEL_IDS,
  RADIUS_PRESET_IDS,
  TYPOGRAPHY_PRESET_IDS,
  type DemoLayoutOptions,
  type MotionFeelId,
  type RadiusPresetId,
  type ThemeRecipe,
  type TypographyPresetId,
} from './theme-axes.js';

export const THEME_PRESET_IDS = [
  'default',
  'editorial',
  'swiss',
  'industrial',
  'frosted',
  'clinical',
  'carbon-lime',
  'eucalyptus',
  'violet',
] as const;
export type ThemePresetId = (typeof THEME_PRESET_IDS)[number];

export interface ThemePresetSpec {
  readonly id: ThemePresetId;
  readonly label: string;
  readonly description: string;
  readonly recipe: ThemeRecipe;
  /** Preview-only layout defaults kept explicitly outside the exported token recipe. */
  readonly demoLayout: DemoLayoutOptions;
}

export const DEFAULT_THEME_RECIPE: ThemeRecipe = {
  neutral: 'slate',
  accent: { mode: 'color', hue: 224, chroma: 0.078 },
  radius: 'balanced',
  typography: 'sans',
  density: 'comfortable',
  motionFeel: 'crisp',
};

/** All nine starter looks compiled through the single composable 6-axis OKLCH generator. */
export const THEME_PRESETS: readonly ThemePresetSpec[] = [
  {
    id: 'default',
    label: 'Bound default',
    description: 'Cool slate neutral, subtle teal accent, balanced 8px corners, and crisp motion.',
    recipe: DEFAULT_THEME_RECIPE,
    demoLayout: { railStyle: 'panel', hybridAccentCard: false, chartBarRadius: 3 },
  },
  {
    id: 'editorial',
    label: 'Editorial',
    description:
      'Warm stone alabaster, serif display headings, sienna accent, crisp 4px corners, and calm motion.',
    recipe: {
      neutral: 'stone',
      accent: { mode: 'color', hue: 52, chroma: 0.115 },
      radius: 'crisp',
      typography: 'editorial',
      density: 'comfortable',
      motionFeel: 'calm',
    },
    demoLayout: { railStyle: 'panel', hybridAccentCard: false, chartBarRadius: 2 },
  },
  {
    id: 'swiss',
    label: 'Swiss Mono',
    description:
      'Pure neutral paper, monospace headings, achromatic ink CTAs, 0px corners, and snappy motion.',
    recipe: {
      neutral: 'neutral',
      accent: { mode: 'mono' },
      radius: 'sharp',
      typography: 'technical',
      density: 'comfortable',
      motionFeel: 'snappy',
    },
    demoLayout: { railStyle: 'panel', hybridAccentCard: false, chartBarRadius: 0 },
  },
  {
    id: 'industrial',
    label: 'Industrial',
    description:
      'Warm putty ground, signal orange accent, crisp controls, and snappy 170ms motion.',
    recipe: {
      neutral: 'putty',
      accent: { mode: 'color', hue: 36, chroma: 0.185 },
      radius: 'soft',
      typography: 'sans',
      density: 'comfortable',
      motionFeel: 'snappy',
    },
    demoLayout: { railStyle: 'inverted', hybridAccentCard: true, chartBarRadius: 2 },
  },
  {
    id: 'frosted',
    label: 'Frosted',
    description:
      'Cool ice-blue canvas, electric cobalt accent, light geometric headings, and pill controls.',
    recipe: {
      neutral: 'ice',
      accent: { mode: 'color', hue: 258, chroma: 0.19 },
      radius: 'pill',
      typography: 'geometric',
      density: 'comfortable',
      motionFeel: 'lively',
    },
    demoLayout: { railStyle: 'floating', hybridAccentCard: false, chartBarRadius: 5 },
  },
  {
    id: 'clinical',
    label: 'Clinical',
    description:
      'Crisp pale-blue canvas, calm azure accent, balanced 8px controls, and calm 0% bounce motion.',
    recipe: {
      neutral: 'ice',
      accent: { mode: 'color', hue: 244, chroma: 0.165 },
      radius: 'balanced',
      typography: 'sans',
      density: 'comfortable',
      motionFeel: 'calm',
    },
    demoLayout: { railStyle: 'panel', hybridAccentCard: false, chartBarRadius: 3 },
  },
  {
    id: 'carbon-lime',
    label: 'Carbon Lime',
    description:
      'Putty-carbon neutrals, high-contrast lime CTA with dark ink, monospace numerals, and snappy motion.',
    recipe: {
      neutral: 'putty',
      accent: { mode: 'color', hue: 126, chroma: 0.18 },
      radius: 'crisp',
      typography: 'technical',
      density: 'comfortable',
      motionFeel: 'snappy',
    },
    demoLayout: { railStyle: 'inverted', hybridAccentCard: true, chartBarRadius: 2 },
  },
  {
    id: 'eucalyptus',
    label: 'Eucalyptus',
    description:
      'Desaturated sage-mist surfaces, emerald accent, soft geometric type, and pill controls.',
    recipe: {
      neutral: 'sage',
      accent: { mode: 'color', hue: 156, chroma: 0.14 },
      radius: 'pill',
      typography: 'geometric',
      density: 'comfortable',
      motionFeel: 'calm',
    },
    demoLayout: { railStyle: 'floating', hybridAccentCard: false, chartBarRadius: 5 },
  },
  {
    id: 'violet',
    label: 'Violet',
    description: 'Cool slate canvas, amethyst accent, soft 16px cards, and lively spring controls.',
    recipe: {
      neutral: 'slate',
      accent: { mode: 'color', hue: 286, chroma: 0.175 },
      radius: 'soft',
      typography: 'sans',
      density: 'comfortable',
      motionFeel: 'lively',
    },
    demoLayout: { railStyle: 'panel', hybridAccentCard: false, chartBarRadius: 5 },
  },
];

export function recipesEqual(a: ThemeRecipe, b: ThemeRecipe): boolean {
  if (
    a.neutral !== b.neutral ||
    a.radius !== b.radius ||
    a.typography !== b.typography ||
    a.density !== b.density ||
    a.motionFeel !== b.motionFeel ||
    a.accent.mode !== b.accent.mode
  ) {
    return false;
  }
  if (a.accent.mode === 'color' && b.accent.mode === 'color') {
    return (
      normalizeHue(a.accent.hue) === normalizeHue(b.accent.hue) &&
      Math.abs(a.accent.chroma - b.accent.chroma) < 0.0005
    );
  }
  return true;
}

export function findMatchingPreset(recipe: ThemeRecipe): ThemePresetSpec | undefined {
  return THEME_PRESETS.find((preset) => recipesEqual(preset.recipe, recipe));
}

/** Encodes a 6-axis recipe into a compact shareable URL token (e.g. `stone.c52-115.crisp.editorial.comfortable.calm`). */
export function encodeThemePreset(recipe: ThemeRecipe): string {
  const accentPart =
    recipe.accent.mode === 'mono'
      ? 'mono'
      : `c${normalizeHue(recipe.accent.hue)}-${Math.round(recipe.accent.chroma * 1000)}`;
  return [
    recipe.neutral,
    accentPart,
    recipe.radius,
    recipe.typography,
    recipe.density,
    recipe.motionFeel,
  ].join('.');
}

/** Decodes a URL preset token (or named preset id) into a validated ThemeRecipe. */
export function decodeThemePreset(raw: string | null | undefined): ThemeRecipe | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  const named = THEME_PRESETS.find((p) => p.id === trimmed);
  if (named) return named.recipe;

  const parts = trimmed.split('.');
  if (parts.length !== 6) return undefined;
  const [neutral, accentPart, radius, typography, density, motionFeel] = parts;
  if (!NEUTRAL_BASE_IDS.includes(neutral as NeutralBaseId)) return undefined;
  if (!RADIUS_PRESET_IDS.includes(radius as RadiusPresetId)) return undefined;
  if (!TYPOGRAPHY_PRESET_IDS.includes(typography as TypographyPresetId)) return undefined;
  if (density !== 'comfortable' && density !== 'compact') return undefined;
  if (!MOTION_FEEL_IDS.includes(motionFeel as MotionFeelId)) return undefined;

  let accent: AccentRecipe;
  if (accentPart === 'mono') {
    accent = { mode: 'mono' };
  } else {
    const m = /^c(\d{1,3})-(\d{1,3})$/.exec(accentPart ?? '');
    if (!m) return undefined;
    const hue = normalizeHue(Number(m[1]));
    const chroma = round3(
      Math.min(ACCENT_CHROMA_RANGE.max, Math.max(ACCENT_CHROMA_RANGE.min, Number(m[2]) / 1000)),
    );
    accent = { mode: 'color', hue, chroma };
  }

  return {
    neutral: neutral as NeutralBaseId,
    accent,
    radius: radius as RadiusPresetId,
    typography: typography as TypographyPresetId,
    density,
    motionFeel: motionFeel as MotionFeelId,
  };
}
