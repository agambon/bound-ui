import type { DensityMode } from './index.js';
import type { SpringParams } from './motion-solver.js';
import { hexToOklch, normalizeHue, round3 } from './oklch-math.js';
import type { AccentRecipe, NeutralBaseId } from './theme-palettes.js';

export const RADIUS_PRESET_IDS = ['sharp', 'crisp', 'balanced', 'soft', 'pill'] as const;
export type RadiusPresetId = (typeof RADIUS_PRESET_IDS)[number];

export const TYPOGRAPHY_PRESET_IDS = [
  'sans',
  'humanist',
  'system',
  'editorial',
  'technical',
  'geometric',
] as const;
export type TypographyPresetId = (typeof TYPOGRAPHY_PRESET_IDS)[number];

export const MOTION_FEEL_IDS = [
  'crisp',
  'snappy',
  'calm',
  'lively',
  'editorial',
  'expressive',
] as const;
export type MotionFeelId = (typeof MOTION_FEEL_IDS)[number];

export interface ThemeRecipe {
  readonly neutral: NeutralBaseId;
  readonly accent: AccentRecipe;
  readonly radius: RadiusPresetId;
  readonly typography: TypographyPresetId;
  readonly density: DensityMode;
  readonly motionFeel: MotionFeelId;
}

export interface AccentStopSpec {
  readonly id: string;
  readonly label: string;
  readonly accent: AccentRecipe;
  readonly swatchHex: string;
}

export const ACCENT_HUE_RANGE = { min: 0, max: 360, step: 1 } as const;
export const ACCENT_CHROMA_RANGE = { min: 0.04, max: 0.22, step: 0.002 } as const;

/** Ten curated brand accent stops (9 OKLCH hues + achromatic Mono CTA) for 1-click selection. */
export const ACCENT_STOPS: readonly AccentStopSpec[] = [
  {
    id: 'teal',
    label: 'Teal',
    accent: { mode: 'color', hue: 224, chroma: 0.078 },
    swatchHex: '#2f6378',
  },
  { id: 'mono', label: 'Mono', accent: { mode: 'mono' }, swatchHex: '#18181b' },
  {
    id: 'cobalt',
    label: 'Cobalt',
    accent: { mode: 'color', hue: 258, chroma: 0.19 },
    swatchHex: '#2563eb',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    accent: { mode: 'color', hue: 266, chroma: 0.165 },
    swatchHex: '#4f46e5',
  },
  {
    id: 'violet',
    label: 'Violet',
    accent: { mode: 'color', hue: 286, chroma: 0.175 },
    swatchHex: '#7c3aed',
  },
  {
    id: 'sienna',
    label: 'Sienna',
    accent: { mode: 'color', hue: 52, chroma: 0.115 },
    swatchHex: '#9a5b25',
  },
  {
    id: 'signal',
    label: 'Signal',
    accent: { mode: 'color', hue: 36, chroma: 0.185 },
    swatchHex: '#c84b18',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    accent: { mode: 'color', hue: 156, chroma: 0.14 },
    swatchHex: '#057a55',
  },
  {
    id: 'lime',
    label: 'Lime',
    accent: { mode: 'color', hue: 126, chroma: 0.18 },
    swatchHex: '#84cc16',
  },
  {
    id: 'rose',
    label: 'Rose',
    accent: { mode: 'color', hue: 12, chroma: 0.165 },
    swatchHex: '#be123c',
  },
];

export interface RadiusPresetSpec {
  readonly id: RadiusPresetId;
  readonly label: string;
  readonly smRem: number;
  readonly mdRem: number;
  readonly lgRem: number;
  readonly pillControls?: boolean | undefined;
  readonly squareBadges?: boolean | undefined;
}

export const RADIUS_PRESETS: readonly RadiusPresetSpec[] = [
  { id: 'sharp', label: 'Sharp (0px)', smRem: 0, mdRem: 0, lgRem: 0, squareBadges: true },
  {
    id: 'crisp',
    label: 'Crisp (6px)',
    smRem: 0.125,
    mdRem: 0.25,
    lgRem: 0.375,
    squareBadges: true,
  },
  { id: 'balanced', label: 'Balanced (8px)', smRem: 0.1875, mdRem: 0.375, lgRem: 0.5 },
  { id: 'soft', label: 'Soft (14px)', smRem: 0.375, mdRem: 0.625, lgRem: 0.875 },
  {
    id: 'pill',
    label: 'Pill controls (20px)',
    smRem: 0.5,
    mdRem: 0.875,
    lgRem: 1.25,
    pillControls: true,
  },
];

export interface TypographyPresetSpec {
  readonly id: TypographyPresetId;
  readonly label: string;
  readonly displayStack: readonly string[];
  readonly displayCss: string;
  readonly bodyStack: readonly string[];
  readonly bodyCss: string;
  readonly monoStack: readonly string[];
  readonly monoCss: string;
  readonly weightBold: number;
  readonly weightSemibold: number;
  readonly trackingTightRem: number;
}

