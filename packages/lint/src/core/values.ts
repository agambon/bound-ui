import valueParser from 'postcss-value-parser';

/** A flagged span inside a CSS value string (indices are offsets into that string). */
export interface ValueMatch {
  readonly index: number;
  readonly endIndex: number;
  readonly text: string;
}

export interface LengthMatch extends ValueMatch {
  /** Lowercase CSS unit, such as `px`, `rem`, or `em`. */
  readonly unit: string;
  /**
   * Pixel equivalent at a 16px root, used only to pick the nearest token in fixes.
   * Undefined for units with no fixed pixel size (`ch`, `vw`, `vh`, `dvh`, `svh`, `lvh`).
   */
  readonly px: number | undefined;
}

/**
 * CSS named colors. CSS system colors (Canvas, CanvasText, ButtonFace, Mark, AccentColor,
 * and the rest) and the keywords transparent, currentColor, inherit, initial, unset,
 * revert, and none are intentionally absent: they adapt to forced colors and user
 * themes, so they are always allowed.
 */
const NAMED_COLORS: ReadonlySet<string> = new Set(
  (
    'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue ' +
    'blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk ' +
    'crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki ' +
    'darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen ' +
    'darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue ' +
    'dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite ' +
    'gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki ' +
    'lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan ' +
    'lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen ' +
    'lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen ' +
    'magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen ' +
    'mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream ' +
    'mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid ' +
    'palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum ' +
    'powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown ' +
    'seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen ' +
    'steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'
  ).split(' '),
);

const COLOR_FUNCTIONS: ReadonlySet<string> = new Set([
  'rgb',
  'rgba',
  'hsl',
  'hsla',
  'hwb',
  'lab',
  'lch',
  'oklab',
  'oklch',
  'color',
]);

/** Non-negative plain decimal number (`0`, `400`, `1.5`), without sign or unit. */
export const PLAIN_NUMBER_RE = /^\d+(?:\.\d+)?$/;

/** Functions whose arguments are never colors, lengths, or motion literals written by the author. */
export const OPAQUE_FUNCTIONS: ReadonlySet<string> = new Set([
  'url',
  'env',
  'attr',
  'format',
  'local',
]);

/** Raw timing functions flagged outside governed `--bound-ease-*` tokens. */
export const RAW_EASING_FUNCTIONS: ReadonlySet<string> = new Set([
  'cubic-bezier',
  'linear',
  'steps',
]);

/** Compact time literals inside unspaced math operands such as `calc(100ms+50ms)`. */
export const COMPACT_TIME_RE = /(?<![A-Za-z0-9_.-])(?:\d+\.?\d*|\.\d+)(?:ms|s)(?![A-Za-z0-9_-])/gi;

/** Math functions whose operands may legitimately mix tokens with fluid viewport units. */
const MATH_FUNCTIONS: ReadonlySet<string> = new Set(['calc', 'clamp', 'min', 'max']);

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const ROOT_FONT_PX = 16;

/** Pixel size of one unit at a 16px root; `undefined` marks units with no fixed size. */
const RAW_LENGTH_UNITS: ReadonlyMap<string, number | undefined> = new Map([
  ['px', 1],
  ['rem', ROOT_FONT_PX],
  ['em', ROOT_FONT_PX],
  ['pt', 4 / 3],
  ['ch', undefined],
]);

/**
 * Viewport units are fluid by design, so they are only raw when they size text on their
 * own: a bare `font-size: 2vw` ignores browser zoom, while `clamp(var(--bound-text-sm), 2vw,
 * var(--bound-text-lg))` stays bounded by tokens.
 */
const VIEWPORT_UNITS: ReadonlySet<string> = new Set(['vw', 'vh', 'dvh', 'svh', 'lvh']);

const TOKEN_LENGTH_RE = /^(-?(?:\d+\.?\d*|\.\d+))(px|rem)?$/;

export function isHardcodedColorWord(word: string): boolean {
  return HEX_COLOR_RE.test(word) || NAMED_COLORS.has(word.toLowerCase());
}

/**
 * Finds literal colors in a CSS value. `var()` references are trusted (fallbacks are
 * still inspected), and relative colors such as `oklch(from var(--bound-x) l c h)` or
 * `color-mix()` only fail when an operand is itself a literal color.
 */
export function findColorLiterals(value: string): ValueMatch[] {
  const matches: ValueMatch[] = [];
  walkColors(valueParser(value).nodes, value, matches);
  return matches;
}

function walkColors(nodes: valueParser.Node[], source: string, out: ValueMatch[]): void {
  for (const node of nodes) {
    if (node.type === 'word') {
      if (isHardcodedColorWord(node.value)) out.push(toMatch(node, source));
    } else if (node.type === 'function') {
      const name = node.value.toLowerCase();
      if (name === 'var') {
        walkColors(varFallbackNodes(node), source, out);
      } else if (OPAQUE_FUNCTIONS.has(name)) {
        continue;
      } else if (COLOR_FUNCTIONS.has(name)) {
        if (isRelativeColor(node)) {
          walkColors(node.nodes, source, out);
        } else {
          out.push(toMatch(node, source));
        }
      } else {
        walkColors(node.nodes, source, out);
      }
    }
  }
}

