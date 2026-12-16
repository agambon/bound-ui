import { WCAG_CONTRAST_FLOORS, type BrandTokenName } from './brand-accent.js';
import type { ThemeMode } from './index.js';
import {
  contrastRatioFromOklch,
  formatOklch,
  gamutColor,
  isInSrgbGamut,
  normalizeHue,
  oklchToHex,
  round3,
  truncate2,
  type OklchColor,
} from './oklch-math.js';
import type { NeutralSurfaceTokens } from './theme-neutrals.js';

export type AccentRecipe =
  | { readonly mode: 'color'; readonly hue: number; readonly chroma: number }
  | { readonly mode: 'mono' };

export type BrandContrastGrade = 'AAA' | 'AA' | 'UI 3:1' | 'Fail';

export interface SolvedThemeAccent {
  readonly theme: ThemeMode;
  readonly cssVars: Readonly<Record<BrandTokenName, string>>;
  readonly tokens: Readonly<Record<BrandTokenName, OklchColor>>;
  readonly primaryBgHex: string;
  readonly primaryFgHex: string;
  readonly linkHex: string;
  readonly canvasHex: string;
  readonly primaryContrast: number;
  readonly primaryGrade: BrandContrastGrade;
  readonly linkContrast: number;
  readonly linkGrade: BrandContrastGrade;
  readonly focusContrast: number;
  readonly selectedContrast: number;
  readonly selectionContrast: number;
  readonly allPass: boolean;
  readonly clampedPrimaryChroma: number;
  readonly cappedForContrast: boolean;
  readonly gamutClamped: boolean;
  readonly wasChromaClamped: boolean;
}

const WHITE: OklchColor = { l: 1, c: 0, h: 0 };
const DARK_INK: OklchColor = { l: 0.14, c: 0.006, h: 250 };
const DARK_HC_INK: OklchColor = { l: 0.08, c: 0.005, h: 250 };
const CONTRAST_MARGIN = 0.08;
const LIGHT_HC_CHROMA_CAP = 0.14;

type ContrastCheck = readonly [against: OklchColor, minRatio: number];

function passesAll(color: OklchColor, checks: readonly ContrastCheck[]): boolean {
  return checks.every(([bg, min]) => contrastRatioFromOklch(color, bg) >= min + CONTRAST_MARGIN);
}