const BOUND_SANS_STACK = ['Bound Sans', 'system-ui', '-apple-system', 'sans-serif'] as const;
const BOUND_SANS_CSS = "'Bound Sans', system-ui, -apple-system, sans-serif";
const BOUND_MONO_STACK = [
  'Bound Mono',
  'ui-monospace',
  'SFMono-Regular',
  'Menlo',
  'monospace',
] as const;
const BOUND_MONO_CSS = "'Bound Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

const BOUND_HUMANIST_SANS_STACK = [
  'Bound Humanist Sans',
  'system-ui',
  '-apple-system',
  'sans-serif',
] as const;
const BOUND_HUMANIST_SANS_CSS = "'Bound Humanist Sans', system-ui, -apple-system, sans-serif";
const BOUND_HUMANIST_MONO_STACK = [
  'Bound Humanist Mono',
  'ui-monospace',
  'SFMono-Regular',
  'Menlo',
  'monospace',
] as const;
const BOUND_HUMANIST_MONO_CSS =
  "'Bound Humanist Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

const SYSTEM_UI_STACK = [
  'system-ui',
  '-apple-system',
  'BlinkMacSystemFont',
  'Segoe UI',
  'sans-serif',
] as const;
const SYSTEM_UI_CSS = "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const SYSTEM_MONO_STACK = ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'] as const;
const SYSTEM_MONO_CSS = 'ui-monospace, SFMono-Regular, Menlo, monospace';

export const TYPOGRAPHY_PRESETS: readonly TypographyPresetSpec[] = [
  {
    id: 'sans',
    label: 'Sans (Bound Sans)',
    displayStack: [...BOUND_SANS_STACK],
    displayCss: BOUND_SANS_CSS,
    bodyStack: [...BOUND_SANS_STACK],
    bodyCss: BOUND_SANS_CSS,
    monoStack: [...BOUND_MONO_STACK],
    monoCss: BOUND_MONO_CSS,
    weightBold: 700,
    weightSemibold: 600,
    trackingTightRem: -0.02,
  },
  {
    id: 'humanist',
    label: 'Humanist (Bound Humanist Sans)',
    displayStack: [...BOUND_HUMANIST_SANS_STACK],
    displayCss: BOUND_HUMANIST_SANS_CSS,
    bodyStack: [...BOUND_HUMANIST_SANS_STACK],
    bodyCss: BOUND_HUMANIST_SANS_CSS,
    monoStack: [...BOUND_HUMANIST_MONO_STACK],
    monoCss: BOUND_HUMANIST_MONO_CSS,
    weightBold: 700,
    weightSemibold: 600,
    trackingTightRem: -0.02,
  },
  {
    id: 'system',
    label: 'System UI (zero web fonts)',
    displayStack: [...SYSTEM_UI_STACK],
    displayCss: SYSTEM_UI_CSS,
    bodyStack: [...SYSTEM_UI_STACK],
    bodyCss: SYSTEM_UI_CSS,
    monoStack: [...SYSTEM_MONO_STACK],
    monoCss: SYSTEM_MONO_CSS,
    weightBold: 700,
    weightSemibold: 600,
    trackingTightRem: -0.02,
  },
  {
    id: 'editorial',
    label: 'Editorial (Bound Humanist Serif + Sans)',
    displayStack: [
      'Bound Humanist Serif',
      'Georgia',
      'Iowan Old Style',
      'Palatino Linotype',
      'serif',
    ],
    displayCss: "'Bound Humanist Serif', Georgia, 'Iowan Old Style', 'Palatino Linotype', serif",
    bodyStack: [...BOUND_HUMANIST_SANS_STACK],
    bodyCss: BOUND_HUMANIST_SANS_CSS,
    monoStack: [...BOUND_HUMANIST_MONO_STACK],
    monoCss: BOUND_HUMANIST_MONO_CSS,
    weightBold: 600,
    weightSemibold: 600,
    trackingTightRem: -0.02,
  },
  {
    id: 'technical',
    label: 'Technical (Bound Mono + UI Sans)',
    displayStack: [...BOUND_MONO_STACK],
    displayCss: BOUND_MONO_CSS,
    bodyStack: [...SYSTEM_UI_STACK],
    bodyCss: SYSTEM_UI_CSS,
    monoStack: [...BOUND_MONO_STACK],
    monoCss: BOUND_MONO_CSS,
    weightBold: 600,
    weightSemibold: 600,
    trackingTightRem: -0.03,
  },
  {
    id: 'geometric',
    label: 'Geometric (Light display)',
    displayStack: [...BOUND_SANS_STACK],
    displayCss: BOUND_SANS_CSS,
    bodyStack: [...BOUND_SANS_STACK],
    bodyCss: BOUND_SANS_CSS,
    monoStack: [...BOUND_MONO_STACK],
    monoCss: BOUND_MONO_CSS,
    weightBold: 500,
    weightSemibold: 500,
    trackingTightRem: -0.025,
  },
];

