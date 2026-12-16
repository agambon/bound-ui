import { WCAG_CONTRAST_FLOORS } from './brand-accent.js';
import type { ThemeMode } from './index.js';
import {
  contrastRatioFromOklch,
  formatOklch,
  gamutColor,
  round3,
  type OklchColor,
} from './oklch-math.js';

export const NEUTRAL_BASE_IDS = ['slate', 'neutral', 'stone', 'putty', 'ice', 'sage'] as const;
export type NeutralBaseId = (typeof NEUTRAL_BASE_IDS)[number];

export interface NeutralBaseMeta {
  readonly id: NeutralBaseId;
  readonly label: string;
  readonly description: string;
  readonly hue: number;
  readonly chromaScale: number;
  /** Light canvas lightness (lower values like 0.955 give subtle putty/ice tint behind white cards). */
  readonly lightCanvasL: number;
  readonly lightSubtleL: number;
  readonly lightElevatedL: number;
  readonly lightInsetL: number;
  readonly swatchHex: string;
  readonly shadowSmLight: string;
  readonly shadowPopoverLight: string;
  readonly shadowSmDark: string;
  readonly shadowPopoverDark: string;
}

export interface NeutralSurfaceTokens {
  readonly canvas: OklchColor;
  readonly subtle: OklchColor;
  readonly elevated: OklchColor;
  readonly inset: OklchColor;
  readonly textPrimary: OklchColor;
  readonly textSecondary: OklchColor;
  readonly textMuted: OklchColor;
  readonly borderSubtle: OklchColor;
  readonly borderDefault: OklchColor;
  readonly borderStrong: OklchColor;
  readonly secondaryBg: OklchColor;
  readonly secondaryHover: OklchColor;
  readonly secondaryFg: OklchColor;
  readonly ghostHoverCss: string;
  readonly shadowSm: string;
  readonly shadowPopover: string;
  readonly cssVars: Readonly<Record<string, string>>;
}

const WHITE: OklchColor = { l: 1, c: 0, h: 0 };
const CONTRAST_MARGIN = 0.08;

