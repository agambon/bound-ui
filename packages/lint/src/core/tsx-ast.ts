import { matchesEscapeDirective, type CssEscapeKind } from './css-motion-governance.js';
import type { FindingCollector, TextSpan } from './findings.js';
import type { LintRuleContext } from './index.js';
import { advance } from './positions.js';
import type { EvaluateOptions, SourcePosition } from './types.js';

/**
 * Structural view of an ESTree node. Babel (with the estree plugin), espree,
 * typescript-eslint, and astro-eslint-parser all satisfy it, which is what lets one
 * evaluator serve the browser, the MCP worker, and ESLint.
 */
export interface AstNode {
  readonly type: string;
  readonly loc?: { readonly start: AstPosition; readonly end: AstPosition } | null | undefined;
  readonly range?: readonly [number, number] | undefined;
  readonly [key: string]: unknown;
}

interface AstPosition {
  readonly line: number;
  /** Zero based, as in every ESTree producer. */
  readonly column: number;
}

export interface AstComment {
  readonly value: string;
  readonly start: number;
  readonly end: number;
}

export interface RunState {
  readonly collector: FindingCollector;
  readonly context: LintRuleContext;
  readonly options: EvaluateOptions;
  readonly inProtectedSource: boolean;
  readonly comments: readonly AstComment[];
  readonly sourceText: string | undefined;
}

export type EscapeCommentKind = CssEscapeKind;

export interface EscapeFlags {
  readonly physical?: boolean | undefined;
  readonly motion?: boolean | undefined;
  readonly layoutAnimation?: boolean | undefined;
  readonly reducedMotion?: boolean | undefined;
}

const WHITESPACE_OR_OPEN_PAREN_RE = /^[\s(]*$/;

/** Collects sorted source comments from Babel (`File.comments`) or ESTree (`Program.comments`). */
export function extractComments(ast: AstNode, program: AstNode): readonly AstComment[] {
  const raw = Array.isArray(ast['comments'])
    ? ast['comments']
    : Array.isArray(program['comments'])
      ? program['comments']
      : [];
  const comments: AstComment[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item['value'] !== 'string') continue;
    const range = Array.isArray(item['range']) ? item['range'] : undefined;
    const start =
      typeof range?.[0] === 'number'
        ? range[0]
        : typeof item['start'] === 'number'
          ? item['start']
          : undefined;
    const end =
      typeof range?.[1] === 'number'
        ? range[1]
        : typeof item['end'] === 'number'
          ? item['end']
          : undefined;
    if (start !== undefined && end !== undefined) {
      comments.push({ value: item['value'], start, end });
    }
  }
  comments.sort((a, b) => a.start - b.start);
  return comments;
}

/**
 * Escape hatch matching CSS `/* <kind>: <reason> *\/`: returns true when a block or line
 * comment matching `kind` appears immediately before `node`.
 */
export function hasEscapeCommentBefore(
  run: RunState,
  node: AstNode,
  kind: EscapeCommentKind,
  minStart?: number,
): boolean {
  const range = nodeRange(node);
  if (range !== undefined && run.comments.length > 0) {
    const nodeStart = range[0];
    const floor = minStart ?? 0;
    if (run.sourceText !== undefined) {
      let cursor = nodeStart;
      for (let i = run.comments.length - 1; i >= 0; i -= 1) {
        const comment = run.comments[i] as AstComment;
        if (comment.end > cursor) continue;
        if (comment.start < floor) break;
        const gap = run.sourceText.slice(comment.end, cursor);
        if (!WHITESPACE_OR_OPEN_PAREN_RE.test(gap)) break;
        if (matchesEscapeDirective(comment.value, kind)) return true;
        cursor = comment.start;
      }
      return false;
    }
    if (minStart !== undefined) {
      for (let i = run.comments.length - 1; i >= 0; i -= 1) {
        const comment = run.comments[i] as AstComment;
        if (comment.end > nodeStart) continue;
        if (comment.start < floor) break;
        if (matchesEscapeDirective(comment.value, kind)) return true;
      }
    }
  }
  const leading = node['leadingComments'];
  if (Array.isArray(leading)) {
    return leading.some(
      (item) =>
        isRecord(item) &&
        typeof item['value'] === 'string' &&
        matchesEscapeDirective(item['value'], kind),
    );
  }
  return false;
}

/** Merges inherited escape flags with any comment escape hatches immediately preceding `node`. */
export function collectEscapeFlags(
  run: RunState,
  node: AstNode,
  inherited: EscapeFlags = {},
  minStart?: number,
): EscapeFlags {
  return {
    physical: inherited.physical || hasEscapeCommentBefore(run, node, 'physical', minStart),
    motion: inherited.motion || hasEscapeCommentBefore(run, node, 'motion', minStart),
    layoutAnimation:
      inherited.layoutAnimation || hasEscapeCommentBefore(run, node, 'layout-animation', minStart),
    reducedMotion:
      inherited.reducedMotion || hasEscapeCommentBefore(run, node, 'reduced-motion', minStart),
  };
}

