import type { Declaration } from 'postcss';
import valueParser from 'postcss-value-parser';
import { FindingCollector, messages, type TextSpan } from './findings.js';
import type { LintRuleContext } from './index.js';
import type { SourcePosition } from './types.js';
import { OPAQUE_FUNCTIONS, varFallbackNodes, type ValueMatch } from './values.js';

export const CSS_WIDE_KEYWORDS: ReadonlySet<string> = new Set([
  'inherit',
  'initial',
  'unset',
  'revert',
  'revert-layer',
]);

const VH_PROPERTIES: ReadonlySet<string> = new Set([
  'height',
  'min-height',
  'max-height',
  'block-size',
  'min-block-size',
  'max-block-size',
  'flex',
  'flex-basis',
  'grid-template',
  'grid-template-rows',
  'grid-auto-rows',
]);

const NON_Z_INDEX_TRANSFORM_SEGMENTS: ReadonlySet<string> = new Set([
  'translate',
  'rotate',
  'scale',
  'skew',
  'perspective',
  'transform',
]);

const LENGTH_OR_ANGLE_UNITS: ReadonlySet<string> = new Set([
  'px',
  'rem',
  'em',
  'ch',
  'ex',
  'cap',
  'ic',
  'lh',
  'rlh',
  'vw',
  'vh',
  'vi',
  'vb',
  'vmin',
  'vmax',
  'dvh',
  'svh',
  'lvh',
  'dvw',
  'svw',
  'lvw',
  'cqw',
  'cqh',
  'cqi',
  'cqb',
  'cqmin',
  'cqmax',
  'cm',
  'mm',
  'q',
  'in',
  'pt',
  'pc',
  '%',
  'deg',
  'rad',
  'grad',
  'turn',
]);

const COMPACT_VH_RE = /(?<![A-Za-z0-9_.])(?:\d+\.?\d*|\.\d+)vh(?![A-Za-z0-9_])/gi;
const COMPACT_MODERN_VH_RE =
  /(?<![A-Za-z0-9_.])(?:\d+\.?\d*|\.\d+)(?:dvh|svh|lvh)(?![A-Za-z0-9_])/i;

export function vhSuggestion(literal: string): string {
  return `${literal.replace(/vh$/i, 'dvh')} | ${literal.replace(/vh$/i, 'svh')}`;
}

export function zIndexSuggestion(prefix: string): string {
  return `var(${prefix}z-*)`;
}

export function isZIndexCustomProperty(prop: string): boolean {
  const lower = prop.toLowerCase();
  const segments = lower.replace(/^--/, '').split('-').filter(Boolean);
  if (segments.length === 0) return false;
  if (segments.some((seg) => NON_Z_INDEX_TRANSFORM_SEGMENTS.has(seg))) return false;
  if (segments.at(-1) === 'z') return true;
  return segments.some((seg, index) => seg === 'z' && segments[index + 1] === 'index');
}

function hasLengthOrAngleUnit(nodes: valueParser.Node[]): boolean {
  for (const node of nodes) {
    if (node.type === 'word') {
      if (node.value.startsWith('--')) continue;
      const parsed = valueParser.unit(node.value);
      if (parsed && LENGTH_OR_ANGLE_UNITS.has(parsed.unit.toLowerCase())) return true;
    } else if (node.type === 'function') {
      const name = node.value.toLowerCase();
      if (name === 'var') {
        if (hasLengthOrAngleUnit(varFallbackNodes(node))) return true;
      } else if (!OPAQUE_FUNCTIONS.has(name)) {
        if (hasLengthOrAngleUnit(node.nodes)) return true;
      }
    }
  }
  return false;
}

export function isVhGovernedProperty(prop: string, isCustomProperty: boolean): boolean {
  if (!isCustomProperty) return VH_PROPERTIES.has(prop);
  const segments = prop.toLowerCase().replace(/^--/, '').split('-').filter(Boolean);
  for (let size = Math.min(3, segments.length); size >= 1; size -= 1) {
    if (VH_PROPERTIES.has(segments.slice(-size).join('-'))) return true;
  }
  return false;
}

