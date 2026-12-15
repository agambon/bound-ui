import {
  findColorLiterals,
  findRawLengths,
  type LengthMatch,
  type ValueMatch,
  type VarReference,
} from './values.js';

/** A Tailwind class split into its variant prefix, utility name, and value. */
export interface ParsedUtility {
  /** Everything before the utility name: variants such as `hover:md:`, `!`, and `-`. */
  readonly head: string;
  readonly utility: string;
  readonly value: string;
  /** Trailing text after the value, such as an opacity modifier `/50` or important `!`. */
  readonly tail: string;
  /** Inner text of an arbitrary value (`[...]`) with underscores read as spaces. */
  readonly arbitrary?: string | undefined;
  /** Offset of `arbitrary` inside the full class token. */
  readonly arbitraryOffset?: number | undefined;
}

export const TAILWIND_PALETTE_HUES: ReadonlySet<string> = new Set([
  'slate',
  'gray',
  'zinc',
  'neutral',
  'stone',
  'mauve',
  'olive',
  'mist',
  'taupe',
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
]);

const COLOR_UTILITIES = sortLongestFirst([
  'bg',
  'text',
  'text-shadow',
  'border',
  'border-x',
  'border-y',
  'border-t',
  'border-r',
  'border-b',
  'border-l',
  'border-s',
  'border-e',
  'divide',
  'outline',
  'ring',
  'ring-offset',
  'inset-ring',
  'shadow',
  'inset-shadow',
  'drop-shadow',
  'fill',
  'stroke',
  'accent',
  'caret',
  'decoration',
  'placeholder',
  'from',
  'via',
  'to',
]);

const SPACING_UTILITIES = sortLongestFirst([
  'p',
  'px',
  'py',
  'pt',
  'pr',
  'pb',
  'pl',
  'ps',
  'pe',
  'm',
  'mx',
  'my',
  'mt',
  'mr',
  'mb',
  'ml',
  'ms',
  'me',
  'gap',
  'gap-x',
  'gap-y',
  'space-x',
  'space-y',
  'inset',
  'inset-x',
  'inset-y',
]);

const RADIUS_UTILITIES = sortLongestFirst([
  'rounded',
  'rounded-t',
  'rounded-r',
  'rounded-b',
  'rounded-l',
  'rounded-tl',
  'rounded-tr',
  'rounded-br',
  'rounded-bl',
  'rounded-s',
  'rounded-e',
  'rounded-ss',
  'rounded-se',
  'rounded-es',
  'rounded-ee',
]);

// `text-shadow` sits ahead of `text` so `text-shadow-*` never parses as a font-size utility.
const TEXT_UTILITIES = sortLongestFirst(['text-shadow', 'text']);

/** Standard Tailwind named font-size steps at a 16px root, used to suggest nearest tokens. */
const TAILWIND_FONT_SIZES: Readonly<Record<string, number>> = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 30,
  '4xl': 36,
  '5xl': 48,
  '6xl': 60,
  '7xl': 72,
  '8xl': 96,
  '9xl': 128,
};

const EXTRA_NAMED_FONT_SIZE_RE = /^[1-9]\d*(?:xl|xs)$/;

export const PALETTE_VALUE_RE = /^([a-z]+)-(50|[1-9]00|950)$/;
const NUMERIC_VALUE_RE = /^\d+(?:\.\d+)?$/;

/** Decodes Tailwind arbitrary syntax: unescaped `_` becomes space, `\_` becomes literal `_`. */
export function decodeTailwindArbitrary(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] === '\\' && raw[i + 1] === '_') {
      out += '_';
      i += 1;
    } else if (raw[i] === '_') {
      out += ' ';
    } else {
      out += raw[i];
    }
  }
  return out;
}

function sortLongestFirst(names: string[]): readonly string[] {
  return [...names].sort((a, b) => b.length - a.length);
}

