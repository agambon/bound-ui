import type { FindingCollector } from './findings.js';
import type { LintRuleContext } from './index.js';
import type { FixScales } from './types.js';

export {
  MAX_COLOR_AUTOFIX_OKLAB_DISTANCE,
  colorFixCss,
  colorFixUtilityCss,
  colorRoleForProperty,
  colorRoleForUtility,
  parseLiteralToOklab,
  parseOklchToOklab,
  roleToCss,
  suggestColorCss,
  suggestUtilityColorCss,
  type ColorFix,
  type OklabColor,
} from './fix-colors.js';

/**
 * Pixel values of the @boundui/tokens scales at a 16px root, used when the context carries
 * no resolved token values (a names-only manifest). A test pins them to the built
 * tokens manifest so the two cannot drift apart.
 */
export const DEFAULT_FIX_SCALES = {
  space: {
    '0': 0,
    '1': 4,
    '2': 8,
    '3': 12,
    '4': 16,
    '5': 20,
    '6': 24,
    '8': 32,
    '10': 40,
    '12': 48,
    '16': 64,
  },
  radius: { none: 0, sm: 2, md: 4, lg: 8, full: 9999 },
  text: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 32,
    '4xl': 40,
    '5xl': 48,
    '6xl': 60,
  },
} as const satisfies FixScales;

export type ScaleFamily = 'space' | 'radius' | 'text';

/** Largest rendered change, in px, that an automatic fix may introduce. */
const MAX_FIX_DISTANCE_PX = 1;

/** Font relative units change meaning when swapped for a fixed token, so they never auto fix. */
const FONT_RELATIVE_UNITS: ReadonlySet<string> = new Set(['em', 'ch']);

/** A raw length to replace: its pixel size (undefined when it has none) and CSS unit. */
export interface RawLength {
  readonly px: number | undefined;
  readonly unit: string;
}

export interface ScaleToken {
  /** Full token name, such as `--bound-space-3`. */
  readonly name: string;
  /** Token suffix after the family, such as `3`; Tailwind step classes use it directly. */
  readonly suffix: string;
  /** True when the token renders within 1px of the literal, so a rewrite is safe to apply. */
  readonly fixable: boolean;
}

/**
 * Picks the registry token closest to a raw length (ties go to the smaller value). A
 * non-zero length never snaps to a zero token, since that would erase a visible gap.
 */
export function nearestScaleToken(
  family: ScaleFamily,
  length: RawLength,
  context: LintRuleContext,
  scales: FixScales | undefined,
): ScaleToken | undefined {
  if (length.px === undefined) return undefined;
  const target = Math.abs(length.px);
  let best: { name: string; suffix: string; distance: number; value: number } | undefined;
  for (const [suffix, value] of Object.entries(scaleTable(family, context, scales))) {
    const name = `${context.tokenPrefix}${family}-${suffix}`;
    if (!context.knownTokens.has(name)) continue;
    if (value === 0 && target !== 0) continue;
    const distance = Math.abs(value - target);
    if (!best || distance < best.distance || (distance === best.distance && value < best.value)) {
      best = { name, suffix, distance, value };
    }
  }
  if (!best) return undefined;
  return {
    name: best.name,
    suffix: best.suffix,
    fixable: !FONT_RELATIVE_UNITS.has(length.unit) && best.distance <= MAX_FIX_DISTANCE_PX,
  };
}

export interface LengthFix {
  /** Nearest token reference for the message and diagnostic, even when too far to apply. */
  readonly suggestion: string | undefined;
  /** The same reference when it is safe to apply automatically; otherwise undefined. */
  readonly replacement: string | undefined;
}

/** Token reference that replaces a raw CSS length, keeping the sign of negative margins. */
export function lengthFix(
  family: ScaleFamily,
  length: RawLength,
  context: LintRuleContext,
  scales: FixScales | undefined,
): LengthFix {
  const token = nearestScaleToken(family, length, context, scales);
  if (!token || length.px === undefined) return { suggestion: undefined, replacement: undefined };
  const suggestion = signed(length.px, `var(${token.name})`);
  return { suggestion, replacement: token.fixable ? suggestion : undefined };
}

/** Negative margins keep their sign by wrapping the token in calc(). */
export function signed(px: number, css: string): string {
  return px < 0 ? `calc(${css} * -1)` : css;
}

/**
 * Scale for one family: explicit `scales` first, then the resolved values the context
 * read from the tokens manifest, then the built in defaults.
 */
function scaleTable(
  family: ScaleFamily,
  context: LintRuleContext,
  scales: FixScales | undefined,
): Readonly<Record<string, number>> {
  const override = scales?.[family] ?? context.fixScales?.[family];
  if (override) return override;
  const head = `${context.tokenPrefix}${family}-`;
  const fromManifest: Record<string, number> = {};
  let found = false;
  for (const [name, px] of context.tokenPx ?? []) {
    if (!name.startsWith(head)) continue;
    fromManifest[name.slice(head.length)] = px;
    found = true;
  }
  return found ? fromManifest : DEFAULT_FIX_SCALES[family];
}

const closestCache = new WeakMap<LintRuleContext, Map<string, string | undefined>>();

export type PrimaryTokenResolver = (primaryName: string) => string | undefined;

/**
 * Returns a resolver mapping unknown `<prefix>*` primary tokens to their autofix target
 * when `bound/no-unknown-token` is active, so redundant `var()` fallbacks collapse cleanly.
 */
export function makePrimaryResolver(
  collector: Pick<FindingCollector, 'wants'>,
  context: LintRuleContext,
): PrimaryTokenResolver | undefined {
  if (!collector.wants('bound/no-unknown-token')) return undefined;
  return (name: string) =>
    name.startsWith(context.tokenPrefix) && !context.knownTokens.has(name)
      ? closestKnownToken(name, context)
      : undefined;
}

/**
 * Closest known token by edit distance, used to suggest a fix for a misspelled token.
 * Results are memoized per context because one typo usually repeats across a file.
 */
export function closestKnownToken(name: string, context: LintRuleContext): string | undefined {
  let cache = closestCache.get(context);
  if (!cache) {
    cache = new Map();
    closestCache.set(context, cache);
  }
  if (cache.has(name)) return cache.get(name);
  const result = searchClosestToken(name, context);
  cache.set(name, result);
  return result;
}

function searchClosestToken(name: string, context: LintRuleContext): string | undefined {
  const maxDistance = Math.max(2, Math.floor(name.length / 6));
  let best: { name: string; distance: number } | undefined;
  for (const known of context.knownTokens) {
    if (Math.abs(known.length - name.length) > maxDistance) continue;
    const distance = editDistance(name, known, maxDistance);
    if (distance <= maxDistance && (!best || distance < best.distance)) {
      best = { name: known, distance };
    }
  }
  return best?.name;
}

/** Levenshtein distance with an early exit once every cell in a row exceeds `limit`. */
function editDistance(a: string, b: string, limit: number): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(
        (previous[j] as number) + 1,
        (current[j - 1] as number) + 1,
        (previous[j - 1] as number) + cost,
      );
      current.push(value);
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > limit) return limit + 1;
    previous = current;
  }
  return previous[b.length] as number;
}