export function meaningfulNodes(nodes: valueParser.Node[]): valueParser.Node[] {
  return nodes.filter((node) => node.type !== 'space' && node.type !== 'comment');
}

export function varFirstName(fn: valueParser.FunctionNode): string | undefined {
  const first = fn.nodes.find((child) => child.type !== 'space' && child.type !== 'comment');
  return first?.type === 'word' && first.value.startsWith('--') ? first.value : undefined;
}

function isBoundZVar(node: valueParser.Node, prefix: string): boolean {
  if (node.type !== 'function' || node.value.toLowerCase() !== 'var') return false;
  const name = varFirstName(node);
  if (!name || !name.startsWith(`${prefix}z-`)) return false;
  const fallback = meaningfulNodes(varFallbackNodes(node));
  return fallback.length === 0 || isAllowedZNodes(fallback, prefix);
}

function isAllowedZCalc(node: valueParser.FunctionNode, prefix: string): boolean {
  const parts = meaningfulNodes(node.nodes);
  if (parts.length !== 3) return false;
  const [first, second, third] = parts as [valueParser.Node, valueParser.Node, valueParser.Node];
  if (
    isBoundZVar(first, prefix) &&
    second.type === 'word' &&
    (second.value === '+' || second.value === '-') &&
    third.type === 'word' &&
    third.value === '1'
  ) {
    return true;
  }
  return (
    first.type === 'word' &&
    first.value === '1' &&
    second.type === 'word' &&
    second.value === '+' &&
    isBoundZVar(third, prefix)
  );
}

export function isAllowedZNodes(nodes: valueParser.Node[], prefix: string): boolean {
  if (nodes.length === 0) return true;
  if (nodes.length !== 1) return false;
  const node = nodes[0] as valueParser.Node;
  if (node.type === 'word') {
    const lower = node.value.toLowerCase();
    return (
      CSS_WIDE_KEYWORDS.has(lower) ||
      lower === 'auto' ||
      lower === '-1' ||
      lower === '0' ||
      lower === '1'
    );
  }
  if (node.type === 'function') {
    const fn = node.value.toLowerCase();
    if (fn === 'var') return isBoundZVar(node, prefix);
    if (fn === 'calc') return isAllowedZCalc(node, prefix);
  }
  return false;
}

export function isAllowedZIndexValue(
  raw: string,
  prefix: string,
  isCustomProperty = false,
): boolean {
  const nodes = meaningfulNodes(valueParser(raw).nodes);
  if (isCustomProperty && hasLengthOrAngleUnit(nodes)) return true;
  return isAllowedZNodes(nodes, prefix);
}

/** Reports arbitrary z-index values as suggestion-only diagnostics (never auto-fixed). */
export function checkZIndexValue(
  collector: FindingCollector,
  displayProp: string,
  span: TextSpan,
  context: LintRuleContext,
): void {
  if (!collector.wants('bound/no-arbitrary-z-index')) return;
  const nodes = meaningfulNodes(valueParser(span.text).nodes);
  if (displayProp.startsWith('--') && hasLengthOrAngleUnit(nodes)) return;
  if (isAllowedZNodes(nodes, context.tokenPrefix)) return;
  const first = nodes[0];
  const last = nodes.at(-1);
  const startIdx = first ? first.sourceIndex : 0;
  const endIdx = last ? last.sourceEndIndex : span.text.length;
  const literal = span.text.slice(startIdx, endIdx).trim();
  collector.addInSpan(
    'bound/no-arbitrary-z-index',
    messages.arbitraryZIndex(literal, `"${displayProp}"`, context.tokenPrefix),
    span,
    startIdx,
    endIdx,
    undefined,
    zIndexSuggestion(context.tokenPrefix),
  );
}

