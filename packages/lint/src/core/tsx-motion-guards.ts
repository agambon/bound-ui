import { parseDurationMs } from './css-motion-governance.js';
import {
  collectEscapeFlags,
  isNode,
  isRecord,
  nodeArray,
  nodeRange,
  numericLiteral,
  propertyKey,
  pushAstChildren,
  staticStringSpan,
  unwrap,
  type AstNode,
  type EscapeFlags,
  type RunState,
} from './tsx-ast.js';

const WAAPI_OPTION_KEYS = new Set([
  'duration',
  'delay',
  'endDelay',
  'easing',
  'fill',
  'direction',
  'iterations',
  'iterationStart',
  'composite',
  'pseudoElement',
  'playbackRate',
]);

const GUARD_IDENTIFIERS = new Set([
  'resolveMotionForElement',
  'selectMotionTransition',
  'useResolvedMotion',
  'useMotionPreference',
]);

const SCOPE_TYPES = new Set([
  'Program',
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'StaticBlock',
]);

const NESTED_FN_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
]);

const SKIPPED_SCOPE_TYPES = new Set([
  'ImportDeclaration',
  'ExportAllDeclaration',
  'TSTypeAliasDeclaration',
  'TSInterfaceDeclaration',
  'TSTypeAnnotation',
  'TSTypeReference',
]);

/** Walks every non-computed static property of an ObjectExpression with per-property escape flags. */
export function forEachObjectProperty(
  run: RunState,
  obj: AstNode,
  inherited: EscapeFlags,
  visit: (prop: AstNode, keyNode: AstNode, key: string, val: AstNode, esc: EscapeFlags) => void,
): void {
  let prevEnd = nodeRange(obj)?.[0];
  for (const prop of nodeArray(obj['properties'])) {
    const range = nodeRange(prop);
    if (prop.type !== 'Property' || prop['computed'] === true) {
      prevEnd = range?.[1] ?? prevEnd;
      continue;
    }
    const keyNode = prop['key'];
    const key = propertyKey(keyNode);
    const rawVal = prop['value'];
    const escapes = collectEscapeFlags(run, prop, inherited, prevEnd);
    prevEnd = range?.[1] ?? prevEnd;
    if (key !== undefined && isNode(keyNode) && isNode(rawVal)) {
      visit(prop, keyNode, key, unwrap(rawVal), escapes);
    }
  }
}

/** True when a timing option literal or `{ duration }` object explicitly specifies zero duration. */
export function isZeroDurationOption(node: AstNode | undefined, allowTimeString: boolean): boolean {
  if (node === undefined) return false;
  const num = numericLiteral(node);
  if (num !== undefined) return num.value === 0;
  if (node.type !== 'ObjectExpression') return false;
  for (const prop of nodeArray(node['properties'])) {
    if (prop.type !== 'Property' || prop['computed'] === true) continue;
    if (propertyKey(prop['key']) !== 'duration' || !isNode(prop['value'])) continue;
    const val = unwrap(prop['value']);
    const durNum = numericLiteral(val);
    if (durNum !== undefined) return durNum.value === 0;
    const str = allowTimeString ? staticStringSpan(val) : undefined;
    return str !== undefined && parseDurationMs(str.text) === 0;
  }
  return false;
}

/** Collects ArrayExpression and ObjectExpression keyframe branches from a WAAPI keyframes argument. */
export function collectWaapiKeyframeNodes(node: AstNode): AstNode[] {
  const out: AstNode[] = [];
  const stack: AstNode[] = [node];
  while (stack.length > 0) {
    const cur = unwrap(stack.pop() as AstNode);
    if (cur.type === 'ArrayExpression' || cur.type === 'ObjectExpression') {
      out.push(cur);
    } else if (cur.type === 'ConditionalExpression') {
      if (isNode(cur['alternate'])) stack.push(cur['alternate']);
      if (isNode(cur['consequent'])) stack.push(cur['consequent']);
    } else if (cur.type === 'LogicalExpression') {
      if (isNode(cur['right'])) stack.push(cur['right']);
      if (isNode(cur['left'])) stack.push(cur['left']);
    }
  }
  return out;
}

/** True when an ObjectExpression contains at least one standard WAAPI timing option property. */
export function hasWaapiOptionKey(obj: AstNode): boolean {
  return nodeArray(obj['properties']).some(
    (p) =>
      p.type === 'Property' &&
      p['computed'] !== true &&
      WAAPI_OPTION_KEYS.has(propertyKey(p['key']) ?? ''),
  );
}

/**
 * True when any enclosing function or top-level lexical scope directly references a governed
 * reduced-motion helper or a `prefers-reduced-motion` query literal (ignoring imports and sibling
 * nested function bodies).
 */
export function hasEnclosingReducedMotionGuard(
  ancestors: readonly AstNode[],
  cache: Map<AstNode, boolean>,
): boolean {
  for (let i = ancestors.length - 1; i >= 0; i -= 1) {
    const scope = ancestors[i] as AstNode;
    if (SCOPE_TYPES.has(scope.type) && scopeHasReducedMotionGuard(scope, cache)) return true;
  }
  return false;
}

function scopeHasReducedMotionGuard(scope: AstNode, cache: Map<AstNode, boolean>): boolean {
  const cached = cache.get(scope);
  if (cached !== undefined) return cached;
  const stack: (AstNode | null)[] = [];
  const body = scope['body'];
  if (Array.isArray(body)) {
    for (let i = body.length - 1; i >= 0; i -= 1) {
      if (isNode(body[i])) stack.push(body[i] as AstNode);
    }
  } else if (isNode(body)) {
    stack.push(body);
  }
  let found = false;
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || SKIPPED_SCOPE_TYPES.has(node.type) || NESTED_FN_TYPES.has(node.type)) continue;
    if (node.type === 'ExportNamedDeclaration') {
      if (isNode(node['declaration'])) stack.push(node['declaration']);
      continue;
    }
    if (isReducedMotionGuardNode(node)) {
      found = true;
      break;
    }
    pushAstChildren(node, stack);
  }
  cache.set(scope, found);
  return found;
}

function isReducedMotionGuardNode(node: AstNode): boolean {
  if (node.type === 'Identifier' && typeof node['name'] === 'string') {
    return GUARD_IDENTIFIERS.has(node['name']);
  }
  if (node.type === 'Literal' && typeof node['value'] === 'string') {
    return node['value'].toLowerCase().includes('prefers-reduced-motion');
  }
  if (node.type === 'TemplateElement' && isRecord(node['value'])) {
    const raw = node['value']['raw'];
    return typeof raw === 'string' && raw.toLowerCase().includes('prefers-reduced-motion');
  }
  return false;
}
