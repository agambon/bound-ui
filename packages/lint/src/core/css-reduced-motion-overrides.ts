import type { AtRule, Declaration, Document, Node, Root, Rule } from 'postcss';
import valueParser from 'postcss-value-parser';
import { CSS_WIDE_KEYWORDS, varFirstName } from './css-governance.js';
import { isMotionCustomProperty, parseDurationMs } from './css-motion-governance.js';
import { MOTION_MATH_FUNCTIONS, splitMotionCommas } from './css-motion-math.js';
import { isSameElementSuffix, splitTopLevelSelectors } from './css-transition.js';
import type { LintRuleContext } from './index.js';
import {
  COMPACT_TIME_RE,
  OPAQUE_FUNCTIONS,
  PLAIN_NUMBER_RE,
  RAW_EASING_FUNCTIONS,
  varFallbackNodes,
} from './values.js';

export const KEYFRAMES_NAME_RE = /^(?:-\w+-)?keyframes$/i;
export const MEDIA_REDUCE_RE = /\bprefers-reduced-motion\s*:\s*reduce\b/i;
export const MEDIA_NO_PREF_RE = /\bprefers-reduced-motion\s*:\s*no-preference\b/i;
export const MEDIA_NOT_PREFIX_RE = /\bnot\s+(?:all\s+and\s+)?\([^)]*prefers-reduced-motion/i;

const REDUCED_MOTION_OVERRIDE_PROPS: ReadonlySet<string> = new Set([
  'animation',
  'animation-name',
  'animation-duration',
  'animation-play-state',
  'animation-iteration-count',
]);

const HOST_PREFIX = '(?::root|html|\\*)?';
const ATTR_REDUCED = '\\[data-motion\\s*=\\s*(?:"reduced"|\'reduced\'|reduced)\\]';
const ATTR_NONE = '\\[data-motion\\s*=\\s*(?:"none"|\'none\'|none)\\]';
const ATTR_FULL = '\\[data-motion\\s*=\\s*(?:"full"|\'full\'|full)\\]';
const ATTR_FULL_OR_NONE =
  '\\[data-motion\\s*=\\s*(?:"(?:full|none)"|\'(?:full|none)\'|full|none)\\]';

function wrapGlobalScope(scopePattern: string): RegExp {
  return new RegExp(
    `^(?::global\\(\\s*${scopePattern}\\s*\\)|${scopePattern})(?:\\s*>\\s*|\\s+)(.+)$`,
    'i',
  );
}

const DATA_MOTION_REDUCED_ANCESTOR_RE = wrapGlobalScope(`${HOST_PREFIX}${ATTR_REDUCED}`);
const DATA_MOTION_NONE_ANCESTOR_RE = wrapGlobalScope(`${HOST_PREFIX}${ATTR_NONE}`);
const DATA_MOTION_NOT_FULL_ANCESTOR_RE = wrapGlobalScope(
  `${HOST_PREFIX}\\[data-motion\\]:not\\(\\s*${ATTR_FULL}\\s*\\)`,
);
const DATA_MOTION_IS_BOTH_ANCESTOR_RE = wrapGlobalScope(
  `${HOST_PREFIX}:(?:is|where)\\(\\s*(?:${HOST_PREFIX}${ATTR_REDUCED}\\s*,\\s*${HOST_PREFIX}${ATTR_NONE}|${HOST_PREFIX}${ATTR_NONE}\\s*,\\s*${HOST_PREFIX}${ATTR_REDUCED})\\s*\\)`,
);
const MEDIA_NOT_FULL_ANCESTOR_RE = wrapGlobalScope(
  `(?::root|html|\\*)(?::not\\(\\s*${ATTR_FULL_OR_NONE}\\s*\\))+`,
);

function wrapRootScope(scopePattern: string): RegExp {
  return new RegExp(`^(?::global\\(\\s*${scopePattern}\\s*\\)|${scopePattern})$`, 'i');
}