/** Six mathematically-verified neutral surface bases matching and extending common product palettes. */
export const NEUTRAL_BASES: readonly NeutralBaseMeta[] = [
  {
    id: 'slate',
    label: 'Slate',
    description: 'Cool architectural grey (Bound UI default).',
    hue: 250,
    chromaScale: 1,
    lightCanvasL: 1,
    lightSubtleL: 0.974,
    lightElevatedL: 1,
    lightInsetL: 0.948,
    swatchHex: '#64748b',
    shadowSmLight: '0px 1px 2px 0px oklch(0.2 0.012 250 / 0.08)',
    shadowPopoverLight: '0px 8px 24px -4px oklch(0.2 0.012 250 / 0.14)',
    shadowSmDark: '0px 1px 2px 0px oklch(0 0 0 / 0.35)',
    shadowPopoverDark: '0px 10px 28px -4px oklch(0 0 0 / 0.55)',
  },
  {
    id: 'neutral',
    label: 'Neutral',
    description: 'Pure achromatic ink and paper with flat elevation.',
    hue: 0,
    chromaScale: 0,
    lightCanvasL: 1,
    lightSubtleL: 0.975,
    lightElevatedL: 1,
    lightInsetL: 0.948,
    swatchHex: '#737373',
    shadowSmLight: 'none',
    shadowPopoverLight: '0px 4px 12px 0px oklch(0.15 0 0 / 0.08)',
    shadowSmDark: 'none',
    shadowPopoverDark: '0px 4px 12px 0px oklch(0 0 0 / 0.45)',
  },
  {
    id: 'stone',
    label: 'Stone',
    description: 'Warm alabaster canvas and soft ivory cards.',
    hue: 80,
    chromaScale: 0.85,
    lightCanvasL: 0.978,
    lightSubtleL: 0.958,
    lightElevatedL: 0.996,
    lightInsetL: 0.935,
    swatchHex: '#8c8376',
    shadowSmLight: '0px 1px 2px 0px oklch(0.22 0.012 80 / 0.07)',
    shadowPopoverLight: '0px 8px 24px -4px oklch(0.22 0.012 80 / 0.14)',
    shadowSmDark: '0px 1px 2px 0px oklch(0 0 0 / 0.38)',
    shadowPopoverDark: '0px 10px 28px -4px oklch(0 0 0 / 0.58)',
  },
  {
    id: 'putty',
    label: 'Putty',
    description: 'Industrial warm-grey ground with raised crisp cards.',
    hue: 85,
    chromaScale: 1.15,
    lightCanvasL: 0.955,
    lightSubtleL: 0.938,
    lightElevatedL: 0.995,
    lightInsetL: 0.922,
    swatchHex: '#948e82',
    shadowSmLight: '0px 1px 2px 0px oklch(0.2 0.01 85 / 0.08)',
    shadowPopoverLight: '0px 10px 28px -4px oklch(0.2 0.01 85 / 0.16)',
    shadowSmDark: '0px 1px 2px 0px oklch(0 0 0 / 0.4)',
    shadowPopoverDark: '0px 10px 28px -4px oklch(0 0 0 / 0.6)',
  },
  {
    id: 'ice',
    label: 'Ice',
    description: 'Cool pale-blue canvas with crisp white cards.',
    hue: 255,
    chromaScale: 1.25,
    lightCanvasL: 0.968,
    lightSubtleL: 0.952,
    lightElevatedL: 1,
    lightInsetL: 0.935,
    swatchHex: '#6c85a6',
    shadowSmLight: '0px 1px 3px 0px oklch(0.22 0.02 255 / 0.07)',
    shadowPopoverLight: '0px 12px 32px -6px oklch(0.22 0.02 255 / 0.14)',
    shadowSmDark: '0px 1px 2px 0px oklch(0 0 0 / 0.38)',
    shadowPopoverDark: '0px 12px 32px -6px oklch(0 0 0 / 0.58)',
  },
  {
    id: 'sage',
    label: 'Sage',
    description: 'Desaturated mineral-green mist and calm dark moss.',
    hue: 155,
    chromaScale: 1.1,
    lightCanvasL: 0.968,
    lightSubtleL: 0.952,
    lightElevatedL: 0.996,
    lightInsetL: 0.935,
    swatchHex: '#6f8779',
    shadowSmLight: '0px 1px 3px 0px oklch(0.22 0.016 155 / 0.07)',
    shadowPopoverLight: '0px 12px 32px -6px oklch(0.22 0.016 155 / 0.14)',
    shadowSmDark: '0px 1px 2px 0px oklch(0 0 0 / 0.38)',
    shadowPopoverDark: '0px 12px 32px -6px oklch(0 0 0 / 0.58)',
  },
];

export function getNeutralBase(id: NeutralBaseId): NeutralBaseMeta {
  return NEUTRAL_BASES.find((b) => b.id === id) ?? NEUTRAL_BASES[0]!;
}

/**
 * Solves a neutral color at lightness `l` adjusted until it satisfies every WCAG contrast check
 * against `surfaces`, searching darker (light themes) or lighter (dark themes).
 */
function ensureContrastL(
  baseL: number,
  c: number,
  h: number,
  direction: 'darker' | 'lighter',
  against: readonly OklchColor[],
  minRatio: number,
): OklchColor {
  const target = minRatio + CONTRAST_MARGIN;
  let l = baseL;
  const step = direction === 'darker' ? -0.005 : 0.005;
  for (let i = 0; i < 180; i += 1) {
    const candidate = gamutColor(l, c, h);
    if (against.every((bg) => contrastRatioFromOklch(candidate, bg) >= target)) {
      return candidate;
    }
    l = round3(l + step);
    if (l <= 0.05 || l >= 0.99) return gamutColor(direction === 'darker' ? 0.05 : 0.99, c, h);
  }
  return gamutColor(direction === 'darker' ? 0.05 : 0.99, c, h);
}

/**
 * Generates all 16 surface, ink, border, secondary action, and shadow tokens for one neutral base
 * and one ThemeMode, guaranteeing WCAG AA (standard) or AAA (high contrast) floors and safe dark
 * APCA display levels (<= Lc 90).
 */
