import { CSS_WIDE_KEYWORDS } from './css-governance.js';
import {
  findLayoutAnimationViolations,
  layoutAnimationSuggestion,
} from './css-layout-animation.js';
import {
  findArbitraryMotionViolations,
  parseDurationMs,
  resolveDurationToken,
  resolveEasingTokenName,
} from './css-motion-governance.js';
import { messages, type TextSpan } from './findings.js';
import {
  decodeTailwindArbitrary,
  lastTopLevelColon,
  matchingBracket,
  parseUtility,
} from './tailwind.js';
import { splitTopLevelVariants } from './tailwind-layout-governance.js';
import type { EscapeFlags, RunState } from './tsx-ast.js';
import { findVarReferences, PLAIN_NUMBER_RE } from './values.js';

const DURATION_DELAY_UTILITIES = ['duration', 'delay'] as const;
const EASE_UTILITIES = ['ease'] as const;
const ANIMATE_UTILITIES = ['animate'] as const;
const SCROLL_UTILITIES = ['scroll'] as const;
const LAYOUT_MOTION_UTILITIES = ['will-change', 'transition'] as const;

const RAW_TAILWIND_EASE_MAP: Readonly<Record<string, string>> = {
  in: 'ease-in',
  out: 'ease-out',
  'in-out': 'ease-in-out',
};

const ARBITRARY_TAILWIND_ANIMATIONS: ReadonlySet<string> = new Set(['bounce', 'ping', 'pulse']);