function searchLightnessAtChroma(
  minL: number,
  maxL: number,
  preferredL: number,
  chroma: number,
  hue: number,
  checks: readonly ContrastCheck[],
): OklchColor | undefined {
  let best: OklchColor | undefined;
  let bestDist = Infinity;
  const start = Math.round(minL * 1000);
  const end = Math.round(maxL * 1000);
  for (let li = start; li <= end; li += 2) {
    const l = li / 1000;
    const candidate = gamutColor(l, chroma, hue);
    if (!passesAll(candidate, checks)) continue;
    const dist = Math.abs(l - preferredL);
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best;
}

function solveColorForChecks(
  minL: number,
  maxL: number,
  preferredL: number,
  requestedChroma: number,
  hue: number,
  checks: readonly ContrastCheck[],
): { readonly color: OklchColor; readonly cappedForContrast: boolean } {
  const full = searchLightnessAtChroma(minL, maxL, preferredL, requestedChroma, hue, checks);
  if (full) return { color: full, cappedForContrast: false };

  let lo = 0;
  let hi = requestedChroma;
  let best = searchLightnessAtChroma(minL, maxL, preferredL, 0, hue, checks);
  for (let i = 0; i < 16; i += 1) {
    const mid = round3((lo + hi) / 2);
    const attempt = searchLightnessAtChroma(minL, maxL, preferredL, mid, hue, checks);
    if (attempt) {
      best = attempt;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  if (!best) {
    best = gamutColor(preferredL < 0.5 ? minL : maxL, 0, 0);
  }
  return { color: best, cappedForContrast: true };
}

function gradeFor(ratio: number): BrandContrastGrade {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'UI 3:1';
  return 'Fail';
}

/**
 * Solves all 12 brand accent tokens (`BRAND_ACCENT_TOKEN_SPECS`) for one theme against the active
 * neutral surface palette, guaranteeing WCAG AA/AAA compliance and sRGB gamut safety.
 * Supports both continuous OKLCH hues and achromatic monochrome CTA mode (`mode: 'mono'`).
 */
export function solveAccentForTheme(
  surfaces: NeutralSurfaceTokens,
  accent: AccentRecipe,
  theme: ThemeMode,
): SolvedThemeAccent {
  const isDark = theme === 'dark' || theme === 'dark-contrast';
  const isHc = theme === 'light-contrast' || theme === 'dark-contrast';
  const floors = isHc ? WCAG_CONTRAST_FLOORS.high : WCAG_CONTRAST_FLOORS.standard;

  const reading = [surfaces.canvas, surfaces.subtle, surfaces.elevated];
  const allSurfaces = [surfaces.canvas, surfaces.subtle, surfaces.elevated, surfaces.inset];

  const isMono = accent.mode === 'mono';
  const hue = isMono ? 0 : normalizeHue(accent.hue);
  const requestedChroma = isMono ? 0 : accent.chroma;
  const effectiveChroma =
    isHc && !isDark ? Math.min(requestedChroma, LIGHT_HC_CHROMA_CAP) : requestedChroma;

  // Dark themes pair luminous accent fills with dark ink (high WCAG and APCA Lc); light themes
  // pair deeper accent fills with white ink so both APCA Lc >= 45 and >= 3:1 UI contrast hold
  // against every surface (canvas, subtle, elevated, and inset slider/progress tracks).
  const darkInk = isHc ? DARK_HC_INK : DARK_INK;

  let primaryFg: OklchColor;
  let primaryBgResult: { readonly color: OklchColor; readonly cappedForContrast: boolean };
  let primaryHover: OklchColor;
  let primaryActive: OklchColor;

  if (isMono) {
    if (!isDark) {
      primaryFg = WHITE;
      const bg = gamutColor(isHc ? 0.1 : 0.18, 0, 0);
      primaryBgResult = { color: bg, cappedForContrast: false };
      primaryHover = gamutColor(isHc ? 0.18 : 0.27, 0, 0);
      primaryActive = gamutColor(isHc ? 0.24 : 0.34, 0, 0);
    } else {
      primaryFg = darkInk;
      const bg = gamutColor(isHc ? 0.94 : 0.89, 0, 0);
      primaryBgResult = { color: bg, cappedForContrast: false };
      primaryHover = gamutColor(isHc ? 0.86 : 0.82, 0, 0);
      primaryActive = gamutColor(isHc ? 0.8 : 0.76, 0, 0);
    }
  } else if (isDark) {
    primaryFg = darkInk;
    const minL = 0.64;
    const maxL = isHc ? 0.94 : 0.9;
    const prefL = isHc ? 0.82 : 0.76;
    primaryBgResult = solveColorForChecks(minL, maxL, prefL, effectiveChroma, hue, [
      [primaryFg, floors.text],
      ...allSurfaces.map((bg): ContrastCheck => [bg, floors.ui]),
    ]);
    primaryHover = solveColorForChecks(
      minL,
      maxL,
      round3(Math.min(maxL, primaryBgResult.color.l + 0.055)),
      effectiveChroma,
      hue,
      [[primaryFg, floors.text]],
    ).color;
    primaryActive = solveColorForChecks(
      minL,
      maxL,
      round3(Math.min(maxL, primaryBgResult.color.l + 0.1)),
      effectiveChroma,
      hue,
      [[primaryFg, floors.text]],
    ).color;
  } else {
    primaryFg = WHITE;
    const minL = 0.22;
    const maxL = isHc ? 0.44 : 0.54;
    const prefL = isHc ? 0.34 : 0.45;
    primaryBgResult = solveColorForChecks(minL, maxL, prefL, effectiveChroma, hue, [
      [primaryFg, floors.text],
      ...allSurfaces.map((bg): ContrastCheck => [bg, floors.ui]),
    ]);
    primaryHover = solveColorForChecks(
      minL,
      maxL,
      round3(Math.max(minL, primaryBgResult.color.l - 0.055)),
      effectiveChroma,
      hue,
      [[primaryFg, floors.text]],
    ).color;
    primaryActive = solveColorForChecks(
      minL,
      maxL,
      round3(Math.max(minL, primaryBgResult.color.l - 0.1)),
      effectiveChroma,
      hue,
      [[primaryFg, floors.text]],
    ).color;
  }

  const linkChecks: ContrastCheck[] = reading.map((bg) => [bg, floors.text]);
  const link = isMono
    ? surfaces.textPrimary
    : solveColorForChecks(
        isDark ? 0.66 : 0.22,
        isDark ? 0.92 : isHc ? 0.42 : 0.54,
        isDark ? (isHc ? 0.84 : 0.76) : isHc ? 0.34 : 0.44,
        effectiveChroma,
        hue,
        linkChecks,
      ).color;

  const linkHover = isMono
    ? surfaces.textSecondary
    : solveColorForChecks(
        isDark ? 0.7 : 0.18,
        isDark ? 0.95 : isHc ? 0.38 : 0.48,
        isDark ? round3(Math.min(0.94, link.l + 0.06)) : round3(Math.max(0.18, link.l - 0.06)),
        effectiveChroma,
        hue,
        [
          [surfaces.canvas, floors.text],
          [surfaces.subtle, floors.text],
        ],
      ).color;

  const focusChecks: ContrastCheck[] = allSurfaces.map((bg) => [bg, floors.focus]);
  const focusRing = isMono
    ? surfaces.borderStrong
    : solveColorForChecks(
        isDark ? 0.62 : 0.25,
        isDark ? 0.92 : isHc ? 0.48 : 0.58,
        isDark ? 0.74 : isHc ? 0.38 : 0.5,
        effectiveChroma,
        hue,
        focusChecks,
      ).color;

  const selectedBg = isMono
    ? gamutColor(isDark ? (isHc ? 0.28 : 0.26) : isHc ? 0.9 : 0.93, 0, 0)
    : gamutColor(
        isDark ? (isHc ? 0.27 : 0.25) : isHc ? 0.92 : 0.945,
        isDark ? Math.min(0.05, effectiveChroma * 0.4) : Math.min(0.032, effectiveChroma * 0.28),
        hue,
      );

  const selectedFg = isMono
    ? surfaces.textPrimary
    : solveColorForChecks(
        isDark ? 0.72 : 0.2,
        isDark ? 0.95 : isHc ? 0.4 : 0.48,
        isDark ? 0.88 : isHc ? 0.28 : 0.36,
        effectiveChroma,
        hue,
        [[selectedBg, floors.text]],
      ).color;

  const selectedBorder = isMono
    ? surfaces.borderStrong
    : solveColorForChecks(
        isDark ? 0.6 : 0.28,
        isDark ? 0.9 : isHc ? 0.48 : 0.58,
        isDark ? 0.72 : isHc ? 0.4 : 0.5,
        effectiveChroma,
        hue,
        [[surfaces.canvas, floors.ui]],
      ).color;

  const selectionBg = isMono
    ? gamutColor(isDark ? 0.86 : 0.2, 0, 0)
    : gamutColor(
        isDark ? (isHc ? 0.36 : 0.33) : isHc ? 0.88 : 0.91,
        isDark ? Math.min(0.09, effectiveChroma * 0.6) : Math.min(0.055, effectiveChroma * 0.42),
        hue,
      );

  const selectionFg = isMono
    ? isDark
      ? DARK_INK
      : WHITE
    : solveColorForChecks(
        isDark ? 0.8 : 0.14,
        isDark ? 0.97 : 0.36,
        isDark ? 0.92 : 0.24,
        Math.min(0.04, effectiveChroma * 0.3),
        hue,
        [[selectionBg, floors.text]],
      ).color;

  const tokens: Record<BrandTokenName, OklchColor> = {
    '--bound-text-link': link,
    '--bound-text-link-hover': linkHover,
    '--bound-action-primary-bg': primaryBgResult.color,
    '--bound-action-primary-hover': primaryHover,
    '--bound-action-primary-active': primaryActive,
    '--bound-action-primary-fg': primaryFg,
    '--bound-selected-bg': selectedBg,
    '--bound-selected-fg': selectedFg,
    '--bound-selected-border': selectedBorder,
    '--bound-selection-bg': selectionBg,
    '--bound-selection-fg': selectionFg,
    '--bound-focus-ring': focusRing,
  };

  const cssVars = Object.fromEntries(
    Object.entries(tokens).map(([k, v]) => [k, formatOklch(v)]),
  ) as Record<BrandTokenName, string>;

  const primaryContrast = truncate2(
    Math.min(
      contrastRatioFromOklch(primaryFg, primaryBgResult.color),
      contrastRatioFromOklch(primaryFg, primaryHover),
      contrastRatioFromOklch(primaryFg, primaryActive),
    ),
  );
  const linkContrast = truncate2(
    Math.min(...reading.map((bg) => contrastRatioFromOklch(link, bg))),
  );
  const focusContrast = truncate2(
    Math.min(...allSurfaces.map((bg) => contrastRatioFromOklch(focusRing, bg))),
  );
  const selectedContrast = truncate2(contrastRatioFromOklch(selectedFg, selectedBg));
  const selectionContrast = truncate2(contrastRatioFromOklch(selectionFg, selectionBg));

  const primaryCanvasUi = contrastRatioFromOklch(primaryBgResult.color, surfaces.canvas);
  const selectedBorderUi = contrastRatioFromOklch(selectedBorder, surfaces.canvas);
  const allPass =
    primaryContrast >= floors.text &&
    primaryCanvasUi >= floors.ui &&
    linkContrast >= floors.text &&
    focusContrast >= floors.focus &&
    selectedContrast >= floors.text &&
    selectedBorderUi >= floors.ui &&
    selectionContrast >= floors.text &&
    Object.values(tokens).every((tok) => isInSrgbGamut(tok.l, tok.c, tok.h));

  const gamutClamped = !isMono && primaryBgResult.color.c + 0.001 < effectiveChroma;
  return {
    theme,
    cssVars,
    tokens,
    primaryBgHex: oklchToHex(primaryBgResult.color),
    primaryFgHex: oklchToHex(primaryFg),
    linkHex: oklchToHex(link),
    canvasHex: oklchToHex(surfaces.canvas),
    primaryContrast,
    primaryGrade: gradeFor(primaryContrast),
    linkContrast,
    linkGrade: gradeFor(linkContrast),
    focusContrast,
    selectedContrast,
    selectionContrast,
    allPass,
    clampedPrimaryChroma: primaryBgResult.color.c,
    cappedForContrast: primaryBgResult.cappedForContrast,
    gamutClamped,
    wasChromaClamped: primaryBgResult.cappedForContrast || gamutClamped,
  };
}