/** Splits a class token into head, utility, value, and tail for one of `utilities`. */
export function parseUtility(token: string, utilities: readonly string[]): ParsedUtility | null {
  const variantEnd = lastTopLevelColon(token) + 1;
  let head = token.slice(0, variantEnd);
  let base = token.slice(variantEnd);
  let tail = '';
  if (base.startsWith('!')) {
    head += '!';
    base = base.slice(1);
  }
  if (base.endsWith('!')) {
    tail = '!';
    base = base.slice(0, -1);
  }
  if (base.startsWith('-')) {
    head += '-';
    base = base.slice(1);
  }
  const utility = utilities.find((name) => base.startsWith(`${name}-`));
  if (!utility) return null;
  let value = base.slice(utility.length + 1);
  const valueStart = head.length + utility.length + 1;

  if (value.startsWith('[')) {
    const close = matchingBracket(value);
    if (close === -1) return null;
    tail = value.slice(close + 1) + tail;
    value = value.slice(0, close + 1);
    return {
      head,
      utility,
      value,
      tail,
      arbitrary: value.slice(1, -1).replace(/_/g, ' '),
      arbitraryOffset: valueStart + 1,
    };
  }
  const slash = value.indexOf('/');
  if (slash !== -1) {
    tail = value.slice(slash) + tail;
    value = value.slice(0, slash);
  }
  return { head, utility, value, tail };
}

export function matchingBracket(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function lastTopLevelColon(token: string): number {
  let depth = 0;
  let last = -1;
  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i];
    if (ch === '[' || ch === '(') depth += 1;
    else if ((ch === ']' || ch === ')') && depth > 0) depth -= 1;
    else if (ch === ':' && depth === 0) last = i;
  }
  return last;
}

/**
 * Removes a Tailwind arbitrary type hint (`color:`, `length:`) and reports whether the
 * hint rules the value out for the requested kind.
 */
function stripTypeHint(
  content: string,
  allowedHint: string,
): { readonly text: string; readonly offset: number } | null {
  const hint = /^([a-z-]+):/.exec(content);
  if (!hint) return { text: content, offset: 0 };
  if (hint[1] !== allowedHint) return null;
  return { text: content.slice(hint[0].length), offset: hint[0].length };
}

export type ColorClassFinding =
  | {
      readonly kind: 'palette';
      readonly parsed: ParsedUtility;
      readonly hue: string;
      readonly shade: number;
    }
  | {
      readonly kind: 'arbitrary';
      readonly parsed: ParsedUtility;
      readonly matches: readonly ValueMatch[];
    };

/** Detects Tailwind palette colors (`text-blue-600`) and arbitrary literal colors (`bg-[#fff]`). */
export function classifyColorClass(
  token: string,
  enforcePaletteBan: boolean,
): ColorClassFinding | null {
  const parsed = parseUtility(token, COLOR_UTILITIES);
  if (!parsed) return null;
  if (parsed.arbitrary !== undefined) {
    const hinted = stripTypeHint(parsed.arbitrary, 'color');
    if (!hinted) return null;
    const base = (parsed.arbitraryOffset ?? 0) + hinted.offset;
    const matches = findColorLiterals(hinted.text).map((m) => ({
      ...m,
      index: m.index + base,
      endIndex: m.endIndex + base,
    }));
    return matches.length > 0 ? { kind: 'arbitrary', parsed, matches } : null;
  }
  if (!enforcePaletteBan) return null;
  if (parsed.value === 'white' || parsed.value === 'black') {
    return {
      kind: 'palette',
      parsed,
      hue: parsed.value,
      shade: parsed.value === 'white' ? 0 : 1000,
    };
  }
  const palette = PALETTE_VALUE_RE.exec(parsed.value);
  if (!palette || !TAILWIND_PALETTE_HUES.has(palette[1] as string)) return null;
  return { kind: 'palette', parsed, hue: palette[1] as string, shade: Number(palette[2]) };
}

