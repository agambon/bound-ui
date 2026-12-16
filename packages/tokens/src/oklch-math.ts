export interface OklchColor {
  readonly l: number;
  readonly c: number;
  readonly h: number;
}

export type LinearRgbTuple = readonly [number, number, number];

const GAMUT_EPSILON = 1e-6;
const OKLCH_STRING_RE = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*[\d.]+)?\s*\)$/;

export const round3 = (n: number): number => Math.round(n * 1000) / 1000;
export const floor3 = (n: number): number => Math.floor(n * 1000 + 1e-9) / 1000;
export const truncate2 = (n: number): number => Math.trunc(n * 100) / 100;

/** Wraps any hue angle to an integer degree in [0, 359]. */
export function normalizeHue(hue: number): number {
  return ((Math.round(hue) % 360) + 360) % 360;
}

/** Parses a CSS `oklch(l c h)` or `oklch(l c h / a)` string into OKLCH coordinates. */
export function parseOklchString(value: string): OklchColor | undefined {
  const match = OKLCH_STRING_RE.exec(value.trim());
  if (!match) return undefined;
  const l = Number(match[1]);
  const c = Number(match[2]);
  const h = Number(match[3]);
  if (!Number.isFinite(l) || !Number.isFinite(c) || !Number.isFinite(h)) return undefined;
  return { l, c, h };
}

/** CSS Color 4 OKLCH to OKLab to LMS to XYZ-D65 to linear sRGB transform. */
export function oklchToLinearSrgb(l: number, c: number, h: number): LinearRgbTuple {
  const hRad = (h * Math.PI) / 180;
  const a = c * Math.cos(hRad);
  const b = c * Math.sin(hRad);
  const lp = l + 0.3963377773761749 * a + 0.2158037573099136 * b;
  const mp = l - 0.1055613458156586 * a - 0.0638541728258133 * b;
  const sp = l - 0.0894841775298119 * a - 1.2914855480194092 * b;
  const l3 = lp * lp * lp;
  const m3 = mp * mp * mp;
  const s3 = sp * sp * sp;
  const x = 1.2268798758459243 * l3 - 0.5578149944602171 * m3 + 0.2813910456659647 * s3;
  const y = -0.0405757452148008 * l3 + 1.112286803280317 * m3 - 0.0717110580655164 * s3;
  const z = -0.0763729366746601 * l3 - 0.4214933324022432 * m3 + 1.5869240198367816 * s3;
  return [
    3.2409699419045226 * x - 1.537383177570094 * y - 0.4986107602930034 * z,
    -0.9692436362808796 * x + 1.8759675015077202 * y + 0.04155505740717559 * z,
    0.05563007969699366 * x - 0.20397695888897652 * y + 1.0569715142428786 * z,
  ];
}

export function isInSrgbGamut(l: number, c: number, h: number): boolean {
  return oklchToLinearSrgb(l, c, h).every((v) => v >= -GAMUT_EPSILON && v <= 1 + GAMUT_EPSILON);
}

const linearToSrgb = (v: number): number => {
  const x = Math.min(1, Math.max(0, v));
  return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
};

const srgbToLinear = (v: number): number => {
  const x = Math.min(1, Math.max(0, v));
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};

/** Binary search for the highest 3-decimal chroma within sRGB gamut at (l, h). */
export function clampChromaToSrgb(l: number, c: number, h: number): number {
  const clampedL = round3(Math.min(1, Math.max(0, l)));
  const requested = Math.max(0, c);
  if (requested === 0 || clampedL <= 0 || clampedL >= 1) return 0;
  let lo = isInSrgbGamut(clampedL, requested, h) ? requested : 0;
  let hi = requested;
  if (lo === 0) {
    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2;
      if (isInSrgbGamut(clampedL, mid, h)) lo = mid;
      else hi = mid;
    }
  }
  let safe = floor3(lo);
  while (safe > 0 && !isInSrgbGamut(clampedL, safe, h)) safe = round3(safe - 0.001);
  return Math.max(0, safe);
}