export function checkZIndexNumeric(
  collector: FindingCollector,
  displayProp: string,
  value: number,
  start: SourcePosition,
  end: SourcePosition,
  context: LintRuleContext,
): void {
  if (!collector.wants('bound/no-arbitrary-z-index')) return;
  if (value === -1 || value === 0 || value === 1) return;
  collector.add(
    'bound/no-arbitrary-z-index',
    messages.arbitraryZIndex(String(value), `"${displayProp}"`, context.tokenPrefix),
    start,
    end,
    { suggestion: zIndexSuggestion(context.tokenPrefix) },
  );
}

/** Finds non-zero `vh` tokens in CSS or Tailwind arbitrary values, including compact `calc(100vh-4rem)`. */
export function findVhUnits(value: string): ValueMatch[] {
  const matches: ValueMatch[] = [];
  walkVhNodes(valueParser(value).nodes, value, matches);
  return matches;
}

function walkVhNodes(nodes: valueParser.Node[], source: string, out: ValueMatch[]): void {
  for (const node of nodes) {
    if (node.type === 'word') {
      if (node.value.startsWith('--')) continue;
      const parsed = valueParser.unit(node.value);
      if (parsed && parsed.unit.toLowerCase() === 'vh') {
        const amount = Number(parsed.number);
        if (Number.isFinite(amount) && amount !== 0) {
          out.push({
            index: node.sourceIndex,
            endIndex: node.sourceEndIndex,
            text: source.slice(node.sourceIndex, node.sourceEndIndex),
          });
        }
        continue;
      }
      for (const match of node.value.matchAll(COMPACT_VH_RE)) {
        const amount = Number(match[0].slice(0, -2));
        if (!Number.isFinite(amount) || amount === 0) continue;
        const index = node.sourceIndex + match.index;
        out.push({ index, endIndex: index + match[0].length, text: match[0] });
      }
    } else if (node.type === 'function') {
      const name = node.value.toLowerCase();
      if (name === 'var') {
        walkVhNodes(varFallbackNodes(node), source, out);
      } else if (!OPAQUE_FUNCTIONS.has(name)) {
        walkVhNodes(node.nodes, source, out);
      }
    }
  }
}

function hasModernViewportHeightUnit(value: string): boolean {
  return walkHasModernVh(valueParser(value).nodes);
}

function walkHasModernVh(nodes: valueParser.Node[]): boolean {
  for (const node of nodes) {
    if (node.type === 'word') {
      if (node.value.startsWith('--')) continue;
      const parsed = valueParser.unit(node.value);
      if (parsed && ['dvh', 'svh', 'lvh'].includes(parsed.unit.toLowerCase())) return true;
      if (COMPACT_MODERN_VH_RE.test(node.value)) return true;
    } else if (node.type === 'function') {
      const name = node.value.toLowerCase();
      if (name === 'var') {
        if (walkHasModernVh(varFallbackNodes(node))) return true;
      } else if (!OPAQUE_FUNCTIONS.has(name)) {
        if (walkHasModernVh(node.nodes)) return true;
      }
    }
  }
  return false;
}

function hasModernVhFallback(decl: Declaration): boolean {
  let next = decl.next();
  while (next && next.type === 'comment') next = next.next();
  return (
    next?.type === 'decl' &&
    next.prop.toLowerCase() === decl.prop.toLowerCase() &&
    hasModernViewportHeightUnit(next.value)
  );
}

export function checkVhValue(
  collector: FindingCollector,
  displayProp: string,
  span: TextSpan,
  decl?: Declaration,
): void {
  if (!collector.wants('bound/no-raw-vh')) return;
  if (decl && hasModernVhFallback(decl)) return;
  for (const match of findVhUnits(span.text)) {
    collector.addInSpan(
      'bound/no-raw-vh',
      messages.rawVh(match.text, `"${displayProp}"`),
      span,
      match.index,
      match.endIndex,
      undefined,
      vhSuggestion(match.text),
    );
  }
}
