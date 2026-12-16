import type { ThemeMode } from '@boundui/tokens';
import {
  BRAND_ACCENT_TOKEN_SPECS,
  BRAND_THEME_FILES,
  BRAND_TOKEN_NAMES,
  WCAG_CONTRAST_FLOORS,
  type BrandTokenName,
} from '@boundui/tokens/brand-accent';
import { THEME_MODES } from '@boundui/contracts/literals';
import { MANIFEST, resolveTokenValue } from '../../lib/tokens';
import {
  contrastRatioFromOklch,
  formatOklch,
  gamutColor,
  isInSrgbGamut,
  normalizeHue,
  oklchToHex,
  parseOklchString,
  round3,
  truncate2,
  type OklchColor,
} from './oklch-math';

export { BRAND_TOKEN_NAMES, type BrandTokenName } from '@boundui/tokens/brand-accent';
export {
  clampChromaToSrgb,
  contrastRatio,
  contrastRatioFromOklch,
  formatOklch,
  isInSrgbGamut,
  normalizeHue,
  oklchToHex,
  oklchToLinearSrgb,
  parseOklchString,
  relativeLuminanceFromHex,
  relativeLuminanceFromOklch,
  type OklchColor,
} from './oklch-math';

export interface BrandPreset {
  readonly id: string;
  readonly label: string;
  readonly hue: number;
  readonly chroma: number;
}

export const HUE_RANGE = { min: 0, max: 360, step: 1 } as const;
export const CHROMA_RANGE = { min: 0.04, max: 0.22, step: 0.002 } as const;

export const BRAND_HUE_MIN = HUE_RANGE.min;
export const BRAND_HUE_MAX = HUE_RANGE.max;
export const BRAND_CHROMA_MIN = CHROMA_RANGE.min;
export const BRAND_CHROMA_MAX = CHROMA_RANGE.max;

/** Starter brand presets; Teal matches packages/tokens/src/protected/semantic.light.tokens.json. */
export const BRAND_PRESETS: readonly BrandPreset[] = [
  { id: 'teal', label: 'Teal (Bound default)', hue: 224, chroma: 0.078 },
  { id: 'indigo', label: 'Indigo', hue: 262, chroma: 0.16 },
  { id: 'emerald', label: 'Emerald', hue: 155, chroma: 0.13 },
  { id: 'terracotta', label: 'Terracotta', hue: 38, chroma: 0.15 },
  { id: 'plum', label: 'Plum', hue: 315, chroma: 0.15 },
  { id: 'cobalt', label: 'Cobalt', hue: 240, chroma: 0.16 },
];

export const DEFAULT_BRAND_PRESET: BrandPreset = BRAND_PRESETS[0]!;

export const PREVIEW_ALIAS_TOKEN_NAMES = [
  '--bound-comp-progress-fill-bg',
  '--bound-comp-slider-range-bg',
] as const;

export type BrandContrastGrade = 'AAA' | 'AA' | 'UI 3:1' | 'Fail';