export function gamutColor(l: number, c: number, h: number): OklchColor {
  const safeL = round3(Math.min(1, Math.max(0, l)));
  const safeC = clampChromaToSrgb(safeL, c, h);
  return { l: safeL, c: safeC, h: safeC === 0 ? 0 : h };
}

const HEX_3_RE = /^#?([0-9a-fA-F]{3})$/;
const HEX_6_RE = /^#?([0-9a-fA-F]{6})$/;

/** Converts a 3- or 6-digit hex color (with or without `#`) into OKLCH coordinates. */
export function hexToOklch(hex: string): OklchColor | undefined {
  const trimmed = hex.trim();
  let expanded: string | undefined;
  const m6 = HEX_6_RE.exec(trimmed);
  if (m6) {
    expanded = m6[1];
  } else {
    const m3 = HEX_3_RE.exec(trimmed);
    if (m3) {
      const s = m3[1]!;
      expanded = `${s[0]}${s[0]}${s[1]}${s[1]}${s[2]}${s[2]}`;
    }
  }
  if (!expanded) return undefined;

  const r = srgbToLinear(Number.parseInt(expanded.slice(0, 2), 16) / 255);
  const g = srgbToLinear(Number.parseInt(expanded.slice(2, 4), 16) / 255);
  const b = srgbToLinear(Number.parseInt(expanded.slice(4, 6), 16) / 255);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const okb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const c = Math.sqrt(a * a + okb * okb);
  const hDeg = c < 1e-6 ? 0 : (Math.atan2(okb, a) * 180) / Math.PI;
  return {
    l: round3(Math.min(1, Math.max(0, L))),
    c: round3(c),
    h: c < 1e-6 ? 0 : normalizeHue(hDeg),
  };
}

export function oklchToHex(color: OklchColor): string {
  const [rLin, gLin, bLin] = oklchToLinearSrgb(color.l, color.c, color.h);
  const hex = (lin: number) =>
    Math.min(255, Math.max(0, Math.round(linearToSrgb(lin) * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${hex(rLin)}${hex(gLin)}${hex(bLin)}`;
}

export function formatOklch(color: OklchColor): string {
  return `oklch(${round3(color.l)} ${round3(color.c)} ${color.h})`;
}

/** Relative luminance directly from floating-point linear sRGB (clamped to [0, 1]). */
export function relativeLuminanceFromOklch(color: OklchColor): number {
  const [r, g, b] = oklchToLinearSrgb(color.l, color.c, color.h);
  const cr = Math.min(1, Math.max(0, r));
  const cg = Math.min(1, Math.max(0, g));
  const cb = Math.min(1, Math.max(0, b));
  return 0.21263900587151036 * cr + 0.7151686787677559 * cg + 0.07219231536073371 * cb;
}

export function relativeLuminanceFromHex(hex: string): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const r = srgbToLinear(Number.parseInt(clean.slice(0, 2), 16) / 255);
  const g = srgbToLinear(Number.parseInt(clean.slice(2, 4), 16) / 255);
  const b = srgbToLinear(Number.parseInt(clean.slice(4, 6), 16) / 255);
  return 0.21263900587151036 * r + 0.7151686787677559 * g + 0.07219231536073371 * b;
}

/** WCAG 2.1 contrast ratio directly from floating-point OKLCH linear sRGB (1 to 21). */
export function contrastRatioFromOklch(fg: OklchColor, bg: OklchColor): number {
  const l1 = relativeLuminanceFromOklch(fg);
  const l2 = relativeLuminanceFromOklch(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** WCAG 2.1 contrast ratio between two OKLCH or hex colors (1 to 21). */
export function contrastRatio(fg: string | OklchColor, bg: string | OklchColor): number {
  const l1 = typeof fg === 'string' ? relativeLuminanceFromHex(fg) : relativeLuminanceFromOklch(fg);
  const l2 = typeof bg === 'string' ? relativeLuminanceFromHex(bg) : relativeLuminanceFromOklch(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
