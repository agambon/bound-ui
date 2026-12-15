import { findVhUnits, isAllowedZIndexValue, vhSuggestion } from './css-governance.js';
import { WEIGHT_SCALE } from './css-motion-weight.js';
import { messages, type TextSpan } from './findings.js';
import { parseUtility } from './tailwind.js';
import {
  checkTailwindBreakpoints,
  checkTailwindPhysicalDirection,
  isHorizontalCenteringToken,
} from './tailwind-layout-governance.js';
import {
  checkTailwindMotionGovernance,
  hasMotionReduceVariant,
  hasScrollReduceVariant,
  hasTokenMotionSafeVariant,
} from './tailwind-motion-governance.js';
import type { EscapeFlags, RunState } from './tsx-ast.js';
import { PLAIN_NUMBER_RE } from './values.js';

export {
  hasMotionReduceVariant,
  hasScrollReduceVariant,
  hasTokenMotionSafeVariant,
  isHorizontalCenteringToken,
};

const Z_UTILITIES = ['z'] as const;
const SCREEN_VH_UTILITIES = ['min-h', 'max-h', 'h'] as const;
const ARBITRARY_VH_UTILITIES = [
  'grid-rows',
  'auto-rows',
  'min-h',
  'max-h',
  'basis',
  'flex',
  'h',
] as const;
const TRANSITION_UTILITIES = ['transition'] as const;
const FONT_UTILITIES = ['font'] as const;

const OFF_SCALE_TAILWIND_WEIGHTS: Readonly<
  Record<string, { readonly value: number; readonly nearest: string }>
> = {
  thin: { value: 100, nearest: 'font-normal' },
  extralight: { value: 200, nearest: 'font-normal' },
  light: { value: 300, nearest: 'font-normal' },
  extrabold: { value: 800, nearest: 'font-bold' },
  black: { value: 900, nearest: 'font-bold' },
};

const EXACT_TAILWIND_WEIGHT_SUFFIX: Readonly<Record<string, string>> = {
  '400': 'regular',
  normal: 'regular',
  '500': 'medium',
  '600': 'semibold',
  '700': 'bold',
  bold: 'bold',
};

const INTEGER_RE = /^\d+$/;
const PAREN_VAR_RE = /^\((?:[a-z-]+:)?(--[A-Za-z0-9_-]+)\)$/;

export interface TailwindGovernanceOptions {
  readonly hasCenteringTransform?: boolean | undefined;
  readonly hasMotionReduceVariant?: boolean | undefined;
  readonly hasScrollReduceVariant?: boolean | undefined;
  readonly skipPhysicalDirection?: boolean | undefined;
  readonly escapes?: EscapeFlags | undefined;
}

/** Runs all layout, motion, z-index, viewport, weight, and breakpoint governance rules on one class token. */
export function checkTailwindGovernanceToken(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
  options: TailwindGovernanceOptions = {},
): void {
  checkTailwindZIndex(run, span, token, index, tokenEnd);
  checkTailwindVh(run, span, token, index, tokenEnd);
  checkTailwindTransitionAll(run, span, token, index, tokenEnd);
  checkTailwindFontWeight(run, span, token, index, tokenEnd);
  if (!options.skipPhysicalDirection && !options.escapes?.physical) {
    checkTailwindPhysicalDirection(run, span, token, index, tokenEnd, options);
  }
  checkTailwindBreakpoints(run, span, token, index);
  checkTailwindMotionGovernance(run, span, token, index, tokenEnd, options);
}

function normalizeTailwindCalc(raw: string): string {
  return raw.replace(/\)([+-])(\d)/g, ') $1 $2').replace(/(\d)([+-])(var\()/gi, '$1 $2 $3');
}

function tailwindZIndexSuggestion(prefix: string): string {
  return `z-(${prefix}z-*)`;
}

function checkTailwindZIndex(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
): void {
  const { collector, context } = run;
  if (!collector.wants('bound/no-arbitrary-z-index')) return;
  const parsed = parseUtility(token, Z_UTILITIES);
  if (!parsed) return;
  const negative = parsed.head.endsWith('-');
  const zPrefix = `${context.tokenPrefix}z-`;

  if (parsed.arbitrary !== undefined) {
    const content = parsed.arbitrary.replace(/^(?:integer|number):/i, '').trim();
    const allowed = negative
      ? content === '0' || content === '1'
      : isAllowedZIndexValue(normalizeTailwindCalc(content), context.tokenPrefix);
    if (allowed) return;
    collector.addInSpan(
      'bound/no-arbitrary-z-index',
      messages.arbitraryZIndex(token, `class "${token}"`, context.tokenPrefix),
      span,
      index,
      tokenEnd,
      undefined,
      tailwindZIndexSuggestion(context.tokenPrefix),
    );
    return;
  }

  if (parsed.value.startsWith('(') && parsed.value.endsWith(')')) {
    const parenMatch = PAREN_VAR_RE.exec(parsed.value);
    if (!negative && parenMatch && parenMatch[1]?.startsWith(zPrefix)) return;
    collector.addInSpan(
      'bound/no-arbitrary-z-index',
      messages.arbitraryZIndex(token, `class "${token}"`, context.tokenPrefix),
      span,
      index,
      tokenEnd,
      undefined,
      tailwindZIndexSuggestion(context.tokenPrefix),
    );
    return;
  }

  if (!INTEGER_RE.test(parsed.value)) return;
  if (!negative && (parsed.value === '0' || parsed.value === '1')) return;
  if (negative && parsed.value === '1') return;

  collector.addInSpan(
    'bound/no-arbitrary-z-index',
    messages.arbitraryZIndex(token, `class "${token}"`, context.tokenPrefix),
    span,
    index,
    tokenEnd,
    undefined,
    tailwindZIndexSuggestion(context.tokenPrefix),
  );
}