const ROOT_PREFIX = '(?::root|html)?';
const ROOT_DATA_MOTION_REDUCED_RE = wrapRootScope(`${ROOT_PREFIX}${ATTR_REDUCED}`);
const ROOT_DATA_MOTION_NONE_RE = wrapRootScope(`${ROOT_PREFIX}${ATTR_NONE}`);
const ROOT_DATA_MOTION_NOT_FULL_RE = wrapRootScope(
  `${ROOT_PREFIX}\\[data-motion\\]:not\\(\\s*${ATTR_FULL}\\s*\\)`,
);
const ROOT_DATA_MOTION_IS_BOTH_RE = wrapRootScope(
  `${ROOT_PREFIX}:(?:is|where)\\(\\s*(?:${ROOT_PREFIX}${ATTR_REDUCED}\\s*,\\s*${ROOT_PREFIX}${ATTR_NONE}|${ROOT_PREFIX}${ATTR_NONE}\\s*,\\s*${ROOT_PREFIX}${ATTR_REDUCED})\\s*\\)`,
);
const ROOT_MEDIA_NOT_FULL_RE = wrapRootScope(
  `(?::root|html)(?::not\\(\\s*${ATTR_FULL_OR_NONE}\\s*\\))+`,
);

export function isInsideKeyframes(node: Node): boolean {
  let parent: Node | undefined = node.parent;
  while (parent) {
    if (parent.type === 'atrule' && KEYFRAMES_NAME_RE.test((parent as AtRule).name)) return true;
    parent = parent.parent;
  }
  return false;
}

export function matchesMediaAncestor(node: Node, featureRe: RegExp): boolean {
  let parent: Node | undefined = node.parent;
  while (parent) {
    if (parent.type === 'atrule' && (parent as AtRule).name.toLowerCase() === 'media') {
      const params = (parent as AtRule).params;
      if (featureRe.test(params) && !MEDIA_NOT_PREFIX_RE.test(params)) return true;
    }
    parent = parent.parent;
  }
  return false;
}

function combineNestedSelectors(parents: readonly string[], children: readonly string[]): string[] {
  if (parents.length === 0) return [...children];
  const out: string[] = [];
  for (const parent of parents) {
    for (const child of children) {
      const combined = child.includes('&') ? child.replace(/&/g, parent) : `${parent} ${child}`;
      out.push(combined.trim().replace(/\s+/g, ' '));
    }
  }
  return out;
}

export function resolveRuleSelectors(rule: Rule): string[] {
  const chain: Rule[] = [];
  let current: Node | undefined = rule;
  while (current) {
    if (current.type === 'rule') chain.push(current as Rule);
    current = current.parent;
  }
  chain.reverse();
  let selectors: string[] = [];
  for (const entry of chain) {
    selectors = combineNestedSelectors(selectors, splitTopLevelSelectors(entry.selector));
  }
  return selectors;
}

/** True when any raw non-zero time literal appears in `nodes` (including inside `var()` fallbacks). */
export function hasRawNonZeroTime(nodes: readonly valueParser.Node[], inMath = false): boolean {
  for (const node of nodes) {
    if (node.type === 'word') {
      if (node.value.startsWith('--')) continue;
      const ms = parseDurationMs(node.value);
      if (ms !== undefined) {
        if (ms !== 0) return true;
        continue;
      }
      if (inMath) {
        for (const match of node.value.matchAll(COMPACT_TIME_RE)) {
          const compactMs = parseDurationMs(match[0]);
          if (compactMs !== undefined && compactMs !== 0) return true;
        }
      }
    } else if (node.type === 'function') {
      const fn = node.value.toLowerCase();
      if (fn === 'var') {
        if (hasRawNonZeroTime(varFallbackNodes(node), inMath)) return true;
      } else if (!OPAQUE_FUNCTIONS.has(fn) && !RAW_EASING_FUNCTIONS.has(fn)) {
        if (hasRawNonZeroTime(node.nodes, inMath || MOTION_MATH_FUNCTIONS.has(fn))) return true;
      }
    }
  }
  return false;
}

interface DurationTokenScan {
  sawZeroToken: boolean;
  sawNonZeroDurationToken: boolean;
}

function scanZeroInReducedTokens(
  nodes: readonly valueParser.Node[],
  context: LintRuleContext,
  allowCredit: boolean,
  state: DurationTokenScan,
): void {
  const durationPrefix = `${context.tokenPrefix}duration-`;
  for (const node of nodes) {
    if (node.type !== 'function') continue;
    const fn = node.value.toLowerCase();
    if (fn === 'var') {
      const name = varFirstName(node);
      if (name !== undefined) {
        if (context.zeroInReducedDurationTokens.has(name)) {
          if (allowCredit) state.sawZeroToken = true;
        } else if (name.startsWith(durationPrefix)) {
          state.sawNonZeroDurationToken = true;
        }
      }
      scanZeroInReducedTokens(varFallbackNodes(node), context, false, state);
    } else if (fn === '' || MOTION_MATH_FUNCTIONS.has(fn)) {
      scanZeroInReducedTokens(node.nodes, context, allowCredit, state);
    }
  }
}