const PAREN_VAR_RE = /^\((?:[a-z-]+:)?(--[A-Za-z0-9_-]+)\)$/;
const SOLE_VAR_RE = /^var\(\s*(--[A-Za-z0-9_-]+)\s*\)$/;
const MATH_FN_START_RE = /^(?:calc|min|max|clamp)\(/i;

export interface TailwindMotionOptions {
  readonly escapes?: EscapeFlags | undefined;
  readonly hasMotionReduceVariant?: boolean | undefined;
  readonly hasScrollReduceVariant?: boolean | undefined;
}

/** True when a Tailwind token itself carries a `motion-safe:` variant. */
export function hasTokenMotionSafeVariant(token: string): boolean {
  const variantEnd = lastTopLevelColon(token);
  if (variantEnd === -1) return false;
  return splitTopLevelVariants(token.slice(0, variantEnd)).some((v) => v.text === 'motion-safe');
}

interface ParsedMotionReduceUtility {
  readonly lowerBase: string;
  readonly arbitraryDecl: { readonly prop: string; readonly value: string } | undefined;
}

/**
 * Parses a standalone `motion-reduce:<utility>` token into its normalized utility base
 * and, for `[prop:value]` arbitrary declarations, its decoded lowercase property and value.
 */
function parseMotionReduceUtility(token: string): ParsedMotionReduceUtility | undefined {
  const variantEnd = lastTopLevelColon(token);
  if (variantEnd === -1) return undefined;
  const variants = splitTopLevelVariants(token.slice(0, variantEnd));
  if (variants.length !== 1 || variants[0]?.text !== 'motion-reduce') return undefined;

  let base = token.slice(variantEnd + 1);
  if (base.startsWith('!')) base = base.slice(1);
  if (base.endsWith('!')) base = base.slice(0, -1);
  const lowerBase = base.toLowerCase();

  let arbitraryDecl: { readonly prop: string; readonly value: string } | undefined;
  if (base.startsWith('[') && base.endsWith(']') && matchingBracket(base) === base.length - 1) {
    const inner = base.slice(1, -1);
    const colon = inner.indexOf(':');
    if (colon > 0) {
      arbitraryDecl = {
        prop: inner.slice(0, colon).trim().toLowerCase(),
        value: decodeTailwindArbitrary(inner.slice(colon + 1))
          .trim()
          .toLowerCase(),
      };
    }
  }
  return { lowerBase, arbitraryDecl };
}

/**
 * True when a class token unconditionally disables, pauses, or zeros CSS animation under
 * `motion-reduce:` (such as `motion-reduce:animate-none` or `motion-reduce:[animation:none]`).
 */
function isAnimationDisablingMotionReduceToken(token: string): boolean {
  const parsed = parseMotionReduceUtility(token);
  if (!parsed) return false;
  if (parsed.lowerBase === 'animate-none' || parsed.lowerBase === 'animate-[none]') return true;
  const decl = parsed.arbitraryDecl;
  if (!decl) return false;
  if (decl.prop === 'animation' || decl.prop === 'animation-name') return decl.value === 'none';
  if (decl.prop === 'animation-play-state') return decl.value === 'paused';
  if (decl.prop === 'animation-duration') return decl.value === '0ms' || decl.value === '0s';
  if (decl.prop === 'animation-iteration-count') return decl.value === '0';
  return false;
}

/** True when any token in a class list disables animation under `motion-reduce:`. */
export function hasMotionReduceVariant(tokens: readonly { readonly token: string }[]): boolean {
  return tokens.some(({ token }) => isAnimationDisablingMotionReduceToken(token));
}

function isScrollDisablingMotionReduceToken(token: string): boolean {
  const parsed = parseMotionReduceUtility(token);
  if (!parsed) return false;
  if (parsed.lowerBase === 'scroll-auto') return true;
  return parsed.arbitraryDecl?.prop === 'scroll-behavior' && parsed.arbitraryDecl.value === 'auto';
}

/** True when any token in a class list disables smooth scrolling under `motion-reduce:`. */
export function hasScrollReduceVariant(tokens: readonly { readonly token: string }[]): boolean {
  return tokens.some(({ token }) => isScrollDisablingMotionReduceToken(token));
}

/** Runs motion, layout-animation, and reduced-motion rules on one Tailwind class token. */
export function checkTailwindMotionGovernance(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
  options: TailwindMotionOptions = {},
): void {
  if (!options.escapes?.motion) {
    checkTailwindDurationOrDelay(run, span, token, index, tokenEnd);
    checkTailwindEase(run, span, token, index, tokenEnd);
    checkTailwindArbitraryAnimate(run, span, token, index, tokenEnd);
  }
  if (!options.escapes?.layoutAnimation) {
    checkTailwindLayoutAnimation(run, span, token, index, tokenEnd);
  }
  if (!options.escapes?.reducedMotion) {
    checkTailwindReducedMotion(run, span, token, index, tokenEnd, options.hasMotionReduceVariant);
    checkTailwindScrollSmooth(run, span, token, index, tokenEnd, options.hasScrollReduceVariant);
  }
}

function isGovernedDurationArbitrary(content: string, run: RunState): boolean {
  const lower = content.toLowerCase();
  if (lower === '0' || lower === '0ms' || lower === '0s' || CSS_WIDE_KEYWORDS.has(lower)) {
    return true;
  }
  const soleVar = SOLE_VAR_RE.exec(content);
  if (soleVar && soleVar[1]?.startsWith(run.context.tokenPrefix)) return true;
  if (MATH_FN_START_RE.test(content)) {
    const refs = findVarReferences(content);
    const hasBound = refs.some((ref) => ref.name.startsWith(run.context.tokenPrefix));
    if (
      hasBound &&
      findArbitraryMotionViolations('transition-duration', content, run.context).length === 0
    ) {
      return true;
    }
  }
  return false;
}

function checkTailwindDurationOrDelay(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
): void {
  const { collector, context } = run;
  if (!collector.wants('bound/no-arbitrary-motion')) return;
  const parsed = parseUtility(token, DURATION_DELAY_UTILITIES);
  if (!parsed || parsed.head.endsWith('-')) return;
  const allowAutofix = parsed.utility === 'duration';
  const fallbackSuggestion = `${parsed.head}${parsed.utility}-(${context.tokenPrefix}duration-*)${parsed.tail}`;

  if (parsed.arbitrary !== undefined) {
    const content = parsed.arbitrary.replace(/^(?:time|duration):/i, '').trim();
    if (isGovernedDurationArbitrary(content, run)) return;
    const ms = parseDurationMs(content);
    if (ms !== undefined && ms !== 0) {
      const resolved = resolveDurationToken(ms, context);
      const target = resolved.tokenName
        ? `${parsed.head}${parsed.utility}-[var(${resolved.tokenName})]${parsed.tail}`
        : fallbackSuggestion;
      collector.addInSpan(
        'bound/no-arbitrary-motion',
        messages.arbitraryMotionDuration(token, `class "${token}"`, context.tokenPrefix, target),
        span,
        index,
        tokenEnd,
        allowAutofix && resolved.fixable && resolved.tokenName ? target : undefined,
        target,
      );
      return;
    }
    collector.addInSpan(
      'bound/no-arbitrary-motion',
      messages.arbitraryMotionDuration(
        token,
        `class "${token}"`,
        context.tokenPrefix,
        fallbackSuggestion,
      ),
      span,
      index,
      tokenEnd,
      undefined,
      fallbackSuggestion,
    );
    return;
  }

  if (parsed.value.startsWith('(') && parsed.value.endsWith(')')) {
    const paren = PAREN_VAR_RE.exec(parsed.value);
    if (paren && paren[1]?.startsWith(context.tokenPrefix)) return;
    collector.addInSpan(
      'bound/no-arbitrary-motion',
      messages.arbitraryMotionDuration(
        token,
        `class "${token}"`,
        context.tokenPrefix,
        fallbackSuggestion,
      ),
      span,
      index,
      tokenEnd,
      undefined,
      fallbackSuggestion,
    );
    return;
  }

  const lower = parsed.value.toLowerCase();
  if (lower === '0' || CSS_WIDE_KEYWORDS.has(lower)) return;
  if (!PLAIN_NUMBER_RE.test(parsed.value)) return;
  const ms = Number(parsed.value);
  if (!Number.isFinite(ms) || ms === 0) return;

  const resolved = resolveDurationToken(ms, context);
  const target = resolved.tokenName
    ? `${parsed.head}${parsed.utility}-[var(${resolved.tokenName})]${parsed.tail}`
    : fallbackSuggestion;
  collector.addInSpan(
    'bound/no-arbitrary-motion',
    messages.arbitraryMotionDuration(token, `class "${token}"`, context.tokenPrefix, target),
    span,
    index,
    tokenEnd,
    allowAutofix && resolved.fixable && resolved.tokenName ? target : undefined,
    target,
  );
}

function checkTailwindEase(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
): void {
  const { collector, context } = run;
  if (!collector.wants('bound/no-arbitrary-motion')) return;
  const parsed = parseUtility(token, EASE_UTILITIES);
  if (!parsed || parsed.head.endsWith('-')) return;
  const fallbackSuggestion = `${parsed.head}ease-(${context.tokenPrefix}ease-*)${parsed.tail}`;

  if (parsed.arbitrary !== undefined) {
    const content = parsed.arbitrary.replace(/^(?:timing|easing):/i, '').trim();
    const lower = content.toLowerCase();
    if (lower === 'linear' || CSS_WIDE_KEYWORDS.has(lower)) return;
    const soleVar = SOLE_VAR_RE.exec(content);
    if (soleVar && soleVar[1]?.startsWith(context.tokenPrefix)) return;
    const tokenName = resolveEasingTokenName(content, context);
    const suggestion = tokenName
      ? `${parsed.head}ease-[var(${tokenName})]${parsed.tail}`
      : fallbackSuggestion;
    collector.addInSpan(
      'bound/no-arbitrary-motion',
      messages.arbitraryMotionEasing(token, `class "${token}"`, context.tokenPrefix, suggestion),
      span,
      index,
      tokenEnd,
      undefined,
      suggestion,
    );
    return;
  }

  if (parsed.value.startsWith('(') && parsed.value.endsWith(')')) {
    const paren = PAREN_VAR_RE.exec(parsed.value);
    if (paren && paren[1]?.startsWith(context.tokenPrefix)) return;
    collector.addInSpan(
      'bound/no-arbitrary-motion',
      messages.arbitraryMotionEasing(
        token,
        `class "${token}"`,
        context.tokenPrefix,
        fallbackSuggestion,
      ),
      span,
      index,
      tokenEnd,
      undefined,
      fallbackSuggestion,
    );
    return;
  }

  const lower = parsed.value.toLowerCase();
  if (lower === 'linear' || CSS_WIDE_KEYWORDS.has(lower)) return;
  const mappedCss = RAW_TAILWIND_EASE_MAP[lower];
  if (mappedCss === undefined) return;
  const tokenName = resolveEasingTokenName(mappedCss, context);
  const suggestion = tokenName
    ? `${parsed.head}ease-[var(${tokenName})]${parsed.tail}`
    : fallbackSuggestion;
  collector.addInSpan(
    'bound/no-arbitrary-motion',
    messages.arbitraryMotionEasing(token, `class "${token}"`, context.tokenPrefix, suggestion),
    span,
    index,
    tokenEnd,
    undefined,
    suggestion,
  );
}

function checkTailwindArbitraryAnimate(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
): void {
  const { collector, context } = run;
  if (!collector.wants('bound/no-arbitrary-motion')) return;
  const parsed = parseUtility(token, ANIMATE_UTILITIES);
  if (!parsed || parsed.head.endsWith('-')) return;
  const isFlagged =
    parsed.arbitrary !== undefined
      ? parsed.arbitrary.trim().toLowerCase() !== 'none'
      : ARBITRARY_TAILWIND_ANIMATIONS.has(parsed.value.toLowerCase());
  if (!isFlagged) return;
  collector.addInSpan(
    'bound/no-arbitrary-motion',
    messages.arbitraryMotionAnimation(token, `class "${token}"`, context.tokenPrefix),
    span,
    index,
    tokenEnd,
    undefined,
  );
}

function checkTailwindLayoutAnimation(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
): void {
  const { collector } = run;
  if (!collector.wants('bound/no-layout-animation')) return;
  const parsed = parseUtility(token, LAYOUT_MOTION_UTILITIES);
  if (!parsed || parsed.head.endsWith('-') || parsed.arbitrary === undefined) return;
  const content = parsed.arbitrary.replace(/^property:/i, '').trim();
  const mode = parsed.utility === 'will-change' ? 'will-change' : 'transition';
  for (const violation of findLayoutAnimationViolations(mode, content)) {
    const alternative = layoutAnimationSuggestion(violation.property);
    collector.addInSpan(
      'bound/no-layout-animation',
      messages.layoutAnimation(violation.property, `class "${token}"`, alternative),
      span,
      index,
      tokenEnd,
      undefined,
      alternative,
    );
  }
}

function checkTailwindReducedMotion(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
  hasReduceSibling?: boolean,
): void {
  const { collector } = run;
  if (!collector.wants('bound/require-reduced-motion')) return;
  const parsed = parseUtility(token, ANIMATE_UTILITIES);
  if (!parsed || parsed.head.endsWith('-')) return;
  const lower = parsed.value.toLowerCase();
  if (lower === 'none' || CSS_WIDE_KEYWORDS.has(lower)) return;
  if (parsed.arbitrary !== undefined && parsed.arbitrary.trim().toLowerCase() === 'none') return;
  if (hasTokenMotionSafeVariant(token) || hasReduceSibling) return;

  const suggestion = `motion-safe:${token}`;
  collector.addInSpan(
    'bound/require-reduced-motion',
    messages.requireReducedMotionTailwind(token),
    span,
    index,
    tokenEnd,
    undefined,
    suggestion,
  );
}

function checkTailwindScrollSmooth(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
  hasReduceSibling?: boolean,
): void {
  const { collector } = run;
  if (!collector.wants('bound/require-reduced-motion')) return;
  const parsed = parseUtility(token, SCROLL_UTILITIES);
  if (!parsed || parsed.head.endsWith('-') || parsed.arbitrary !== undefined) return;
  if (parsed.value.toLowerCase() !== 'smooth') return;
  if (hasTokenMotionSafeVariant(token) || hasReduceSibling) return;

  const suggestion = `motion-safe:${token}`;
  collector.addInSpan(
    'bound/require-reduced-motion',
    messages.requireReducedMotionScrollTailwind(token),
    span,
    index,
    tokenEnd,
    undefined,
    suggestion,
  );
}