/** Merges inherited escape flags with any escape comments located inside `[start, end]`. */
export function collectEscapeFlagsInRange(
  run: RunState,
  start: number,
  end: number,
  inherited: EscapeFlags = {},
): EscapeFlags {
  let physical = Boolean(inherited.physical);
  let motion = Boolean(inherited.motion);
  let layoutAnimation = Boolean(inherited.layoutAnimation);
  let reducedMotion = Boolean(inherited.reducedMotion);
  for (const comment of run.comments) {
    if (comment.start < start) continue;
    if (comment.end > end) break;
    if (!physical && matchesEscapeDirective(comment.value, 'physical')) physical = true;
    if (!motion && matchesEscapeDirective(comment.value, 'motion')) motion = true;
    if (!layoutAnimation && matchesEscapeDirective(comment.value, 'layout-animation')) {
      layoutAnimation = true;
    }
    if (!reducedMotion && matchesEscapeDirective(comment.value, 'reduced-motion')) {
      reducedMotion = true;
    }
  }
  return { physical, motion, layoutAnimation, reducedMotion };
}

const CALL_WRAPPER_TYPES = new Set([
  'ChainExpression',
  'AwaitExpression',
  'UnaryExpression',
  'AssignmentExpression',
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'ParenthesizedExpression',
  'VariableDeclarator',
]);
const CALL_STATEMENT_TYPES = new Set([
  'ExpressionStatement',
  'ReturnStatement',
  'VariableDeclaration',
]);

/** Collects escape flags preceding a JSX opening element, including adjacent `{/* ... *\/}` siblings. */
export function collectJsxElementEscapes(
  run: RunState,
  opening: AstNode,
  ancestors: readonly AstNode[],
): EscapeFlags {
  let flags = collectEscapeFlags(run, opening);
  const jsxElement = ancestors.at(-1);
  if (!jsxElement || jsxElement.type !== 'JSXElement') return flags;
  flags = collectEscapeFlags(run, jsxElement, flags);

  const parent = ancestors.at(-2);
  if (!parent || (parent.type !== 'JSXElement' && parent.type !== 'JSXFragment')) return flags;
  const children = nodeArray(parent['children']);
  for (let i = children.indexOf(jsxElement) - 1; i >= 0; i -= 1) {
    const sibling = children[i] as AstNode;
    if (sibling.type === 'JSXText' && typeof sibling['value'] === 'string') {
      if (sibling['value'].trim() === '') continue;
      break;
    }
    if (
      sibling.type === 'JSXExpressionContainer' &&
      isNode(sibling['expression']) &&
      sibling['expression'].type === 'JSXEmptyExpression'
    ) {
      const range = nodeRange(sibling);
      if (range) flags = collectEscapeFlagsInRange(run, range[0], range[1], flags);
      continue;
    }
    break;
  }
  return flags;
}

/** Collects escape flags on a call expression and its immediate enclosing statement or wrapper. */
export function collectCallEscapeFlags(
  run: RunState,
  call: AstNode,
  ancestors: readonly AstNode[],
): EscapeFlags {
  let flags = collectEscapeFlags(run, call);
  for (let i = ancestors.length - 1; i >= 0; i -= 1) {
    const ancestor = ancestors[i] as AstNode;
    if (CALL_WRAPPER_TYPES.has(ancestor.type)) {
      flags = collectEscapeFlags(run, ancestor, flags);
      continue;
    }
    if (CALL_STATEMENT_TYPES.has(ancestor.type)) {
      flags = collectEscapeFlags(run, ancestor, flags);
    }
    break;
  }
  return flags;
}

/** Escape hatch matching CSS `/* physical: ... *\/` before `node`. */
export function hasPhysicalCommentBefore(run: RunState, node: AstNode, minStart?: number): boolean {
  return hasEscapeCommentBefore(run, node, 'physical', minStart);
}

const SKIPPED_KEYS: ReadonlySet<string> = new Set([
  'parent',
  'loc',
  'range',
  'start',
  'end',
  'tokens',
  'comments',
  'leadingComments',
  'trailingComments',
  'innerComments',
  'extra',
]);

const WRAPPER_EXPRESSIONS: ReadonlySet<string> = new Set([
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'ParenthesizedExpression',
]);

export function attributeName(attribute: AstNode): string | undefined {
  if (attribute.type !== 'JSXAttribute' && attribute.type !== 'AstroTemplateLiteralAttribute') {
    return undefined;
  }
  const name = attribute['name'];
  if (!isNode(name)) return undefined;
  if (name.type === 'JSXIdentifier' && typeof name['name'] === 'string') return name['name'];
  if (name.type === 'JSXNamespacedName') {
    const ns = name['namespace'];
    const local = name['name'];
    if (isNode(ns) && isNode(local)) return `${String(ns['name'])}:${String(local['name'])}`;
  }
  return undefined;
}

export function propertyKey(key: unknown): string | undefined {
  if (!isNode(key)) return undefined;
  if (key.type === 'Identifier' && typeof key['name'] === 'string') return key['name'];
  if (key.type === 'Literal' && typeof key['value'] === 'string') return key['value'];
  return undefined;
}