function isRelativeColor(node: valueParser.FunctionNode): boolean {
  const first = node.nodes.find((child) => child.type !== 'space' && child.type !== 'comment');
  return first?.type === 'word' && first.value.toLowerCase() === 'from';
}

export interface RawLengthOptions {
  /** Also flag viewport units that appear outside a math function (used for font sizes). */
  readonly bareViewportUnits?: boolean | undefined;
}

/**
 * Finds raw px, rem, em, pt, and ch lengths in a spacing, radius, or font size value.
 * Zero, 1px and -1px hairline offsets, 9999px pill radii, percentages, keywords, env()
 * insets, and token references are allowed; math functions are inspected operand by operand.
 */
export function findRawLengths(value: string, options: RawLengthOptions = {}): LengthMatch[] {
  const matches: LengthMatch[] = [];
  walkLengths(valueParser(value).nodes, value, matches, options.bareViewportUnits === true);
  return matches;
}

function walkLengths(
  nodes: valueParser.Node[],
  source: string,
  out: LengthMatch[],
  flagViewport: boolean,
): void {
  for (const node of nodes) {
    if (node.type === 'word') {
      const parsed = valueParser.unit(node.value);
      if (!parsed) continue;
      const unit = parsed.unit.toLowerCase();
      const viewport = flagViewport && VIEWPORT_UNITS.has(unit);
      if (!RAW_LENGTH_UNITS.has(unit) && !viewport) continue;
      const amount = Number(parsed.number);
      if (!Number.isFinite(amount) || isAllowedLength(amount, unit)) continue;
      const unitPx = RAW_LENGTH_UNITS.get(unit);
      out.push({
        ...toMatch(node, source),
        unit,
        px: unitPx === undefined ? undefined : amount * unitPx,
      });
    } else if (node.type === 'function') {
      const name = node.value.toLowerCase();
      if (name === 'var') {
        walkLengths(varFallbackNodes(node), source, out, flagViewport);
      } else if (!OPAQUE_FUNCTIONS.has(name)) {
        walkLengths(node.nodes, source, out, flagViewport && !MATH_FUNCTIONS.has(name));
      }
    }
  }
}

/**
 * Pixel value of a resolved token length such as `0`, `0.75rem`, or `9999px`; undefined
 * for anything else (colors, unitless numbers, font stacks).
 */
export function tokenLengthPx(value: string): number | undefined {
  const match = TOKEN_LENGTH_RE.exec(value.trim());
  if (!match) return undefined;
  const amount = Number(match[1]);
  if (match[2] === undefined) return amount === 0 ? 0 : undefined;
  return match[2] === 'rem' ? amount * ROOT_FONT_PX : amount;
}

export function isAllowedLength(amount: number, unit: string): boolean {
  if (amount === 0) return true;
  return unit === 'px' && (amount === 1 || amount === -1 || amount === 9999);
}

export interface VarReference extends ValueMatch {
  /** The custom property name, for example `--bound-text-primary`. */
  readonly name: string;
}