export function buildNeutralSurfaces(id: NeutralBaseId, theme: ThemeMode): NeutralSurfaceTokens {
  const meta = getNeutralBase(id);
  const h = meta.hue;
  const cs = meta.chromaScale;
  const c = (base: number) => round3(base * cs);

  const isHc = theme === 'light-contrast' || theme === 'dark-contrast';
  const floors = isHc ? WCAG_CONTRAST_FLOORS.high : WCAG_CONTRAST_FLOORS.standard;

  let canvas: OklchColor;
  let subtle: OklchColor;
  let elevated: OklchColor;
  let inset: OklchColor;
  let textPrimary: OklchColor;
  let textSecondary: OklchColor;
  let textMuted: OklchColor;
  let borderSubtle: OklchColor;
  let borderDefault: OklchColor;
  let borderStrong: OklchColor;
  let secondaryBg: OklchColor;
  let secondaryHover: OklchColor;
  let secondaryFg: OklchColor;
  let ghostHoverCss: string;
  let shadowSm: string;
  let shadowPopover: string;

  if (theme === 'light') {
    canvas = gamutColor(meta.lightCanvasL, meta.lightCanvasL >= 0.999 ? 0 : c(0.008), h);
    subtle = gamutColor(meta.lightSubtleL, c(0.006), h);
    elevated = gamutColor(meta.lightElevatedL, meta.lightElevatedL >= 0.999 ? 0 : c(0.004), h);
    inset = gamutColor(meta.lightInsetL, c(0.008), h);
    const allSurfaces = [canvas, subtle, elevated, inset];
    const readingSurfaces = [canvas, subtle, elevated];

    textPrimary = ensureContrastL(0.21, c(0.012), h, 'darker', allSurfaces, 10);
    textSecondary = ensureContrastL(0.39, c(0.012), h, 'darker', allSurfaces, 6.5);
    textMuted = ensureContrastL(0.49, c(0.012), h, 'darker', allSurfaces, floors.text);
    borderSubtle = gamutColor(0.87, c(0.01), h);
    borderDefault = ensureContrastL(0.58, c(0.012), h, 'darker', readingSurfaces, floors.ui);
    borderStrong = ensureContrastL(0.45, c(0.012), h, 'darker', allSurfaces, floors.ui + 1.2);
    secondaryBg = elevated;
    secondaryHover = subtle;
    secondaryFg = textPrimary;
    ghostHoverCss = `oklch(${round3(textPrimary.l)} ${round3(textPrimary.c)} ${textPrimary.h} / 0.06)`;
    shadowSm = meta.shadowSmLight;
    shadowPopover = meta.shadowPopoverLight;
  } else if (theme === 'dark') {
    canvas = gamutColor(0.17, c(0.01), h);
    subtle = gamutColor(0.2, c(0.011), h);
    elevated = gamutColor(0.235, c(0.012), h);
    inset = gamutColor(0.145, c(0.009), h);
    const allSurfaces = [canvas, subtle, elevated, inset];
    const readingSurfaces = [canvas, subtle, elevated];

    // Keep dark text.primary at L=0.90 so APCA Lc on dark surfaces stays <= 90 (prevents halation).
    textPrimary = gamutColor(0.9, c(0.008), h);
    textSecondary = ensureContrastL(0.78, c(0.01), h, 'lighter', allSurfaces, 6.5);
    textMuted = ensureContrastL(0.69, c(0.01), h, 'lighter', allSurfaces, floors.text);
    borderSubtle = gamutColor(0.31, c(0.012), h);
    borderDefault = ensureContrastL(0.57, c(0.012), h, 'lighter', readingSurfaces, floors.ui);
    borderStrong = ensureContrastL(0.66, c(0.012), h, 'lighter', allSurfaces, floors.ui + 1.2);
    secondaryBg = elevated;
    secondaryHover = gamutColor(0.285, c(0.013), h);
    secondaryFg = textPrimary;
    ghostHoverCss = `oklch(${round3(textPrimary.l)} ${round3(textPrimary.c)} ${textPrimary.h} / 0.08)`;
    shadowSm = meta.shadowSmDark;
    shadowPopover = meta.shadowPopoverDark;
  } else if (theme === 'light-contrast') {
    canvas = WHITE;
    subtle = gamutColor(0.96, c(0.004), h);
    elevated = WHITE;
    inset = gamutColor(0.94, c(0.005), h);
    const allSurfaces = [canvas, subtle, elevated, inset];
    const readingSurfaces = [canvas, subtle, elevated];

    textPrimary = gamutColor(0.12, c(0.006), h);
    textSecondary = ensureContrastL(0.28, c(0.008), h, 'darker', allSurfaces, floors.text + 1);
    textMuted = ensureContrastL(0.36, c(0.008), h, 'darker', allSurfaces, floors.text);
    borderSubtle = gamutColor(0.7, c(0.008), h);
    borderDefault = ensureContrastL(0.45, c(0.008), h, 'darker', readingSurfaces, floors.ui);
    borderStrong = ensureContrastL(0.28, c(0.008), h, 'darker', allSurfaces, floors.ui + 2);
    secondaryBg = WHITE;
    secondaryHover = subtle;
    secondaryFg = textPrimary;
    ghostHoverCss = `oklch(0.12 ${c(0.006)} ${h} / 0.09)`;
    shadowSm = 'none';
    shadowPopover = '0px 4px 16px 0px oklch(0.12 0.006 250 / 0.2)';
  } else {
    canvas = gamutColor(0.11, c(0.006), h);
    subtle = gamutColor(0.15, c(0.007), h);
    elevated = gamutColor(0.18, c(0.008), h);
    inset = gamutColor(0.08, c(0.005), h);
    const allSurfaces = [canvas, subtle, elevated, inset];
    const readingSurfaces = [canvas, subtle, elevated];

    textPrimary = gamutColor(0.93, c(0.004), h);
    textSecondary = ensureContrastL(0.84, c(0.006), h, 'lighter', allSurfaces, floors.text + 1);
    textMuted = ensureContrastL(0.76, c(0.006), h, 'lighter', allSurfaces, floors.text);
    borderSubtle = gamutColor(0.45, c(0.008), h);
    borderDefault = ensureContrastL(0.68, c(0.008), h, 'lighter', readingSurfaces, floors.ui);
    borderStrong = ensureContrastL(0.8, c(0.008), h, 'lighter', allSurfaces, floors.ui + 2);
    secondaryBg = elevated;
    secondaryHover = gamutColor(0.24, c(0.009), h);
    secondaryFg = textPrimary;
    ghostHoverCss = `oklch(0.93 ${c(0.004)} ${h} / 0.12)`;
    shadowSm = 'none';
    shadowPopover = '0px 6px 20px 0px oklch(0 0 0 / 0.72)';
  }

  const cssVars: Record<string, string> = {
    '--bound-surface-canvas': formatOklch(canvas),
    '--bound-surface-subtle': formatOklch(subtle),
    '--bound-surface-elevated': formatOklch(elevated),
    '--bound-surface-inset': formatOklch(inset),
    '--bound-text-primary': formatOklch(textPrimary),
    '--bound-text-secondary': formatOklch(textSecondary),
    '--bound-text-muted': formatOklch(textMuted),
    '--bound-border-subtle': formatOklch(borderSubtle),
    '--bound-border-default': formatOklch(borderDefault),
    '--bound-border-strong': formatOklch(borderStrong),
    '--bound-action-secondary-bg': formatOklch(secondaryBg),
    '--bound-action-secondary-hover': formatOklch(secondaryHover),
    '--bound-action-secondary-fg': formatOklch(secondaryFg),
    '--bound-action-ghost-hover': ghostHoverCss,
    '--bound-shadow-sm': shadowSm,
    '--bound-shadow-popover': shadowPopover,
  };

  return {
    canvas,
    subtle,
    elevated,
    inset,
    textPrimary,
    textSecondary,
    textMuted,
    borderSubtle,
    borderDefault,
    borderStrong,
    secondaryBg,
    secondaryHover,
    secondaryFg,
    ghostHoverCss,
    shadowSm,
    shadowPopover,
    cssVars,
  };
}
