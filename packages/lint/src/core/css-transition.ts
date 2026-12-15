import type { Declaration, Node, Rule } from 'postcss';
import valueParser from 'postcss-value-parser';
import { CSS_WIDE_KEYWORDS, meaningfulNodes, varFirstName } from './css-governance.js';
import { FindingCollector, messages, type TextSpan } from './findings.js';
import { PLAIN_NUMBER_RE } from './values.js';

const EASING_KEYWORDS: ReadonlySet<string> = new Set([
  'linear',
  'ease',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'step-start',
  'step-end',
]);

const TRANSITION_BEHAVIOR_KEYWORDS: ReadonlySet<string> = new Set(['normal', 'allow-discrete']);

const NON_PROPERTY_VAR_SEGMENTS: ReadonlySet<string> = new Set([
  'duration',
  'delay',
  'ease',
  'easing',
  'timing',
]);

function splitTopLevelCommas(nodes: valueParser.Node[]): valueParser.Node[][] {
  const segments: valueParser.Node[][] = [];
  let current: valueParser.Node[] = [];
  for (const node of nodes) {
    if (node.type === 'div' && node.value === ',') {
      segments.push(meaningfulNodes(current));
      current = [];
    } else {
      current.push(node);
    }
  }
  segments.push(meaningfulNodes(current));
  return segments;
}

function isTimeWord(word: string): boolean {
  const parsed = valueParser.unit(word);
  if (!parsed) return false;
  const unit = parsed.unit.toLowerCase();
  return unit === 's' || unit === 'ms';
}

function isZeroTimeWord(word: string): boolean {
  const parsed = valueParser.unit(word);
  if (!parsed) return false;
  const unit = parsed.unit.toLowerCase();
  return (unit === 's' || unit === 'ms') && Number(parsed.number) === 0;
}

function isNonTimingVar(node: valueParser.Node): boolean {
  if (node.type !== 'function' || node.value.toLowerCase() !== 'var') return false;
  const varName = varFirstName(node);
  if (!varName) return false;
  const varSegments = varName.toLowerCase().replace(/^--/, '').split('-');
  return !varSegments.some((part) => NON_PROPERTY_VAR_SEGMENTS.has(part));
}

export interface TransitionViolation {
  readonly start: number;
  readonly end: number;
  readonly omitted: boolean;
}

export function findTransitionAllViolations(prop: string, text: string): TransitionViolation[] {
  const out: TransitionViolation[] = [];
  const segments = splitTopLevelCommas(valueParser(text).nodes);
  if (prop === 'transition-property') {
    for (const seg of segments) {
      if (seg.length === 1 && seg[0]?.type === 'word' && seg[0].value.toLowerCase() === 'all') {
        out.push({ start: seg[0].sourceIndex, end: seg[0].sourceEndIndex, omitted: false });
      }
    }
    return out;
  }

  for (const seg of segments) {
    if (seg.length === 0) continue;
    const first = seg[0] as valueParser.Node;
    const last = seg.at(-1) as valueParser.Node;
    if (seg.length === 1 && first.type === 'word') {
      const lower = first.value.toLowerCase();
      if (CSS_WIDE_KEYWORDS.has(lower) || lower === 'none') continue;
    }
    if (seg.length === 1 && first.type === 'function' && first.value.toLowerCase() === 'var') {
      if (!isNonTimingVar(first)) {
        out.push({ start: first.sourceIndex, end: first.sourceEndIndex, omitted: true });
      }
      continue;
    }

    const explicitAll = seg.find(
      (node) => node.type === 'word' && node.value.toLowerCase() === 'all',
    );
    if (explicitAll) {
      out.push({ start: explicitAll.sourceIndex, end: explicitAll.sourceEndIndex, omitted: false });
      continue;
    }

    const hasNone = seg.some((node) => node.type === 'word' && node.value.toLowerCase() === 'none');
    if (hasNone) continue;

    // A shorthand starting with a non-duration var(--...) such as `transition: var(--card-props) 200ms`
    // names its transition property via that custom property rather than defaulting to `all`.
    const hasExplicitProperty =
      isNonTimingVar(first) ||
      seg.some((node) => {
        if (node.type !== 'word') return false;
        const lower = node.value.toLowerCase();
        return (
          !isTimeWord(node.value) &&
          !EASING_KEYWORDS.has(lower) &&
          !TRANSITION_BEHAVIOR_KEYWORDS.has(lower) &&
          !CSS_WIDE_KEYWORDS.has(lower) &&
          !PLAIN_NUMBER_RE.test(lower)
        );
      });
    if (!hasExplicitProperty) {
      out.push({ start: first.sourceIndex, end: last.sourceEndIndex, omitted: true });
    }
  }
  return out;
}

