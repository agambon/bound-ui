import type { LintRuleContext } from './index.js';

/** Perceptual OKLab coordinates used to match hardcoded colors to the closest role token. */
export interface OklabColor {
  readonly l: number;
  readonly a: number;
  readonly b: number;
}

/**
 * Maximum Euclidean OKLab distance that a color autofix may cross. Matches inside this
 * threshold are perceptually near-exact to a semantic token; farther literals stay
 * suggestion-only so distant colors are never silently flattened into the wrong role.
 */
export const MAX_COLOR_AUTOFIX_OKLAB_DISTANCE = 0.04;

export interface ColorFix {
  /** Safe replacement when the literal matches a semantic token within the OKLab cap. */
  readonly replacement: string | undefined;
  /** Advisory semantic token or keyword shown in diagnostics, even when too far to apply. */
  readonly suggestion: string | undefined;
}

const OKLCH_RE = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+)(%?))?\s*\)$/i;
const RGB_FUNC_RE =
  /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/i;

/** Common CSS named colors mapped to sRGB hex for nearest-token matching. */
const NAMED_HEX: Readonly<Record<string, string>> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  crimson: '#dc143c',
  firebrick: '#b22222',
  darkred: '#8b0000',
  green: '#008000',
  darkgreen: '#006400',
  forestgreen: '#228b22',
  lime: '#00ff00',
  blue: '#0000ff',
  royalblue: '#4169e1',
  dodgerblue: '#1e90ff',
  navy: '#000080',
  teal: '#008080',
  cyan: '#00ffff',
  orange: '#ffa500',
  darkorange: '#ff8c00',
  gold: '#ffd700',
  yellow: '#ffff00',
  purple: '#800080',
  rebeccapurple: '#663399',
  gray: '#808080',
  grey: '#808080',
  darkgray: '#a9a9a9',
  darkgrey: '#a9a9a9',
  lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3',
  slategray: '#708090',
  slategrey: '#708090',
  silver: '#c0c0c0',
};

/** Parses an opaque `oklch(L C H)` literal into OKLab; translucent colors return undefined. */
export function parseOklchToOklab(value: string): OklabColor | undefined {
  const match = OKLCH_RE.exec(value.trim());
  if (!match) return undefined;
  const alphaRaw = match[5];
  if (alphaRaw !== undefined) {
    const alpha = match[6] === '%' ? Number(alphaRaw) / 100 : Number(alphaRaw);
    if (!Number.isFinite(alpha) || alpha < 1) return undefined;
  }
  const lRaw = Number(match[1]);
  const l = match[2] === '%' ? lRaw / 100 : lRaw;
  const c = Number(match[3]);
  const hRad = (Number(match[4]) * Math.PI) / 180;
  if (!Number.isFinite(l) || !Number.isFinite(c) || !Number.isFinite(hRad)) return undefined;
  return { l, a: c * Math.cos(hRad), b: c * Math.sin(hRad) };
}