/** Static property name of a MemberExpression (non-computed identifier or computed string literal). */
export function memberPropertyName(member: AstNode): string | undefined {
  const prop = member['property'];
  if (!isNode(prop)) return undefined;
  if (member['computed'] !== true) {
    return prop.type === 'Identifier' && typeof prop['name'] === 'string'
      ? prop['name']
      : undefined;
  }
  return staticStringSpan(prop)?.text;
}

export function numericLiteral(
  node: AstNode,
): { readonly value: number; readonly node: AstNode } | undefined {
  if (node.type === 'Literal' && typeof node['value'] === 'number') {
    return { value: node['value'], node };
  }
  if (node.type === 'UnaryExpression' && node['operator'] === '-' && isNode(node['argument'])) {
    const argument = unwrap(node['argument']);
    if (argument.type === 'Literal' && typeof argument['value'] === 'number') {
      return { value: -argument['value'], node };
    }
  }
  return undefined;
}

export function unwrap(node: AstNode): AstNode {
  let current = node;
  while (WRAPPER_EXPRESSIONS.has(current.type) && isNode(current['expression'])) {
    current = current['expression'];
  }
  return current;
}

/** A single static string: a string literal, or a template literal with no expressions. */
export function staticStringSpan(node: AstNode): TextSpan | undefined {
  const target =
    node.type === 'JSXExpressionContainer' && isNode(node['expression'])
      ? unwrap(node['expression'])
      : unwrap(node);
  if (target.type === 'Literal') return stringSpan(target);
  if (target.type === 'TemplateLiteral') {
    const quasis = nodeArray(target['quasis']);
    if (quasis.length === 1 && quasis[0]) return stringSpan(quasis[0]);
  }
  return undefined;
}

/**
 * Maps a string literal or template chunk to its content in source. Positions come from
 * `raw` so escapes never shift columns. Template element ranges include their delimiters
 * in some parsers and not others; comparing the range width to `raw` handles both.
 */
export function stringSpan(node: AstNode): TextSpan | undefined {
  const range = nodeRange(node);
  const start = startOf(node);
  if (node.type === 'Literal') {
    const raw = node['raw'];
    if (typeof node['value'] !== 'string' || typeof raw !== 'string') return undefined;
    const quoted = raw.length >= 2 && (raw[0] === '"' || raw[0] === "'") && raw.at(-1) === raw[0];
    const lead = quoted ? 1 : 0;
    return {
      text: quoted ? raw.slice(1, -1) : raw,
      offset: range === undefined ? undefined : range[0] + lead,
      pos: advance(start, raw.slice(0, lead)),
    };
  }
  const value = node['value'];
  const raw = isRecord(value) ? value['raw'] : undefined;
  if (typeof raw !== 'string') return undefined;
  const lead = range !== undefined && range[1] - range[0] > raw.length ? 1 : 0;
  return {
    text: raw,
    offset: range === undefined ? undefined : range[0] + lead,
    pos: { line: start.line, column: start.column + lead },
  };
}

export function nodeRange(node: AstNode): readonly [number, number] | undefined {
  if (node.range) return node.range;
  const start = node['start'];
  const end = node['end'];
  return typeof start === 'number' && typeof end === 'number' ? [start, end] : undefined;
}

export function startOf(node: AstNode): SourcePosition {
  const loc = node.loc?.start;
  return loc ? { line: loc.line, column: loc.column + 1 } : { line: 1, column: 1 };
}

export function endOf(node: AstNode): SourcePosition {
  const loc = node.loc?.end;
  return loc ? { line: loc.line, column: loc.column + 1 } : startOf(node);
}

export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}

export function isNode(value: unknown): value is AstNode {
  return isRecord(value) && typeof value['type'] === 'string';
}

export function nodeArray(value: unknown): AstNode[] {
  return Array.isArray(value) ? value.filter(isNode) : [];
}

/** Pushes direct child AST nodes onto `stack` in reverse order for pre-order iterative traversal. */
export function pushAstChildren(node: AstNode, stack: (AstNode | null)[]): void {
  const keys = Object.keys(node);
  for (let k = keys.length - 1; k >= 0; k -= 1) {
    const key = keys[k] as string;
    if (SKIPPED_KEYS.has(key)) continue;
    const child = node[key];
    if (Array.isArray(child)) {
      for (let i = child.length - 1; i >= 0; i -= 1) {
        const item: unknown = child[i];
        if (isNode(item)) stack.push(item);
      }
    } else if (isNode(child)) {
      stack.push(child);
    }
  }
}

/** Iterative pre-order walk with live ancestor stack; avoids recursion overflow on deep ASTs. */
export function walk(
  root: AstNode,
  visit: (node: AstNode, ancestors: readonly AstNode[]) => void,
): void {
  const stack: (AstNode | null)[] = [root];
  const ancestors: AstNode[] = [];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node === null) {
      ancestors.pop();
      continue;
    }
    if (node === undefined) continue;
    visit(node, ancestors);
    stack.push(null);
    ancestors.push(node);
    pushAstChildren(node, stack);
  }
}