const VAR_REFERENCE_RE = /\bvar\(\s*(--[A-Za-z0-9_-]+)/g;

/**
 * Lists every `var(--name)` reference, including nested fallbacks. A regex scan is used
 * instead of postcss-value-parser so the same scanner works on CSS values and on TSX
 * strings such as Tailwind's `bg-[var(--bound-x)]`, which value-parser would misread.
 */
export function findVarReferences(value: string): VarReference[] {
  const refs: VarReference[] = [];
  for (const match of value.matchAll(VAR_REFERENCE_RE)) {
    const name = match[1] as string;
    const index = match.index + match[0].length - name.length;
    refs.push({ index, endIndex: index + name.length, text: name, name });
  }
  return refs;
}

const SIMPLE_VAR_REPLACEMENT_RE = /^var\((--[A-Za-z0-9_-]+)\)$/;

export interface SpanRange {
  readonly start: number;
  readonly end: number;
}

/**
 * When a fallback value inside `var(--primary, <fallback>)` resolves to the exact same
 * token as `--primary` (or the known token `--primary` is about to be fixed to), returns
 * the slice from after `--primary` through `<fallback>` so callers can drop the redundant
 * fallback instead of emitting `var(--token, var(--token))`.
 */
export function redundantVarFallbackRange(
  value: string,
  matchIndex: number,
  matchEndIndex: number,
  replacement: string | undefined,
  resolvePrimary?: (primaryName: string) => string | undefined,
): SpanRange | undefined {
  if (replacement === undefined) return undefined;
  const tokenMatch = SIMPLE_VAR_REPLACEMENT_RE.exec(replacement);
  if (!tokenMatch) return undefined;
  const targetToken = tokenMatch[1] as string;
  return walkRedundantFallback(
    valueParser(value).nodes,
    matchIndex,
    matchEndIndex,
    targetToken,
    resolvePrimary,
  );
}

function walkRedundantFallback(
  nodes: readonly valueParser.Node[],
  matchIndex: number,
  matchEndIndex: number,
  targetToken: string,
  resolvePrimary?: (primaryName: string) => string | undefined,
): SpanRange | undefined {
  for (const node of nodes) {
    if (node.type !== 'function') continue;
    if (node.value.toLowerCase() === 'var') {
      const commaIndex = node.nodes.findIndex(
        (child) => child.type === 'div' && child.value === ',',
      );
      if (commaIndex !== -1) {
        const beforeComma = node.nodes.slice(0, commaIndex);
        const afterComma = node.nodes.slice(commaIndex + 1);
        const hasComment =
          beforeComma.some((child) => child.type === 'comment') ||
          afterComma.some((child) => child.type === 'comment');
        const primaryNodes = beforeComma.filter((child) => child.type !== 'space');
        const fallbackNodes = afterComma.filter((child) => child.type !== 'space');
        const primary = primaryNodes.length === 1 ? primaryNodes[0] : undefined;
        const soleFallback = fallbackNodes.length === 1 ? fallbackNodes[0] : undefined;
        if (
          !hasComment &&
          primary?.type === 'word' &&
          primary.value.startsWith('--') &&
          soleFallback &&
          soleFallback.sourceIndex === matchIndex &&
          soleFallback.sourceEndIndex === matchEndIndex &&
          (primary.value === targetToken || resolvePrimary?.(primary.value) === targetToken)
        ) {
          return { start: primary.sourceEndIndex, end: matchEndIndex };
        }
      }
    }
    const nested = walkRedundantFallback(
      node.nodes,
      matchIndex,
      matchEndIndex,
      targetToken,
      resolvePrimary,
    );
    if (nested) return nested;
  }
  return undefined;
}

/**
 * When fixing an unknown primary token in `var(--typo, var(--target))` makes it identical
 * to its sole `var(--target)` fallback, returns the range covering `--typo, var(--target)`
 * so callers replace it cleanly with `--target`.
 */
export function redundantFallbackAfterUnknownToken(
  value: string,
  refIndex: number,
  refEndIndex: number,
  targetToken: string,
): SpanRange | undefined {
  return walkRedundantFallbackAfterUnknown(
    valueParser(value).nodes,
    refIndex,
    refEndIndex,
    targetToken,
  );
}

function walkRedundantFallbackAfterUnknown(
  nodes: readonly valueParser.Node[],
  refIndex: number,
  refEndIndex: number,
  targetToken: string,
): SpanRange | undefined {
  for (const node of nodes) {
    if (node.type !== 'function') continue;
    if (node.value.toLowerCase() === 'var') {
      const commaIndex = node.nodes.findIndex(
        (child) => child.type === 'div' && child.value === ',',
      );
      if (commaIndex !== -1) {
        const beforeComma = node.nodes.slice(0, commaIndex);
        const afterComma = node.nodes.slice(commaIndex + 1);
        const hasComment =
          beforeComma.some((child) => child.type === 'comment') ||
          afterComma.some((child) => child.type === 'comment');
        const primaryNodes = beforeComma.filter((child) => child.type !== 'space');
        const fallbackNodes = afterComma.filter((child) => child.type !== 'space');
        const primary = primaryNodes.length === 1 ? primaryNodes[0] : undefined;
        const soleFallback = fallbackNodes.length === 1 ? fallbackNodes[0] : undefined;
        if (
          !hasComment &&
          primary?.type === 'word' &&
          primary.sourceIndex === refIndex &&
          primary.sourceEndIndex === refEndIndex &&
          soleFallback?.type === 'function' &&
          soleFallback.value.toLowerCase() === 'var'
        ) {
          const innerNodes = soleFallback.nodes.filter((child) => child.type !== 'space');
          const inner = innerNodes.length === 1 ? innerNodes[0] : undefined;
          if (inner?.type === 'word' && inner.value === targetToken) {
            return { start: refIndex, end: soleFallback.sourceEndIndex };
          }
        }
      }
    }
    const nested = walkRedundantFallbackAfterUnknown(
      node.nodes,
      refIndex,
      refEndIndex,
      targetToken,
    );
    if (nested) return nested;
  }
  return undefined;
}

/** Returns the fallback nodes after the first comma inside a `var(...)` function node. */
export function varFallbackNodes(node: valueParser.FunctionNode): valueParser.Node[] {
  const comma = node.nodes.findIndex((child) => child.type === 'div' && child.value === ',');
  return comma === -1 ? [] : node.nodes.slice(comma + 1);
}

function toMatch(node: valueParser.Node, source: string): ValueMatch {
  return {
    index: node.sourceIndex,
    endIndex: node.sourceEndIndex,
    text: source.slice(node.sourceIndex, node.sourceEndIndex),
  };
}