export type SpacingClassFinding =
  | {
      readonly kind: 'scale';
      readonly family: 'space' | 'text';
      readonly parsed: ParsedUtility;
      readonly px: number | undefined;
    }
  | {
      readonly kind: 'arbitrary';
      readonly family: 'space' | 'radius' | 'text';
      readonly parsed: ParsedUtility;
      readonly matches: readonly LengthMatch[];
    };

/**
 * Detects off-scale spacing, radius, and font-size classes. Named spacing and text steps
 * are on scale only when a matching `<prefix>space-<step>` or `<prefix>text-<step>` token
 * exists, so the token registry stays the one source of truth for every scale.
 */
export function classifySpacingClass(
  token: string,
  isOnScaleStep: (step: string) => boolean,
  isOnTextScale: (step: string) => boolean = () => true,
): SpacingClassFinding | null {
  const radiusParsed = parseUtility(token, RADIUS_UTILITIES);
  const spacingParsed = radiusParsed ? null : parseUtility(token, SPACING_UTILITIES);
  const textCandidate = radiusParsed || spacingParsed ? null : parseUtility(token, TEXT_UTILITIES);
  const textParsed = textCandidate?.utility === 'text' ? textCandidate : null;
  const parsed = radiusParsed ?? spacingParsed ?? textParsed;
  if (!parsed) return null;
  const family: 'space' | 'radius' | 'text' = radiusParsed
    ? 'radius'
    : textParsed
      ? 'text'
      : 'space';

  if (parsed.arbitrary !== undefined) {
    const hinted = stripTypeHint(parsed.arbitrary, 'length');
    if (!hinted) return null;
    const base = (parsed.arbitraryOffset ?? 0) + hinted.offset;
    const matches = findRawLengths(hinted.text, { bareViewportUnits: family === 'text' }).map(
      (m) => ({
        ...m,
        index: m.index + base,
        endIndex: m.endIndex + base,
      }),
    );
    return matches.length > 0 ? { kind: 'arbitrary', family, parsed, matches } : null;
  }

  if (family === 'radius') return null;

  if (family === 'text') {
    if (parsed.head.endsWith('-')) return null;
    const knownPx = Object.hasOwn(TAILWIND_FONT_SIZES, parsed.value)
      ? TAILWIND_FONT_SIZES[parsed.value]
      : undefined;
    const isNamedSize = knownPx !== undefined || EXTRA_NAMED_FONT_SIZE_RE.test(parsed.value);
    if (!isNamedSize || isOnTextScale(parsed.value)) return null;
    const fallbackPx = parsed.value.endsWith('xl') ? 128 : 10;
    return { kind: 'scale', family: 'text', parsed, px: knownPx ?? fallbackPx };
  }

  // A fraction such as `inset-x-7/12` is a percentage, not a step on the spacing scale.
  if (parsed.tail.includes('/')) return null;
  if (!NUMERIC_VALUE_RE.test(parsed.value) || isOnScaleStep(parsed.value)) return null;
  // Tailwind's numeric scale is 0.25rem (4px) per step.
  return { kind: 'scale', family: 'space', parsed, px: Number(parsed.value) * 4 };
}

/** Tailwind v4 custom property shorthand: `bg-(--x)` and `text-(color:--x)` mean `var(--x)`. */
const VAR_SHORTHAND_RE = /-\((?:[a-z-]+:)?(--[A-Za-z0-9_-]+)\)/g;

/** Lists the custom properties named by Tailwind v4 `utility-(--name)` shorthands in a class list. */
export function findVarShorthands(classList: string): VarReference[] {
  const refs: VarReference[] = [];
  for (const match of classList.matchAll(VAR_SHORTHAND_RE)) {
    const name = match[1] as string;
    const index = match.index + match[0].length - 1 - name.length;
    refs.push({ index, endIndex: index + name.length, text: name, name });
  }
  return refs;
}