/**
 * True when `nodes` references at least one duration token in `context.zeroInReducedDurationTokens`
 * and every referenced `<prefix>duration-*` token collapses to 0ms/0s in both `reduced` and `none`.
 */
export function hasOnlyZeroInReducedDurationTokens(
  nodes: readonly valueParser.Node[],
  context: LintRuleContext,
): boolean {
  const state: DurationTokenScan = { sawZeroToken: false, sawNonZeroDurationToken: false };
  scanZeroInReducedTokens(nodes, context, true, state);
  return state.sawZeroToken && !state.sawNonZeroDurationToken;
}

function isDisablingDurationSegment(
  seg: readonly valueParser.Node[],
  context: LintRuleContext,
): boolean {
  if (seg.length === 0) return false;
  if (seg.length === 1 && seg[0]?.type === 'word') {
    return parseDurationMs(seg[0].value) === 0;
  }
  return !hasRawNonZeroTime(seg) && hasOnlyZeroInReducedDurationTokens(seg, context);
}

function isDisablingShorthandSegment(
  seg: readonly valueParser.Node[],
  context: LintRuleContext,
): boolean {
  if (seg.length === 0) return false;
  if (seg.length === 1 && seg[0]?.type === 'word') {
    const lower = seg[0].value.toLowerCase();
    if (lower === 'none') return true;
    if (CSS_WIDE_KEYWORDS.has(lower)) return false;
  }
  const hasPaused = seg.some((n) => n.type === 'word' && n.value.toLowerCase() === 'paused');
  if (hasPaused) return true;
  const hasZeroCount = seg.some(
    (n) => n.type === 'word' && PLAIN_NUMBER_RE.test(n.value) && Number(n.value) === 0,
  );
  if (hasZeroCount) return true;

  const durationPrefix = `${context.tokenPrefix}duration-`;
  for (const node of seg) {
    if (node.type === 'word') {
      const ms = parseDurationMs(node.value);
      if (ms !== undefined) return ms === 0;
    } else if (node.type === 'function') {
      const fn = node.value.toLowerCase();
      if (fn === 'var') {
        const name = varFirstName(node);
        if (
          name !== undefined &&
          (name.startsWith(durationPrefix) || isMotionCustomProperty(name) === 'duration')
        ) {
          return !hasRawNonZeroTime([node]) && hasOnlyZeroInReducedDurationTokens([node], context);
        }
      } else if (MOTION_MATH_FUNCTIONS.has(fn)) {
        return !hasRawNonZeroTime([node]) && hasOnlyZeroInReducedDurationTokens([node], context);
      }
    }
  }
  return false;
}

function isReducedMotionOverrideDecl(decl: Declaration, context: LintRuleContext): boolean {
  const prop = decl.prop.toLowerCase();
  if (!REDUCED_MOTION_OVERRIDE_PROPS.has(prop)) return false;
  const segments = splitMotionCommas(valueParser(decl.value).nodes);
  if (segments.length === 0 || segments.some((seg) => seg.length === 0)) return false;

  if (prop === 'animation-name') {
    return segments.every(
      (seg) => seg.length === 1 && seg[0]?.type === 'word' && seg[0].value.toLowerCase() === 'none',
    );
  }
  if (prop === 'animation-play-state') {
    return segments.every(
      (seg) =>
        seg.length === 1 && seg[0]?.type === 'word' && seg[0].value.toLowerCase() === 'paused',
    );
  }
  if (prop === 'animation-iteration-count') {
    return segments.every(
      (seg) =>
        seg.length === 1 &&
        seg[0]?.type === 'word' &&
        PLAIN_NUMBER_RE.test(seg[0].value) &&
        Number(seg[0].value) === 0,
    );
  }
  if (prop === 'animation-duration') {
    return segments.every((seg) => isDisablingDurationSegment(seg, context));
  }
  return segments.every((seg) => isDisablingShorthandSegment(seg, context));
}

function ruleDeclaresReducedOverride(rule: Rule, context: LintRuleContext): boolean {
  const lastByProp = new Map<string, Declaration>();
  for (const node of rule.nodes) {
    if (node.type !== 'decl') continue;
    const prop = node.prop.toLowerCase();
    if (!REDUCED_MOTION_OVERRIDE_PROPS.has(prop)) continue;
    if (prop === 'animation') lastByProp.clear();
    lastByProp.set(prop, node);
  }
  for (const decl of lastByProp.values()) {
    if (isReducedMotionOverrideDecl(decl, context)) return true;
  }
  return false;
}