export function checkTransitionValue(
  collector: FindingCollector,
  prop: string,
  displayProp: string,
  span: TextSpan,
): void {
  if (!collector.wants('bound/no-transition-all')) return;
  for (const violation of findTransitionAllViolations(prop, span.text)) {
    collector.addInSpan(
      'bound/no-transition-all',
      messages.transitionAll(`"${displayProp}"`, violation.omitted),
      span,
      violation.start,
      violation.end,
      undefined,
    );
  }
}

const transitionBaseSelectorsCache = new WeakMap<Node, ReadonlySet<string>>();

function ruleDeclaresTransitionProperty(rule: Rule): boolean {
  return rule.nodes.some(
    (node) =>
      node.type === 'decl' &&
      (node.prop.toLowerCase() === 'transition-property' ||
        node.prop.toLowerCase() === 'transition'),
  );
}

function getTransitionBaseSelectors(root: Node): ReadonlySet<string> {
  const cached = transitionBaseSelectorsCache.get(root);
  if (cached) return cached;
  const bases = new Set<string>();
  if ('walkRules' in root && typeof root.walkRules === 'function') {
    (root as { walkRules(cb: (rule: Rule) => void): void }).walkRules((rule) => {
      if (!ruleDeclaresTransitionProperty(rule)) return;
      for (const selector of splitTopLevelSelectors(rule.selector)) {
        if (selector.length > 0) bases.add(selector);
      }
    });
  }
  transitionBaseSelectorsCache.set(root, bases);
  return bases;
}

export function splitTopLevelSelectors(selectorList: string): string[] {
  const out: string[] = [];
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote: string | undefined;
  let start = 0;
  for (let i = 0; i <= selectorList.length; i += 1) {
    const ch = selectorList[i];
    if (quote !== undefined) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = undefined;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1;
    else if ((ch === ',' && parenDepth === 0 && bracketDepth === 0) || i === selectorList.length) {
      const normalized = selectorList.slice(start, i).trim().replace(/\s+/g, ' ');
      if (normalized.length > 0) out.push(normalized);
      start = i + 1;
    }
  }
  return out;
}

export function isSameElementSuffix(rest: string): boolean {
  if (rest.length === 0) return true;
  const first = rest[0];
  if (first !== ':' && first !== '[' && first !== '.' && first !== '#') return false;
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote: string | undefined;
  for (let i = 0; i < rest.length; i += 1) {
    const ch = rest[i];
    if (quote !== undefined) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = undefined;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1;
    else if (
      parenDepth === 0 &&
      bracketDepth === 0 &&
      (ch === ' ' || ch === '\t' || ch === '\n' || ch === '>' || ch === '+' || ch === '~')
    ) {
      return false;
    }
  }
  return true;
}

function hasBaseRuleWithTransition(decl: Declaration): boolean {
  const parent = decl.parent;
  if (!parent || parent.type !== 'rule') return false;
  const rule = parent as Rule;
  const selectors = splitTopLevelSelectors(rule.selector);
  if (selectors.length === 0) return false;

  // CSS nesting: `&:hover` or `&[data-open]` inherits transition-property from its enclosing rule.
  let ancestor: Node | undefined = rule.parent;
  let ancestorHasTransition = false;
  while (ancestor) {
    if (ancestor.type === 'rule' && ruleDeclaresTransitionProperty(ancestor as Rule)) {
      ancestorHasTransition = true;
      break;
    }
    ancestor = ancestor.parent;
  }
  if (
    ancestorHasTransition &&
    selectors.every((sel) => sel.startsWith('&') && isSameElementSuffix(sel.slice(1)))
  ) {
    return true;
  }

  const baseSelectors = getTransitionBaseSelectors(decl.root());
  if (baseSelectors.size === 0) return false;
  return selectors.every((sel) => {
    for (const base of baseSelectors) {
      if (sel.startsWith(base) && isSameElementSuffix(sel.slice(base.length))) return true;
    }
    return false;
  });
}

export function checkTransitionDurationDecl(
  collector: FindingCollector,
  decl: Declaration,
  span: TextSpan,
): void {
  if (!collector.wants('bound/no-transition-all')) return;
  const segments = splitTopLevelCommas(valueParser(span.text).nodes);
  const allZeroOrKeyword = segments.every((seg) => {
    if (seg.length === 0) return true;
    if (seg.length !== 1 || seg[0]?.type !== 'word') return false;
    const lower = seg[0].value.toLowerCase();
    return CSS_WIDE_KEYWORDS.has(lower) || isZeroTimeWord(seg[0].value);
  });
  if (allZeroOrKeyword) return;

  const siblings = decl.parent?.nodes ?? [];
  const hasExplicitTransitionProp = siblings.some(
    (node) =>
      node.type === 'decl' &&
      (node.prop.toLowerCase() === 'transition-property' ||
        node.prop.toLowerCase() === 'transition'),
  );
  if (hasExplicitTransitionProp || hasBaseRuleWithTransition(decl)) return;

  collector.addInSpan(
    'bound/no-transition-all',
    messages.transitionAll(`"${decl.prop}"`, true),
    span,
    0,
    span.text.length,
    undefined,
  );
}