export interface SolvedThemeBrand {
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

export interface SolvedBrandPalette {
  readonly hue: number;
  readonly chroma: number;
  readonly themes: Readonly<Record<ThemeMode, SolvedThemeBrand>>;
}

type ContrastCheck = readonly [against: OklchColor, minRatio: number];

interface ThemeSurfaces {
  readonly canvas: OklchColor;
  readonly subtle: OklchColor;
  readonly elevated: OklchColor;
  readonly inset: OklchColor;
  readonly reading: readonly [OklchColor, OklchColor, OklchColor];
  readonly all: readonly [OklchColor, OklchColor, OklchColor, OklchColor];
}

// Preserves deep AAA ink contrast in Light High Contrast without sRGB gamut clipping.
const LIGHT_HC_CHROMA_CAP = 0.14;
// Guards against float rounding at exact WCAG contrast thresholds.
const CONTRAST_MARGIN = 0.08;
// Cool off-black ink matching neutral-950 for dark high-contrast buttons and selections.
const DARK_HC_INK: OklchColor = { l: 0.08, c: 0.005, h: 250 };

const MANIFEST_BY_NAME = new Map(MANIFEST.tokens.map((entry) => [entry.name as string, entry]));

function manifestOklch(name: string, theme: ThemeMode): OklchColor {
  const entry = MANIFEST_BY_NAME.get(name);
  if (!entry) throw new Error(`Missing token ${name} in tokens.manifest.json`);
  const resolved = resolveTokenValue(entry, theme).resolved;
  const parsed = parseOklchString(resolved);
  if (!parsed) throw new Error(`Expected OKLCH value for ${name} in ${theme}, got ${resolved}`);
  return parsed;
}

/** Neutral surfaces derived directly from tokens.manifest.json so forks stay in sync. */
const THEME_SURFACES: Readonly<Record<ThemeMode, ThemeSurfaces>> = Object.fromEntries(
  THEME_MODES.map((theme) => {
    const canvas = manifestOklch('--bound-surface-canvas', theme);
    const subtle = manifestOklch('--bound-surface-subtle', theme);
    const elevated = manifestOklch('--bound-surface-elevated', theme);
    const inset = manifestOklch('--bound-surface-inset', theme);
    return [
      theme,
      {
        canvas,
        subtle,
        elevated,
        inset,
        reading: [canvas, subtle, elevated] as const,
        all: [canvas, subtle, elevated, inset] as const,
      },
    ];
  }),
) as Record<ThemeMode, ThemeSurfaces>;

const SHIPPED_BRAND_TOKENS: Readonly<
  Record<ThemeMode, Readonly<Record<BrandTokenName, OklchColor>>>
> = Object.fromEntries(
  THEME_MODES.map((theme) => [
    theme,
    Object.fromEntries(
      BRAND_TOKEN_NAMES.map((name) => [name, manifestOklch(name, theme)]),
    ) as Record<BrandTokenName, OklchColor>,
  ]),
) as Record<ThemeMode, Record<BrandTokenName, OklchColor>>;

function gradeFromRatio(ratio: number): BrandContrastGrade {
  if (ratio >= WCAG_CONTRAST_FLOORS.high.text) return 'AAA';
  if (ratio >= WCAG_CONTRAST_FLOORS.standard.text) return 'AA';
  return ratio >= WCAG_CONTRAST_FLOORS.standard.ui ? 'UI 3:1' : 'Fail';
}

/** Standard sRGB gradient stops around the 360 degree OKLCH hue circle at L=0.62, C=0.13. */
export const HUE_SPECTRUM_GRADIENT: string = (() => {
  const stops: string[] = [];
  for (let deg = 0; deg <= 360; deg += 15) {
    stops.push(oklchToHex(gamutColor(0.62, 0.13, deg % 360)));
  }
  return `linear-gradient(to right, ${stops.join(', ')})`;
})();

/** Steps lightness away from the theme surface until every contrast check passes in sRGB. */
function solveL(
  startL: number,
  chroma: number,
  hue: number,
  isDark: boolean,
  ...checks: readonly ContrastCheck[]
): OklchColor {
  const step = isDark ? 0.005 : -0.005;
  const limit = isDark ? 0.98 : 0.04;
  for (let l = round3(startL); ; l = round3(l + step)) {
    const candidate = gamutColor(l, chroma, hue);
    if (checks.every(([bg, min]) => contrastRatioFromOklch(candidate, bg) >= min)) return candidate;
    if ((!isDark && l + step < limit) || (isDark && l + step > limit)) {
      return gamutColor(limit, chroma, hue);
    }
  }
}

function solveSelectionFg(selectionBg: OklchColor, theme: ThemeMode, textT: number): OklchColor {
  const preferred = SHIPPED_BRAND_TOKENS[theme]['--bound-selection-fg'];
  if (contrastRatioFromOklch(preferred, selectionBg) >= textT) return preferred;
  const lightInk: OklchColor = { l: 1, c: 0, h: 0 };
  return contrastRatioFromOklch(DARK_HC_INK, selectionBg) >=
    contrastRatioFromOklch(lightInk, selectionBg)
    ? DARK_HC_INK
    : lightInk;
}

function solveThemeTokens(
  theme: ThemeMode,
  hue: number,
  chroma: number,
  surfaces: ThemeSurfaces,
): Readonly<Record<BrandTokenName, OklchColor>> {
  const isDark = theme.startsWith('dark');
  const hc = theme.endsWith('contrast');
  const floors = hc ? WCAG_CONTRAST_FLOORS.high : WCAG_CONTRAST_FLOORS.standard;
  const textT = floors.text + CONTRAST_MARGIN;
  const uiT = floors.ui + CONTRAST_MARGIN;
  const pick = (l: number, c: number, ...checks: ContrastCheck[]) =>
    solveL(l, c, hue, isDark, ...checks);

  if (!isDark) {
    const fg: OklchColor = { l: 1, c: 0, h: 0 };
    const cMain = hc ? Math.min(chroma, LIGHT_HC_CHROMA_CAP) : chroma;
    const bg = pick(
      hc ? 0.29 : 0.442,
      cMain,
      [fg, textT],
      ...surfaces.reading.map((s): ContrastCheck => [s, textT]),
      [surfaces.inset, uiT],
    );
    const selBg = gamutColor(
      hc ? 0.9 : 0.95,
      Math.min(hc ? 0.04 : 0.028, chroma * (hc ? 0.45 : 0.28)),
      hue,
    );
    const selectionBg = hc ? bg : gamutColor(0.88, Math.min(chroma, 0.055), hue);
    const selectionFg = hc ? fg : solveSelectionFg(selectionBg, theme, textT);
    return {
      '--bound-action-primary-bg': bg,
      '--bound-action-primary-fg': fg,
      '--bound-action-primary-hover': pick(bg.l - (hc ? 0.06 : 0.052), cMain * 0.9, [fg, textT]),
      '--bound-action-primary-active': pick(bg.l - (hc ? 0.11 : 0.102), cMain * 0.78, [fg, textT]),
      '--bound-text-link': bg,
      '--bound-text-link-hover': pick(
        bg.l - 0.072,
        cMain * 0.82,
        [surfaces.canvas, textT],
        [surfaces.subtle, textT],
      ),
      '--bound-focus-ring': bg,
      '--bound-selected-bg': selBg,
      '--bound-selected-fg': pick(hc ? 0.21 : 0.36, chroma * 0.78, [selBg, textT]),
      '--bound-selected-border': bg,
      '--bound-selection-bg': selectionBg,
      '--bound-selection-fg': selectionFg,
    };
  }

  const fg: OklchColor = hc ? DARK_HC_INK : gamutColor(0.16, 0.015, hue);
  const startL = hc ? 0.84 : 0.76;
  const active = pick(startL - 0.05, chroma, [fg, textT], [surfaces.canvas, uiT]);
  const bg = pick(
    Math.max(startL, active.l + 0.05),
    chroma,
    [fg, textT],
    ...surfaces.all.map((s): ContrastCheck => [s, uiT]),
  );
  const link = pick(
    hc ? 0.86 : 0.8,
    chroma,
    ...surfaces.reading.map((s): ContrastCheck => [s, textT]),
  );
  const selBg = gamutColor(hc ? 0.25 : 0.3, Math.min(hc ? 0.045 : 0.055, chroma * 0.52), hue);
  const selectionBg = hc ? bg : gamutColor(0.42, Math.min(chroma, 0.075), hue);
  const selectionFg = hc ? fg : solveSelectionFg(selectionBg, theme, textT);
  return {
    '--bound-action-primary-bg': bg,
    '--bound-action-primary-fg': fg,
    '--bound-action-primary-hover': pick(bg.l + 0.05, chroma * 0.92, [fg, textT]),
    '--bound-action-primary-active': active,
    '--bound-text-link': link,
    '--bound-text-link-hover': pick(
      link.l + 0.06,
      chroma * 0.82,
      [surfaces.canvas, textT],
      [surfaces.subtle, textT],
    ),
    '--bound-focus-ring': pick(
      hc ? 0.88 : 0.8,
      chroma,
      ...surfaces.all.map((s): ContrastCheck => [s, uiT]),
    ),
    '--bound-selected-bg': selBg,
    '--bound-selected-fg': pick(hc ? 0.95 : 0.86, chroma * (hc ? 0.5 : 0.85), [selBg, textT]),
    '--bound-selected-border': bg,
    '--bound-selection-bg': selectionBg,
    '--bound-selection-fg': selectionFg,
  };
}

function solveThemeBrand(
  theme: ThemeMode,
  hue: number,
  chroma: number,
  isDefault: boolean,
): SolvedThemeBrand {
  const floors = theme.endsWith('contrast')
    ? WCAG_CONTRAST_FLOORS.high
    : WCAG_CONTRAST_FLOORS.standard;
  const textFloor = floors.text;
  const uiFloor = floors.ui;
  const surfaces = THEME_SURFACES[theme];
  const tokens = isDefault
    ? SHIPPED_BRAND_TOKENS[theme]
    : solveThemeTokens(theme, hue, chroma, surfaces);
  const cssVars = Object.fromEntries(
    BRAND_TOKEN_NAMES.map((name) => [name, formatOklch(tokens[name])]),
  ) as Record<BrandTokenName, string>;

  const primaryBg = tokens['--bound-action-primary-bg'];
  const primaryFg = tokens['--bound-action-primary-fg'];
  const link = tokens['--bound-text-link'];
  const linkHover = tokens['--bound-text-link-hover'];
  const ring = tokens['--bound-focus-ring'];

  const primaryRaw = contrastRatioFromOklch(primaryFg, primaryBg);
  const linkRaw = contrastRatioFromOklch(link, surfaces.canvas);
  const focusRaw = contrastRatioFromOklch(ring, surfaces.canvas);
  const selectedRaw = contrastRatioFromOklch(
    tokens['--bound-selected-fg'],
    tokens['--bound-selected-bg'],
  );
  const selectionRaw = contrastRatioFromOklch(
    tokens['--bound-selection-fg'],
    tokens['--bound-selection-bg'],
  );

  const allPass =
    BRAND_TOKEN_NAMES.every((name) =>
      isInSrgbGamut(tokens[name].l, tokens[name].c, tokens[name].h),
    ) &&
    primaryRaw >= textFloor &&
    contrastRatioFromOklch(primaryFg, tokens['--bound-action-primary-hover']) >= textFloor &&
    contrastRatioFromOklch(primaryFg, tokens['--bound-action-primary-active']) >= textFloor &&
    surfaces.reading.every((surface) => contrastRatioFromOklch(link, surface) >= textFloor) &&
    contrastRatioFromOklch(linkHover, surfaces.canvas) >= textFloor &&
    contrastRatioFromOklch(linkHover, surfaces.subtle) >= textFloor &&
    surfaces.all.every((surface) => contrastRatioFromOklch(ring, surface) >= uiFloor) &&
    surfaces.all.every((surface) => contrastRatioFromOklch(primaryBg, surface) >= uiFloor) &&
    contrastRatioFromOklch(tokens['--bound-selected-border'], surfaces.canvas) >= uiFloor &&
    selectedRaw >= textFloor &&
    selectionRaw >= textFloor;

  const targetChroma =
    theme === 'light-contrast' ? Math.min(round3(chroma), LIGHT_HC_CHROMA_CAP) : round3(chroma);
  const cappedForContrast =
    !isDefault && theme === 'light-contrast' && round3(chroma) > LIGHT_HC_CHROMA_CAP + 0.0005;
  const gamutClamped = !isDefault && primaryBg.c < targetChroma - 0.0005;

  const primaryContrast = truncate2(primaryRaw);
  const linkContrast = truncate2(linkRaw);
  return {
    theme,
    cssVars,
    tokens,
    primaryBgHex: oklchToHex(primaryBg),
    primaryFgHex: oklchToHex(primaryFg),
    linkHex: oklchToHex(link),
    canvasHex: oklchToHex(surfaces.canvas),
    primaryContrast,
    primaryGrade: gradeFromRatio(primaryContrast),
    linkContrast,
    linkGrade: gradeFromRatio(linkContrast),
    focusContrast: truncate2(focusRaw),
    selectedContrast: truncate2(selectedRaw),
    selectionContrast: truncate2(selectionRaw),
    allPass,
    clampedPrimaryChroma: primaryBg.c,
    cappedForContrast,
    gamutClamped,
    wasChromaClamped: cappedForContrast || gamutClamped,
  };
}

/** Solves compliant sRGB-clamped OKLCH brand accent tokens across all four Bound UI themes. */
export function solveBrandAccent(hue: number, chroma: number): SolvedBrandPalette {
  const safeHue = normalizeHue(hue);
  const safeChroma = round3(Math.min(0.4, Math.max(0, chroma)));
  const isDefault =
    safeHue === DEFAULT_BRAND_PRESET.hue &&
    Math.abs(safeChroma - DEFAULT_BRAND_PRESET.chroma) < 0.0005;
  const themes = Object.fromEntries(
    THEME_MODES.map((mode) => [mode, solveThemeBrand(mode, safeHue, safeChroma, isDefault)]),
  ) as Record<ThemeMode, SolvedThemeBrand>;
  return { hue: safeHue, chroma: safeChroma, themes };
}

const dtcgNode = (tokens: Readonly<Record<BrandTokenName, OklchColor>>, name: BrandTokenName) => {
  const color = tokens[name];
  return {
    $type: 'color',
    $value: {
      colorSpace: 'oklch',
      components: [round3(color.l), round3(color.c), color.h],
      alpha: 1,
    },
    $description: MANIFEST_BY_NAME.get(name)?.description ?? '',
    $extensions: { 'bound.tier': 'protected' },
  };
};

function buildThemeExportTree(
  tokens: Readonly<Record<BrandTokenName, OklchColor>>,
): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  for (const spec of BRAND_ACCENT_TOKEN_SPECS) {
    let cursor = root;
    for (let i = 0; i < spec.path.length - 1; i += 1) {
      const segment = spec.path[i]!;
      const next = cursor[segment];
      if (typeof next === 'object' && next !== null && !Array.isArray(next)) {
        cursor = next as Record<string, unknown>;
      } else {
        const branch: Record<string, unknown> = {};
        cursor[segment] = branch;
        cursor = branch;
      }
    }
    cursor[spec.path[spec.path.length - 1]!] = dtcgNode(tokens, spec.name);
  }
  return root;
}

/** Builds formatted W3C DTCG JSON snippets for packages/tokens/src/protected/semantic.*.tokens.json. */
export function buildBrandTokensExport(hue: number, chroma: number): string {
  const solved = solveBrandAccent(hue, chroma);
  const files = Object.fromEntries(
    THEME_MODES.map((mode) => [
      BRAND_THEME_FILES[mode],
      buildThemeExportTree(solved.themes[mode].tokens),
    ]),
  );
  const description = `Bound UI OKLCH brand accent export (hue ${solved.hue}, chroma ${solved.chroma.toFixed(3)}). Apply with "node scripts/apply-brand-accent.mjs brand-accent.json" and rebuild with "ALLOW_PROTECTED_TOKEN_EDIT=1 npm run build:packages" (PowerShell: "$env:ALLOW_PROTECTED_TOKEN_EDIT = '1'; npm run build:packages").`;
  return `${JSON.stringify({ $description: description, files }, null, 2)}\n`;
}