function srgbChannelToLinear(channel255: number): number {
  const s = Math.min(1, Math.max(0, channel255 / 255));
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** Bjorn Ottosson's standard linear sRGB to OKLab transform. */
function srgbToOklab(r255: number, g255: number, b255: number): OklabColor {
  const r = srgbChannelToLinear(r255);
  const g = srgbChannelToLinear(g255);
  const b = srgbChannelToLinear(b255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function parseHexToOklab(hex: string): OklabColor | undefined {
  const digits = hex.slice(1);
  if (digits.length === 3 || digits.length === 4) {
    if (digits.length === 4 && (digits[3] as string).toLowerCase() !== 'f') return undefined;
    const r = Number.parseInt((digits[0] as string) + (digits[0] as string), 16);
    const g = Number.parseInt((digits[1] as string) + (digits[1] as string), 16);
    const b = Number.parseInt((digits[2] as string) + (digits[2] as string), 16);
    return srgbToOklab(r, g, b);
  }
  if (digits.length === 6 || digits.length === 8) {
    if (digits.length === 8 && digits.slice(6, 8).toLowerCase() !== 'ff') return undefined;
    const r = Number.parseInt(digits.slice(0, 2), 16);
    const g = Number.parseInt(digits.slice(2, 4), 16);
    const b = Number.parseInt(digits.slice(4, 6), 16);
    return srgbToOklab(r, g, b);
  }
  return undefined;
}

/** Parses opaque hex, rgb()/rgba(), oklch(), or common named CSS color literals into OKLab. */
export function parseLiteralToOklab(literal: string): OklabColor | undefined {
  const trimmed = literal.trim();
  if (trimmed.startsWith('#')) return parseHexToOklab(trimmed);
  const named = NAMED_HEX[trimmed.toLowerCase()];
  if (named) return parseHexToOklab(named);
  const oklch = parseOklchToOklab(trimmed);
  if (oklch) return oklch;
  const rgb = RGB_FUNC_RE.exec(trimmed);
  if (rgb) {
    const alphaRaw = rgb[4];
    if (alphaRaw !== undefined) {
      const alpha = rgb[5] === '%' ? Number(alphaRaw) / 100 : Number(alphaRaw);
      if (!Number.isFinite(alpha) || alpha < 1) return undefined;
    }
    return srgbToOklab(Number(rgb[1]), Number(rgb[2]), Number(rgb[3]));
  }
  return undefined;
}

type ColorPoolKind = 'foreground' | 'background' | 'border' | 'outline';

const COLOR_ROLE_POOLS: Readonly<Record<ColorPoolKind, readonly string[]>> = {
  foreground: [
    'text-primary',
    'text-secondary',
    'text-muted',
    'text-inverse',
    'text-link',
    'status-success-fg',
    'status-warning-fg',
    'status-danger-fg',
  ],
  background: [
    'surface-canvas',
    'surface-subtle',
    'surface-inset',
    'action-primary-bg',
    'action-danger-bg',
    'status-info-bg',
    'status-success-bg',
    'status-warning-bg',
    'status-danger-bg',
  ],
  border: [
    'border-default',
    'border-subtle',
    'border-strong',
    'selected-border',
    'status-danger-border',
    'status-success-border',
    'status-warning-border',
  ],
  outline: ['focus-ring', 'status-danger-border', 'status-success-border', 'status-warning-border'],
};

function poolForProperty(property: string): ColorPoolKind | undefined {
  const prop = property.toLowerCase();
  if (prop.startsWith('background')) return 'background';
  if (prop.startsWith('border') || prop.startsWith('column-rule')) return 'border';
  if (prop.startsWith('outline')) return 'outline';
  if (
    prop === 'color' ||
    prop === 'caret-color' ||
    prop === '-webkit-text-fill-color' ||
    prop.startsWith('text-decoration')
  ) {
    return 'foreground';
  }
  return undefined;
}

function poolForUtility(utility: string): ColorPoolKind | undefined {
  if (utility === 'bg') return 'background';
  if (
    utility === 'text' ||
    utility === 'caret' ||
    utility === 'placeholder' ||
    utility === 'decoration'
  ) {
    return 'foreground';
  }
  if (utility.startsWith('border') || utility === 'divide') return 'border';
  if (utility === 'ring' || utility === 'outline' || utility === 'ring-offset') return 'outline';
  return undefined;
}

interface NearestColorMatch {
  readonly token: string;
  readonly distance: number;
}

function nearestTokenInPool(
  pool: ColorPoolKind,
  literal: string,
  context: LintRuleContext,
): NearestColorMatch | undefined {
  const colors = context.tokenOklab;
  if (!colors || colors.size === 0) return undefined;
  const target = parseLiteralToOklab(literal);
  if (!target) return undefined;
  let best: { name: string; distSq: number } | undefined;
  for (const role of COLOR_ROLE_POOLS[pool]) {
    const name = `${context.tokenPrefix}${role}`;
    const candidate = colors.get(name);
    if (!candidate) continue;
    const dl = target.l - candidate.l;
    const da = target.a - candidate.a;
    const db = target.b - candidate.b;
    const distSq = dl * dl + da * da + db * db;
    if (!best || distSq < best.distSq) {
      best = { name, distSq };
    }
  }
  return best ? { token: `var(${best.name})`, distance: Math.sqrt(best.distSq) } : undefined;
}

/**
 * Resolves a CSS color literal to a safe autofix replacement (only within the OKLab
 * distance cap) and an advisory suggestion. Role defaults never emit an applied edit.
 */
export function colorFixCss(property: string, literal: string, context: LintRuleContext): ColorFix {
  const pool = poolForProperty(property);
  if (pool) {
    const nearest = nearestTokenInPool(pool, literal, context);
    if (nearest) {
      return {
        replacement:
          nearest.distance <= MAX_COLOR_AUTOFIX_OKLAB_DISTANCE ? nearest.token : undefined,
        suggestion: nearest.token,
      };
    }
  }
  return {
    replacement: undefined,
    suggestion: roleToCss(colorRoleForProperty(property), context),
  };
}

/**
 * Resolves a Tailwind color utility to a safe autofix replacement and advisory suggestion.
 * Hue-based palette guesses stay suggestion-only; arbitrary literals within the OKLab cap autofix.
 */
export function colorFixUtilityCss(
  utility: string,
  literal: string | undefined,
  hue: string | undefined,
  shade: number | undefined,
  context: LintRuleContext,
): ColorFix {
  if (!hue && literal) {
    const pool = poolForUtility(utility);
    if (pool) {
      const nearest = nearestTokenInPool(pool, literal, context);
      if (nearest) {
        return {
          replacement:
            nearest.distance <= MAX_COLOR_AUTOFIX_OKLAB_DISTANCE ? nearest.token : undefined,
          suggestion: nearest.token,
        };
      }
    }
  }
  return {
    replacement: undefined,
    suggestion: roleToCss(colorRoleForUtility(utility, hue, shade), context),
  };
}

/**
 * Picks the closest semantic color token in OKLab space for a CSS property and literal
 * color, falling back to the role default when resolved token values are absent.
 */
export function suggestColorCss(
  property: string,
  literal: string,
  context: LintRuleContext,
): string | undefined {
  return colorFixCss(property, literal, context).suggestion;
}

/** Nearest semantic color token for a Tailwind arbitrary color value such as `bg-[#eff6ff]`. */
export function suggestUtilityColorCss(
  utility: string,
  literal: string | undefined,
  hue: string | undefined,
  shade: number | undefined,
  context: LintRuleContext,
): string | undefined {
  return colorFixUtilityCss(utility, literal, hue, shade, context).suggestion;
}

/** Semantic token that usually replaces a literal color on a given CSS property. */
export function colorRoleForProperty(property: string): string | undefined {
  const prop = property.toLowerCase();
  if (prop === 'fill' || prop === 'stroke') return 'currentColor';
  if (prop.startsWith('background')) return 'surface-canvas';
  if (prop.startsWith('border') || prop.startsWith('column-rule')) return 'border-default';
  if (prop.startsWith('outline')) return 'focus-ring';
  if (prop === 'accent-color') return 'action-primary-bg';
  if (
    prop === 'color' ||
    prop === 'caret-color' ||
    prop === '-webkit-text-fill-color' ||
    prop.startsWith('text-decoration')
  ) {
    return 'text-primary';
  }
  return undefined;
}

type HueFamily = 'neutral' | 'danger' | 'success' | 'warning' | 'accent';

function hueFamily(hue: string): HueFamily {
  if (['red', 'rose'].includes(hue)) return 'danger';
  if (['green', 'emerald', 'lime'].includes(hue)) return 'success';
  if (['amber', 'yellow', 'orange'].includes(hue)) return 'warning';
  if (
    ['blue', 'sky', 'indigo', 'cyan', 'teal', 'violet', 'purple', 'fuchsia', 'pink'].includes(hue)
  ) {
    return 'accent';
  }
  return 'neutral';
}

const STATUS: Record<Exclude<HueFamily, 'neutral' | 'accent'>, string> = {
  danger: 'status-danger',
  success: 'status-success',
  warning: 'status-warning',
};

/**
 * Semantic role for a Tailwind color utility. `hue` is undefined for arbitrary values,
 * where only the utility tells us the role.
 */
export function colorRoleForUtility(
  utility: string,
  hue: string | undefined,
  shade: number | undefined,
): string | undefined {
  const family = hue ? hueFamily(hue) : 'neutral';
  const light = shade !== undefined && shade <= 200;
  if (utility === 'fill' || utility === 'stroke') return 'currentColor';
  if (utility === 'bg') {
    if (hue === 'white' || !hue) return 'surface-canvas';
    if (family === 'neutral') return light ? 'surface-subtle' : 'surface-inset';
    if (family === 'accent') return light ? 'status-info-bg' : 'action-primary-bg';
    if (family === 'danger' && !light) return 'action-danger-bg';
    return `${STATUS[family]}-bg`;
  }
  if (utility === 'text') {
    if (hue === 'white') return 'text-inverse';
    if (hue === 'black' || !hue) return 'text-primary';
    if (family === 'neutral') {
      if ((shade ?? 0) >= 700) return 'text-primary';
      return (shade ?? 0) >= 400 ? 'text-secondary' : 'text-muted';
    }
    if (family === 'accent') return 'text-link';
    return `${STATUS[family]}-fg`;
  }
  if (utility === 'ring' || utility === 'outline' || utility === 'ring-offset') {
    return family === 'neutral' || family === 'accent' ? 'focus-ring' : `${STATUS[family]}-border`;
  }
  if (utility.startsWith('border') || utility === 'divide') {
    if (family === 'neutral') return 'border-default';
    if (family === 'accent') return 'selected-border';
    return `${STATUS[family]}-border`;
  }
  if (utility === 'accent') return 'action-primary-bg';
  if (utility === 'caret') return 'text-primary';
  if (utility === 'placeholder') return 'text-muted';
  if (utility === 'decoration') return 'text-link';
  return undefined;
}

/** Resolves a role to `var(--bound-role)` when the registry has it, or passes keywords through. */
export function roleToCss(role: string | undefined, context: LintRuleContext): string | undefined {
  if (!role) return undefined;
  if (role === 'currentColor') return role;
  const name = `${context.tokenPrefix}${role}`;
  return context.knownTokens.has(name) ? `var(${name})` : undefined;
}