function cleanAncestorTarget(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (trimmed.length === 0) return undefined;
  const first = trimmed[0];
  if (first === '+' || first === '~' || first === '>') return undefined;
  return trimmed;
}

interface DataMotionOverrideTarget {
  readonly mode: 'reduced' | 'none' | 'both';
  readonly target: string;
}

function extractDataMotionOverride(selector: string): DataMotionOverrideTarget | undefined {
  const notFull = DATA_MOTION_NOT_FULL_ANCESTOR_RE.exec(selector);
  if (notFull) {
    const target = cleanAncestorTarget(notFull[1]);
    return target === undefined ? undefined : { mode: 'both', target };
  }
  const isBoth = DATA_MOTION_IS_BOTH_ANCESTOR_RE.exec(selector);
  if (isBoth) {
    const target = cleanAncestorTarget(isBoth[1]);
    return target === undefined ? undefined : { mode: 'both', target };
  }
  const reduced = DATA_MOTION_REDUCED_ANCESTOR_RE.exec(selector);
  if (reduced) {
    const target = cleanAncestorTarget(reduced[1]);
    return target === undefined ? undefined : { mode: 'reduced', target };
  }
  const none = DATA_MOTION_NONE_ANCESTOR_RE.exec(selector);
  if (none) {
    const target = cleanAncestorTarget(none[1]);
    return target === undefined ? undefined : { mode: 'none', target };
  }
  return undefined;
}

function extractMediaReduceTarget(selector: string): string | undefined {
  const match = MEDIA_NOT_FULL_ANCESTOR_RE.exec(selector);
  return match ? cleanAncestorTarget(match[1]) : undefined;
}

interface ReducedMotionOverrides {
  readonly mediaReduce: ReadonlySet<string>;
  readonly dataMotionReduced: ReadonlySet<string>;
  readonly dataMotionNone: ReadonlySet<string>;
}

const overridesCache = new WeakMap<Node, WeakMap<LintRuleContext, ReducedMotionOverrides>>();

function getReducedMotionOverrides(
  root: Root | Document,
  context: LintRuleContext,
): ReducedMotionOverrides {
  let byContext = overridesCache.get(root);
  const cached = byContext?.get(context);
  if (cached) return cached;

  const mediaReduce = new Set<string>();
  const dataMotionReduced = new Set<string>();
  const dataMotionNone = new Set<string>();

  root.walkRules((rule) => {
    if (isInsideKeyframes(rule) || !ruleDeclaresReducedOverride(rule, context)) return;
    const selectors = resolveRuleSelectors(rule);
    if (matchesMediaAncestor(rule, MEDIA_REDUCE_RE)) {
      for (const sel of selectors) {
        if (sel.length === 0) continue;
        mediaReduce.add(sel);
        const scopedTarget = extractMediaReduceTarget(sel);
        if (scopedTarget !== undefined) mediaReduce.add(scopedTarget);
      }
    }
    for (const sel of selectors) {
      const override = extractDataMotionOverride(sel);
      if (override === undefined) continue;
      if (override.mode === 'reduced' || override.mode === 'both') {
        dataMotionReduced.add(override.target);
      }
      if (override.mode === 'none' || override.mode === 'both') {
        dataMotionNone.add(override.target);
      }
    }
  });

  const result: ReducedMotionOverrides = { mediaReduce, dataMotionReduced, dataMotionNone };
  if (!byContext) {
    byContext = new WeakMap();
    overridesCache.set(root, byContext);
  }
  byContext.set(context, result);
  return result;
}

function selectorCoveredBy(selector: string, overrides: ReadonlySet<string>): boolean {
  for (const base of overrides) {
    if (base === '*') return true;
    if (selector === base) return true;
    if (selector.startsWith(base) && isSameElementSuffix(selector.slice(base.length))) {
      return true;
    }
  }
  return false;
}

/**
 * True when every selector in `selectors` has a valid disabling override under
 * `@media (prefers-reduced-motion: reduce)` AND under both `[data-motion="reduced"]`
 * and `[data-motion="none"]` (or `[data-motion]:not([data-motion="full"])`).
 */
