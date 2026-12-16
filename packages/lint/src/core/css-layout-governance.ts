import type { AtRule, Declaration } from 'postcss';
import valueParser from 'postcss-value-parser';
import {
  BREAKPOINT_NAMES,
  BREAKPOINT_REM_VALUES,
  BREAKPOINTS,
  type BreakpointName,
} from '@boundui/contracts/literals';
import { hasCssEscapeComment } from './css-motion-governance.js';
import { FindingCollector, messages, type TextSpan } from './findings.js';
import { advance } from './positions.js';
import type { SourcePosition } from './types.js';

export const PHYSICAL_CSS_PROPERTY_REPLACEMENTS: Readonly<Record<string, string>> = {
  'margin-left': 'margin-inline-start',
  'margin-right': 'margin-inline-end',
  'padding-left': 'padding-inline-start',
  'padding-right': 'padding-inline-end',
  'border-left': 'border-inline-start',
  'border-right': 'border-inline-end',
  'border-left-width': 'border-inline-start-width',
  'border-right-width': 'border-inline-end-width',
  'border-left-color': 'border-inline-start-color',
  'border-right-color': 'border-inline-end-color',
  'border-left-style': 'border-inline-start-style',
  'border-right-style': 'border-inline-end-style',
  'border-top-left-radius': 'border-start-start-radius',
  'border-top-right-radius': 'border-start-end-radius',
  'border-bottom-left-radius': 'border-end-start-radius',
  'border-bottom-right-radius': 'border-end-end-radius',
  'scroll-margin-left': 'scroll-margin-inline-start',
  'scroll-margin-right': 'scroll-margin-inline-end',
  'scroll-padding-left': 'scroll-padding-inline-start',
  'scroll-padding-right': 'scroll-padding-inline-end',
  left: 'inset-inline-start',
  right: 'inset-inline-end',
};

const PHYSICAL_VALUE_REPLACEMENTS: Readonly<
  Record<string, Readonly<{ readonly left: string; readonly right: string }>>
> = {
  'text-align': { left: 'start', right: 'end' },
  float: { left: 'inline-start', right: 'inline-end' },
  clear: { left: 'inline-start', right: 'inline-end' },
  'justify-content': { left: 'start', right: 'end' },
  'justify-self': { left: 'start', right: 'end' },
};

const CANONICAL_REM_SET: ReadonlySet<number> = new Set(Object.values(BREAKPOINT_REM_VALUES));
const LENGTH_TOKEN_RE = /^([+-]?(?:\d+\.?\d*|\.\d+))([a-z%]+)$/i;
const LEGACY_WIDTH_FEATURE_RE = /^\s*(?:min|max)-width\s*:\s*([\s\S]+?)\s*$/i;
const LEADING_RANGE_OP_RE = /^\s*(?:<=|>=|<|>|=)\s*/;
const TRAILING_RANGE_OP_RE = /\s*(?:<=|>=|<|>|=)\s*$/;
const IDENT_CHAR_RE = /[A-Za-z0-9_-]/;