function checkTailwindVh(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
): void {
  const { collector } = run;
  if (!collector.wants('bound/no-raw-vh')) return;
  const screenParsed = parseUtility(token, SCREEN_VH_UTILITIES);
  if (screenParsed && screenParsed.arbitrary === undefined && screenParsed.value === 'screen') {
    const dvh = `${screenParsed.head}${screenParsed.utility}-dvh${screenParsed.tail}`;
    const svh = `${screenParsed.head}${screenParsed.utility}-svh${screenParsed.tail}`;
    collector.addInSpan(
      'bound/no-raw-vh',
      messages.rawVh(token, `class "${token}"`),
      span,
      index,
      tokenEnd,
      undefined,
      `${dvh} | ${svh}`,
    );
    return;
  }

  const parsed = parseUtility(token, ARBITRARY_VH_UTILITIES);
  if (!parsed || parsed.arbitrary === undefined) return;
  const content = parsed.arbitrary.replace(/^[a-z-]+:/, '');
  const vhMatches = findVhUnits(content);
  if (vhMatches.length === 0) return;
  const firstMatch = vhMatches[0]!;
  collector.addInSpan(
    'bound/no-raw-vh',
    messages.rawVh(token, `class "${token}"`),
    span,
    index,
    tokenEnd,
    undefined,
    vhSuggestion(firstMatch.text),
  );
}

function checkTailwindTransitionAll(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
): void {
  const { collector } = run;
  if (!collector.wants('bound/no-transition-all')) return;
  const parsed = parseUtility(token, TRANSITION_UTILITIES);
  if (!parsed) return;
  if (parsed.arbitrary === undefined) {
    if (parsed.value !== 'all') return;
  } else {
    const segments = parsed.arbitrary.split(',').map((part) => part.trim().toLowerCase());
    if (!segments.includes('all')) return;
  }
  collector.addInSpan(
    'bound/no-transition-all',
    messages.transitionAll(`class "${token}"`, false),
    span,
    index,
    tokenEnd,
    undefined,
  );
}

function checkTailwindFontWeight(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
): void {
  const { collector, context } = run;
  if (!collector.wants('bound/no-off-scale-font-weight')) return;
  const parsed = parseUtility(token, FONT_UTILITIES);
  if (!parsed || parsed.head.endsWith('-')) return;

  if (parsed.arbitrary === undefined) {
    const offScale = OFF_SCALE_TAILWIND_WEIGHTS[parsed.value];
    if (!offScale) return;
    const suggestion = `${parsed.head}${offScale.nearest}${parsed.tail}`;
    collector.addInSpan(
      'bound/no-off-scale-font-weight',
      messages.offScaleFontWeight(token, `class "${token}"`, context.tokenPrefix, suggestion),
      span,
      index,
      tokenEnd,
      undefined,
      suggestion,
    );
    return;
  }

  const content = parsed.arbitrary
    .replace(/^(?:weight|number):/, '')
    .trim()
    .toLowerCase();
  const numeric = PLAIN_NUMBER_RE.test(content) ? Number(content) : undefined;
  const isWeightLiteral =
    (numeric !== undefined && numeric >= 1 && numeric <= 1000) ||
    content === 'normal' ||
    content === 'bold';
  if (!isWeightLiteral) return;

  const exactKey = numeric !== undefined && Number.isInteger(numeric) ? String(numeric) : content;
  let suffix = EXACT_TAILWIND_WEIGHT_SUFFIX[exactKey];
  if (suffix === undefined) {
    const target = numeric ?? 400;
    let nearest = WEIGHT_SCALE[0]!;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const entry of WEIGHT_SCALE) {
      const tokenValue =
        context.tokenWeight?.get(`${context.tokenPrefix}weight-${entry.suffix}`) ?? entry.value;
      const dist = Math.abs(tokenValue - target);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = entry;
      }
    }
    suffix = nearest.suffix;
  }

  // Emit suggestion-only recommending a governed weight token rather than un-governed font-bold.
  const tokenName = `${context.tokenPrefix}weight-${suffix}`;
  const suggestion = `${parsed.head}font-(${tokenName})${parsed.tail}`;
  collector.addInSpan(
    'bound/no-off-scale-font-weight',
    messages.offScaleFontWeight(token, `class "${token}"`, context.tokenPrefix, suggestion),
    span,
    index,
    tokenEnd,
    undefined,
    suggestion,
  );
}