/** Converts a brand `#hex` color into an OKLCH AccentRecipe (achromatic colors map to `mono`). */
export function hexToAccentRecipe(hex: string): AccentRecipe | undefined {
  const oklch = hexToOklch(hex);
  if (!oklch) return undefined;
  if (oklch.c < 0.025) return { mode: 'mono' };
  const chroma = round3(
    Math.min(ACCENT_CHROMA_RANGE.max, Math.max(ACCENT_CHROMA_RANGE.min, oklch.c)),
  );
  return { mode: 'color', hue: normalizeHue(oklch.h), chroma };
}

export interface MotionFeelSpec {
  readonly id: MotionFeelId;
  readonly label: string;
  readonly shortLabel: string;
  readonly overlays: SpringParams;
  readonly controls: SpringParams;
  readonly fastMs: number;
  readonly baseMs: number;
  readonly slowMs: number;
  readonly staggerMs: number;
  readonly distanceSmPx: number;
  readonly distanceMdPx: number;
  readonly spinnerMs: number;
  readonly ambientMs: number;
}

/** Six ergonomically proven motion feels (zero bounce to 9% bounce, all passing 8 motion proofs). */
export const MOTION_FEELS: readonly MotionFeelSpec[] = [
  {
    id: 'crisp',
    label: 'Crisp (default)',
    shortLabel: 'Crisp 330ms',
    overlays: { stiffness: 380, damping: 26, mass: 1 },
    controls: { stiffness: 520, damping: 30, mass: 1 },
    fastMs: 120,
    baseMs: 200,
    slowMs: 320,
    staggerMs: 40,
    distanceSmPx: 4,
    distanceMdPx: 12,
    spinnerMs: 700,
    ambientMs: 1400,
  },
  {
    id: 'snappy',
    label: 'Snappy',
    shortLabel: 'Snappy 170ms',
    overlays: { stiffness: 800, damping: 40, mass: 0.5 },
    controls: { stiffness: 800, damping: 40, mass: 0.5 },
    fastMs: 80,
    baseMs: 140,
    slowMs: 200,
    staggerMs: 15,
    distanceSmPx: 2,
    distanceMdPx: 6,
    spinnerMs: 450,
    ambientMs: 900,
  },
  {
    id: 'calm',
    label: 'Calm',
    shortLabel: 'Calm 0% bounce',
    overlays: { stiffness: 480, damping: 44, mass: 1 },
    controls: { stiffness: 700, damping: 53, mass: 1 },
    fastMs: 100,
    baseMs: 180,
    slowMs: 280,
    staggerMs: 30,
    distanceSmPx: 2,
    distanceMdPx: 8,
    spinnerMs: 650,
    ambientMs: 1200,
  },
  {
    id: 'lively',
    label: 'Lively',
    shortLabel: 'Lively 8% controls',
    overlays: { stiffness: 480, damping: 44, mass: 1 },
    controls: { stiffness: 620, damping: 31, mass: 1 },
    fastMs: 110,
    baseMs: 190,
    slowMs: 300,
    staggerMs: 35,
    distanceSmPx: 4,
    distanceMdPx: 10,
    spinnerMs: 700,
    ambientMs: 1400,
  },
  {
    id: 'editorial',
    label: 'Editorial',
    shortLabel: 'Editorial calm',
    overlays: { stiffness: 260, damping: 38, mass: 1.4 },
    controls: { stiffness: 360, damping: 42, mass: 1.2 },
    fastMs: 140,
    baseMs: 240,
    slowMs: 380,
    staggerMs: 30,
    distanceSmPx: 4,
    distanceMdPx: 14,
    spinnerMs: 900,
    ambientMs: 1800,
  },
  {
    id: 'expressive',
    label: 'Expressive',
    shortLabel: 'Expressive 8%',
    overlays: { stiffness: 320, damping: 22, mass: 1 },
    controls: { stiffness: 460, damping: 26, mass: 1 },
    fastMs: 120,
    baseMs: 220,
    slowMs: 360,
    staggerMs: 45,
    distanceSmPx: 6,
    distanceMdPx: 16,
    spinnerMs: 750,
    ambientMs: 1600,
  },
];

export function getRadiusPreset(id: RadiusPresetId): RadiusPresetSpec {
  return RADIUS_PRESETS.find((r) => r.id === id) ?? RADIUS_PRESETS[2]!;
}

export function getTypographyPreset(id: TypographyPresetId): TypographyPresetSpec {
  return TYPOGRAPHY_PRESETS.find((t) => t.id === id) ?? TYPOGRAPHY_PRESETS[0]!;
}

export function getMotionFeel(id: MotionFeelId): MotionFeelSpec {
  return MOTION_FEELS.find((m) => m.id === id) ?? MOTION_FEELS[0]!;
}