export function kebabToCamel(prop: string): string {
  return prop.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

/** Escape hatch: contiguous preceding PostCSS directive comment `physical: <reason>` waives physical direction. */
export function hasPhysicalCommentEscape(decl: Declaration): boolean {
  return hasCssEscapeComment(decl, 'physical');
}

export function checkPhysicalCssDecl(
  collector: FindingCollector,
  decl: Declaration,
  span: TextSpan & { readonly declStart: SourcePosition },
): void {
  if (!collector.wants('bound/no-physical-direction')) return;
  if (hasPhysicalCommentEscape(decl)) return;
  const prop = decl.prop.toLowerCase();
  const logical = PHYSICAL_CSS_PROPERTY_REPLACEMENTS[prop];
  if (logical !== undefined) {
    collector.add(
      'bound/no-physical-direction',
      messages.physicalProperty(decl.prop, logical),
      span.declStart,
      advance(span.declStart, decl.prop),
      { suggestion: logical },
    );
    return;
  }
  if (isPhysicalValueProperty(prop)) {
    checkPhysicalDirectionValue(collector, prop, decl.prop, span);
  }
}

export function checkPhysicalInlineProp(
  collector: FindingCollector,
  key: string,
  prop: string,
  keyStart: SourcePosition,
  keyEnd: SourcePosition,
): void {
  if (!collector.wants('bound/no-physical-direction')) return;
  const logicalCss = PHYSICAL_CSS_PROPERTY_REPLACEMENTS[prop];
  if (logicalCss === undefined) return;
  const logicalJsx = kebabToCamel(logicalCss);
  collector.add(
    'bound/no-physical-direction',
    messages.physicalProperty(key, logicalJsx),
    keyStart,
    keyEnd,
    { suggestion: logicalJsx },
  );
}

export function isPhysicalValueProperty(prop: string): boolean {
  return Object.hasOwn(PHYSICAL_VALUE_REPLACEMENTS, prop);
}

export interface PhysicalValueMatch {
  readonly index: number;
  readonly endIndex: number;
  readonly value: string;
  readonly logical: string;
}

export function findPhysicalDirectionValue(prop: string, text: string): PhysicalValueMatch | null {
  const map = PHYSICAL_VALUE_REPLACEMENTS[prop];
  if (!map) return null;
  const nodes = valueParser(text).nodes.filter(
    (node) => node.type !== 'space' && node.type !== 'comment',
  );
  let target: valueParser.Node | undefined;
  if (nodes.length === 1 && nodes[0]?.type === 'word') {
    target = nodes[0];
  } else if (
    (prop === 'justify-content' || prop === 'justify-self') &&
    nodes.length === 2 &&
    nodes[0]?.type === 'word' &&
    nodes[1]?.type === 'word'
  ) {
    const first = nodes[0].value.toLowerCase();
    if (first === 'safe' || first === 'unsafe') target = nodes[1];
  }
  if (!target) return null;
  const lower = target.value.toLowerCase();
  if (lower !== 'left' && lower !== 'right') return null;
  return {
    index: target.sourceIndex,
    endIndex: target.sourceEndIndex,
    value: target.value,
    logical: map[lower],
  };
}

export function checkPhysicalDirectionValue(
  collector: FindingCollector,
  prop: string,
  displayProp: string,
  span: TextSpan,
): void {
  if (!collector.wants('bound/no-physical-direction')) return;
  const match = findPhysicalDirectionValue(prop, span.text);
  if (!match) return;
  collector.addInSpan(
    'bound/no-physical-direction',
    messages.physicalDirection(match.value, `"${displayProp}"`, match.logical),
    span,
    match.index,
    match.endIndex,
    undefined,
    match.logical,
  );
}

export function isCanonicalRemBreakpoint(raw: string): boolean {
  const match = LENGTH_TOKEN_RE.exec(raw.trim());
  if (!match) return false;
  const amount = Number(match[1]);
  return match[2]?.toLowerCase() === 'rem' && CANONICAL_REM_SET.has(amount);
}

export interface NearestBreakpoint {
  readonly name: BreakpointName;
  readonly value: string;
  readonly label: string;
}

export function nearestBreakpoint(raw: string): NearestBreakpoint {
  const match = LENGTH_TOKEN_RE.exec(raw.trim());
  let rem: number | undefined;
  if (match) {
    const amount = Number(match[1]);
    const unit = match[2]?.toLowerCase();
    if (Number.isFinite(amount)) {
      if (unit === 'rem' || unit === 'em') rem = amount;
      else if (unit === 'px') rem = amount / 16;
      else if (unit === 'pt') rem = (amount * 4) / (3 * 16);
    }
  }
  if (rem === undefined) {
    return { name: 'md', value: BREAKPOINTS.md, label: 'md (48rem)' };
  }
  let best: BreakpointName = 'sm';
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const name of BREAKPOINT_NAMES) {
    const distance = Math.abs(BREAKPOINT_REM_VALUES[name] - rem);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = name;
    }
  }
  return { name: best, value: BREAKPOINTS[best], label: `${best} (${BREAKPOINTS[best]})` };
}

export interface MediaWidthMatch {
  readonly index: number;
  readonly endIndex: number;
  readonly raw: string;
}

/** Inspects `@media` width features (legacy min/max-width and Level 4 range syntax); exempts `@container`. */
export function checkMediaBreakpoints(collector: FindingCollector, atRule: AtRule): void {
  if (!collector.wants('bound/no-arbitrary-breakpoint')) return;
  if (atRule.name.toLowerCase() !== 'media') return;
  const span = atRuleParamsSpan(atRule);
  if (!span) return;
  for (const match of findArbitraryMediaWidths(span.text)) {
    const nearest = nearestBreakpoint(match.raw);
    collector.addInSpan(
      'bound/no-arbitrary-breakpoint',
      messages.arbitraryBreakpoint(match.raw, '@media', nearest.label),
      span,
      match.index,
      match.endIndex,
      undefined,
      nearest.value,
    );
  }
}

