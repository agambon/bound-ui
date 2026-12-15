import type { Declaration, Document, Root, Rule } from 'postcss';
import valueParser from 'postcss-value-parser';
import { CSS_WIDE_KEYWORDS, varFirstName } from './css-governance.js';
import { hasCssEscapeComment, parseDurationMs } from './css-motion-governance.js';
import { splitMotionCommas } from './css-motion-math.js';
import {
  hasDualReducedMotionOverride,
  hasDualScrollBehaviorOverride,
  hasOnlyZeroInReducedDurationTokens,
  hasRawNonZeroTime,
  isInsideKeyframes,
  matchesMediaAncestor,
  MEDIA_NO_PREF_RE,
  MEDIA_REDUCE_RE,
  resolveRuleSelectors,
} from './css-reduced-motion-overrides.js';
import { FindingCollector, messages, type TextSpan } from './findings.js';
import type { LintRuleContext } from './index.js';
import { advance } from './positions.js';
import { PLAIN_NUMBER_RE } from './values.js';

const DATA_MOTION_EXEMPT_RE = /\[data-motion\s*=\s*(?:["']?)(?:reduced|none)(?:["']?)\]/i;

const ANIMATION_NON_NAME_KEYWORDS: ReadonlySet<string> = new Set([
  'none',
  'linear',
  'ease',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'step-start',
  'step-end',
  'infinite',
  'normal',
  'reverse',
  'alternate',
  'alternate-reverse',
  'forwards',
  'backwards',
  'both',
  'running',
  'paused',
  'inherit',
  'initial',
  'unset',
  'revert',
  'revert-layer',
]);

function isInactiveSegment(prop: string, seg: readonly valueParser.Node[]): boolean {
  if (seg.length === 0) return true;
  if (seg.length === 1 && seg[0]?.type === 'word') {
    const lower = seg[0].value.toLowerCase();
    if (lower === 'none' || CSS_WIDE_KEYWORDS.has(lower)) return true;
  }
  if (prop === 'animation') {
    const hasName = seg.some((node) => {
      if (node.type === 'string') return true;
      if (node.type === 'function' && node.value.toLowerCase() === 'var') {
        const name = varFirstName(node);
        if (!name) return false;
        const lower = name.toLowerCase();
        return (
          !lower.includes('duration') &&
          !lower.includes('delay') &&
          !lower.includes('ease') &&
          !lower.includes('easing')
        );
      }
      if (node.type !== 'word') return false;
      const lower = node.value.toLowerCase();
      if (ANIMATION_NON_NAME_KEYWORDS.has(lower)) return false;
      if (PLAIN_NUMBER_RE.test(lower) || parseDurationMs(node.value) !== undefined) return false;
      return true;
    });
    if (!hasName) return true;
  }
  return false;
}

/** True when an `animation` or `animation-name` value only disables or inherits animations. */
export function isInactiveAnimationValue(prop: string, text: string): boolean {
  const lowerProp = prop.toLowerCase();
  const segments = splitMotionCommas(valueParser(text).nodes);
  return segments.every((seg) => isInactiveSegment(lowerProp, seg));
}

/**
 * True when every active segment in an `animation` shorthand or `animation-duration` value
 * uses only zero-in-reduced duration tokens and contains no raw non-zero duration literal.
 */
export function hasGovernedAnimationDuration(
  prop: string,
  text: string,
  context: LintRuleContext,
): boolean {
  const lowerProp = prop.toLowerCase();
  const segments = splitMotionCommas(valueParser(text).nodes);
  let sawActive = false;
  for (const seg of segments) {
    if (lowerProp === 'animation' && isInactiveSegment('animation', seg)) continue;
    if (seg.length === 0) continue;
    sawActive = true;
    if (hasRawNonZeroTime(seg)) return false;
    if (!hasOnlyZeroInReducedDurationTokens(seg, context)) return false;
  }
  return sawActive;
}

/** Removes `:not(...)` balanced groups so negated `[data-motion="reduced"]` is never misread. */
function stripNotPseudos(selector: string): string {
  let out = '';
  let i = 0;
  while (i < selector.length) {
    if (selector.slice(i, i + 5).toLowerCase() === ':not(') {
      let depth = 1;
      i += 5;
      while (i < selector.length && depth > 0) {
        if (selector[i] === '(') depth += 1;
        else if (selector[i] === ')') depth -= 1;
        i += 1;
      }
      continue;
    }
    out += selector[i];
    i += 1;
  }
  return out;
}

function ruleDurationsAreGoverned(
  rule: Rule,
  decl: Declaration,
  context: LintRuleContext,
): boolean {
  const prop = decl.prop.toLowerCase();
  const siblings = rule.nodes;
  const declIndex = siblings.indexOf(decl);

  let lastDurationDecl: Declaration | undefined;
  let lastDurationIndex = -1;
  for (let i = 0; i < siblings.length; i += 1) {
    const node = siblings[i];
    if (node?.type === 'decl' && node.prop.toLowerCase() === 'animation-duration') {
      lastDurationDecl = node;
      lastDurationIndex = i;
    }
  }

  if (prop === 'animation-name') {
    return (
      lastDurationDecl !== undefined &&
      hasGovernedAnimationDuration('animation-duration', lastDurationDecl.value, context)
    );
  }

  // `animation` shorthand: reject immediately if the shorthand carries any raw non-zero time.
  const parsed = valueParser(decl.value).nodes;
  if (hasRawNonZeroTime(parsed)) return false;

  // A later `animation-duration` overrides the shorthand's duration slot.
  if (lastDurationDecl !== undefined && lastDurationIndex > declIndex) {
    return hasGovernedAnimationDuration('animation-duration', lastDurationDecl.value, context);
  }
  return hasGovernedAnimationDuration('animation', decl.value, context);
}

function reportReducedMotionDecl(
  collector: FindingCollector,
  decl: Declaration,
  message: string,
): void {
  const start = decl.source?.start;
  if (!start) return;
  const declStart = { line: start.line, column: start.column };
  const between = decl.raws.between ?? ':';
  const valText =
    decl.raws.value && decl.raws.value.value === decl.value ? decl.raws.value.raw : decl.value;
  const end = advance(declStart, decl.prop + between + valText);
  collector.add('bound/require-reduced-motion', message, declStart, end);
}

/** Evaluates `bound/require-reduced-motion` across all CSS rules and `@view-transition` blocks. */
export function checkReducedMotionRoot(
  collector: FindingCollector,
  root: Root | Document,
  context: LintRuleContext,
): void {
  if (!collector.wants('bound/require-reduced-motion')) return;
  root.walkRules((rule) => {
    if (isInsideKeyframes(rule)) return;
    if (matchesMediaAncestor(rule, MEDIA_REDUCE_RE)) return;
    if (matchesMediaAncestor(rule, MEDIA_NO_PREF_RE)) return;
    if (hasCssEscapeComment(rule, 'reduced-motion')) return;

    const selectors = resolveRuleSelectors(rule);
    if (
      selectors.length > 0 &&
      selectors.every((sel) => DATA_MOTION_EXEMPT_RE.test(stripNotPseudos(sel)))
    ) {
      return;
    }

    const animDecls = rule.nodes.filter(
      (node): node is Declaration =>
        node.type === 'decl' &&
        (node.prop.toLowerCase() === 'animation' || node.prop.toLowerCase() === 'animation-name') &&
        !isInactiveAnimationValue(node.prop, node.value),
    );
    if (animDecls.length > 0 && !hasDualReducedMotionOverride(selectors, root, context)) {
      for (const decl of animDecls) {
        if (hasCssEscapeComment(decl, 'reduced-motion')) continue;
        if (ruleDurationsAreGoverned(rule, decl, context)) continue;
        reportReducedMotionDecl(
          collector,
          decl,
          messages.requireReducedMotion(`"${decl.prop}"`, context.tokenPrefix),
        );
      }
    }

    let lastScrollDecl: Declaration | undefined;
    for (const node of rule.nodes) {
      if (node.type === 'decl' && node.prop.toLowerCase() === 'scroll-behavior') {
        lastScrollDecl = node;
      }
    }
    if (
      lastScrollDecl &&
      lastScrollDecl.value.trim().toLowerCase() === 'smooth' &&
      !hasCssEscapeComment(lastScrollDecl, 'reduced-motion') &&
      !hasDualScrollBehaviorOverride(selectors, root)
    ) {
      reportReducedMotionDecl(
        collector,
        lastScrollDecl,
        messages.requireReducedMotionScrollCss(`"${lastScrollDecl.prop}"`),
      );
    }
  });

  root.walkAtRules(/^view-transition$/i, (atRule) => {
    if (matchesMediaAncestor(atRule, MEDIA_REDUCE_RE)) return;
    if (matchesMediaAncestor(atRule, MEDIA_NO_PREF_RE)) return;
    if (hasCssEscapeComment(atRule, 'reduced-motion')) return;

    let lastNavDecl: Declaration | undefined;
    atRule.walkDecls((decl) => {
      if (decl.prop.toLowerCase() === 'navigation') lastNavDecl = decl;
    });
    if (!lastNavDecl || lastNavDecl.value.trim().toLowerCase() !== 'auto') return;
    if (hasCssEscapeComment(lastNavDecl, 'reduced-motion')) return;
    reportReducedMotionDecl(
      collector,
      lastNavDecl,
      messages.requireReducedMotionViewTransitionCss(),
    );
  });
}

/** Evaluates `bound/require-reduced-motion` for inline JSX `style` objects and `style="..."` strings. */
export function checkInlineReducedMotion(
  collector: FindingCollector,
  prop: string,
  displayProp: string,
  span: TextSpan,
  context: LintRuleContext,
  siblingDurationText?: string,
  decl?: Declaration,
): void {
  if (!collector.wants('bound/require-reduced-motion')) return;
  if (decl && hasCssEscapeComment(decl, 'reduced-motion')) return;
  const lowerProp = prop.toLowerCase();
  if (lowerProp === 'scroll-behavior') {
    if (span.text.trim().toLowerCase() !== 'smooth') return;
    collector.addInSpan(
      'bound/require-reduced-motion',
      messages.requireReducedMotionScrollInline(displayProp),
      span,
      0,
      span.text.length,
      undefined,
    );
    return;
  }
  if (lowerProp !== 'animation' && lowerProp !== 'animation-name') return;
  if (isInactiveAnimationValue(lowerProp, span.text)) return;

  if (lowerProp === 'animation') {
    const parsed = valueParser(span.text).nodes;
    if (!hasRawNonZeroTime(parsed)) {
      if (siblingDurationText !== undefined) {
        if (hasGovernedAnimationDuration('animation-duration', siblingDurationText, context))
          return;
      } else if (hasGovernedAnimationDuration('animation', span.text, context)) {
        return;
      }
    }
  } else if (
    siblingDurationText !== undefined &&
    hasGovernedAnimationDuration('animation-duration', siblingDurationText, context)
  ) {
    return;
  }

  collector.addInSpan(
    'bound/require-reduced-motion',
    messages.requireReducedMotionInline(displayProp, context.tokenPrefix),
    span,
    0,
    span.text.length,
    undefined,
  );
}