export function hasDualReducedMotionOverride(
  selectors: readonly string[],
  root: Root | Document,
  context: LintRuleContext,
): boolean {
  if (selectors.length === 0) return false;
  const { mediaReduce, dataMotionReduced, dataMotionNone } = getReducedMotionOverrides(
    root,
    context,
  );
  if (mediaReduce.size === 0 || dataMotionReduced.size === 0 || dataMotionNone.size === 0) {
    return false;
  }
  return selectors.every(
    (sel) =>
      selectorCoveredBy(sel, mediaReduce) &&
      selectorCoveredBy(sel, dataMotionReduced) &&
      selectorCoveredBy(sel, dataMotionNone),
  );
}

function ruleDeclaresScrollBehaviorAuto(rule: Rule): boolean {
  let lastDecl: Declaration | undefined;
  for (const node of rule.nodes) {
    if (node.type === 'decl' && node.prop.toLowerCase() === 'scroll-behavior') {
      lastDecl = node;
    }
  }
  return lastDecl !== undefined && lastDecl.value.trim().toLowerCase() === 'auto';
}

function extractRootDataMotionMode(selector: string): 'reduced' | 'none' | 'both' | undefined {
  if (ROOT_DATA_MOTION_NOT_FULL_RE.test(selector) || ROOT_DATA_MOTION_IS_BOTH_RE.test(selector)) {
    return 'both';
  }
  if (ROOT_DATA_MOTION_REDUCED_RE.test(selector)) return 'reduced';
  if (ROOT_DATA_MOTION_NONE_RE.test(selector)) return 'none';
  return undefined;
}

const scrollOverridesCache = new WeakMap<Node, ReducedMotionOverrides>();

function getScrollBehaviorOverrides(root: Root | Document): ReducedMotionOverrides {
  const cached = scrollOverridesCache.get(root);
  if (cached) return cached;

  const mediaReduce = new Set<string>();
  const dataMotionReduced = new Set<string>();
  const dataMotionNone = new Set<string>();

  root.walkRules((rule) => {
    if (isInsideKeyframes(rule) || !ruleDeclaresScrollBehaviorAuto(rule)) return;
    const selectors = resolveRuleSelectors(rule);
    if (matchesMediaAncestor(rule, MEDIA_REDUCE_RE)) {
      for (const sel of selectors) {
        if (sel.length === 0) continue;
        mediaReduce.add(sel);
        const lower = sel.toLowerCase();
        if (lower === 'html' || lower === ':root' || ROOT_MEDIA_NOT_FULL_RE.test(sel)) {
          mediaReduce.add('html');
          mediaReduce.add(':root');
        }
        const scopedTarget = extractMediaReduceTarget(sel);
        if (scopedTarget !== undefined) mediaReduce.add(scopedTarget);
      }
    }
    for (const sel of selectors) {
      const override = extractDataMotionOverride(sel);
      if (override !== undefined) {
        if (override.mode === 'reduced' || override.mode === 'both') {
          dataMotionReduced.add(override.target);
        }
        if (override.mode === 'none' || override.mode === 'both') {
          dataMotionNone.add(override.target);
        }
        continue;
      }
      const rootMode = extractRootDataMotionMode(sel);
      if (rootMode === 'reduced' || rootMode === 'both') {
        dataMotionReduced.add('html');
        dataMotionReduced.add(':root');
      }
      if (rootMode === 'none' || rootMode === 'both') {
        dataMotionNone.add('html');
        dataMotionNone.add(':root');
      }
    }
  });

  const result: ReducedMotionOverrides = { mediaReduce, dataMotionReduced, dataMotionNone };
  scrollOverridesCache.set(root, result);
  return result;
}

/**
 * True when every selector in `selectors` has a `scroll-behavior: auto` override under
 * `@media (prefers-reduced-motion: reduce)` AND under both `[data-motion="reduced"]`
 * and `[data-motion="none"]` (or `[data-motion]:not([data-motion="full"])`).
 */
export function hasDualScrollBehaviorOverride(
  selectors: readonly string[],
  root: Root | Document,
): boolean {
  if (selectors.length === 0) return false;
  const { mediaReduce, dataMotionReduced, dataMotionNone } = getScrollBehaviorOverrides(root);
  if (mediaReduce.size === 0 || dataMotionReduced.size === 0 || dataMotionNone.size === 0) {
    return false;
  }
  return selectors.every((raw) => {
    const lower = raw.toLowerCase();
    const sel = lower === 'html' || lower === ':root' ? lower : raw;
    return (
      selectorCoveredBy(sel, mediaReduce) &&
      selectorCoveredBy(sel, dataMotionReduced) &&
      selectorCoveredBy(sel, dataMotionNone)
    );
  });
}