function atRuleParamsSpan(atRule: AtRule): TextSpan | null {
  const start = atRule.source?.start;
  if (!start) return null;
  const afterName = atRule.raws.afterName ?? ' ';
  const prefix = `@${atRule.name}${afterName}`;
  const text = atRule.raws.params?.raw ?? atRule.params;
  return {
    text,
    offset: start.offset === undefined ? undefined : start.offset + prefix.length,
    pos: advance({ line: start.line, column: start.column }, prefix),
  };
}

export function findArbitraryMediaWidths(params: string): MediaWidthMatch[] {
  const out: MediaWidthMatch[] = [];
  inspectParenFeatures(params, 0, out);
  return out;
}

function inspectParenFeatures(text: string, baseOffset: number, out: MediaWidthMatch[]): void {
  let i = 0;
  while (i < text.length) {
    if (text[i] === '/' && text[i + 1] === '*') {
      const endComment = text.indexOf('*/', i + 2);
      i = endComment === -1 ? text.length : endComment + 2;
      continue;
    }
    if (text[i] !== '(') {
      i += 1;
      continue;
    }
    const close = findClosingParen(text, i);
    if (close === -1) break;
    const inner = text.slice(i + 1, close);
    const innerBase = baseOffset + i + 1;

    const legacy = LEGACY_WIDTH_FEATURE_RE.exec(inner);
    if (legacy && legacy[1] !== undefined) {
      const raw = legacy[1];
      const colon = inner.indexOf(':');
      const rawIdx = inner.indexOf(raw, colon + 1);
      if (!isCanonicalRemBreakpoint(raw)) {
        out.push({
          index: innerBase + rawIdx,
          endIndex: innerBase + rawIdx + raw.length,
          raw,
        });
      }
    } else if (collectTopLevelWidthRange(inner, innerBase, out)) {
      // Matched a top-level width range feature (including calc() operands); do not descend.
    } else if (hasTopLevelParen(inner)) {
      inspectParenFeatures(inner, innerBase, out);
    }
    i = close + 1;
  }
}

/**
 * Inspects a Media Queries Level 4 width range such as `(width >= calc(50rem))` or
 * `(40rem <= width < 60rem)`. Returns true when `inner` is a top-level width range.
 */
function collectTopLevelWidthRange(
  inner: string,
  innerBase: number,
  out: MediaWidthMatch[],
): boolean {
  const widthIndex = findTopLevelWidthKeyword(inner);
  if (widthIndex === -1) return false;
  const widthEnd = widthIndex + 5;
  const before = inner.slice(0, widthIndex);
  const after = inner.slice(widthEnd);

  const leftOp = TRAILING_RANGE_OP_RE.exec(before);
  const rightOp = LEADING_RANGE_OP_RE.exec(after);
  if (!leftOp && !rightOp) return false;

  if (leftOp) {
    const rawSlice = before.slice(0, leftOp.index);
    const trimmed = rawSlice.trim();
    if (trimmed.length > 0 && !isCanonicalRemBreakpoint(trimmed)) {
      const lead = rawSlice.indexOf(trimmed);
      out.push({
        index: innerBase + lead,
        endIndex: innerBase + lead + trimmed.length,
        raw: trimmed,
      });
    }
  }
  if (rightOp) {
    const startOffset = widthEnd + rightOp[0].length;
    const rawSlice = inner.slice(startOffset);
    const trimmed = rawSlice.trim();
    if (trimmed.length > 0 && !isCanonicalRemBreakpoint(trimmed)) {
      const lead = rawSlice.indexOf(trimmed);
      out.push({
        index: innerBase + startOffset + lead,
        endIndex: innerBase + startOffset + lead + trimmed.length,
        raw: trimmed,
      });
    }
  }
  return true;
}

function findTopLevelWidthKeyword(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 1;
      continue;
    }
    if (text[i] === '(') {
      depth += 1;
      continue;
    }
    if (text[i] === ')' && depth > 0) {
      depth -= 1;
      continue;
    }
    if (depth !== 0) continue;
    if (text.slice(i, i + 5).toLowerCase() !== 'width') continue;
    const prev = i > 0 ? text[i - 1] : undefined;
    const next = text[i + 5];
    if (prev !== undefined && IDENT_CHAR_RE.test(prev)) continue;
    if (next !== undefined && IDENT_CHAR_RE.test(next)) continue;
    return i;
  }
  return -1;
}

function findClosingParen(text: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < text.length; i += 1) {
    if (text[i] === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 1;
      continue;
    }
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function hasTopLevelParen(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 1;
      continue;
    }
    if (text[i] === '(') return true;
  }
  return false;
}
