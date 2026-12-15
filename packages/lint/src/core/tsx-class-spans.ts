import type { TextSpan } from './findings.js';
import { isNode, nodeArray, propertyKey, stringSpan, unwrap, type AstNode } from './tsx-ast.js';

export interface CollectedClassSpan {
  readonly span: TextSpan;
  readonly node: AstNode;
}

const CLASS_HELPER_NAMES: ReadonlySet<string> = new Set([
  'clsx',
  'cn',
  'cva',
  'twMerge',
  'twJoin',
  'cx',
  'classnames',
  'tv',
]);

const VARIANT_HELPER_NAMES: ReadonlySet<string> = new Set(['cva', 'tv']);

const VARIANT_CONFIG_KEYS: ReadonlySet<string> = new Set([
  'base',
  'variants',
  'compoundVariants',
  'compoundSlots',
  'slots',
  'defaultVariants',
  'extend',
]);

const CHAINED_ARRAY_METHODS: ReadonlySet<string> = new Set(['join', 'filter', 'trim']);

/** Every static class string inside a class expression, including class helpers and object keys. */
export function collectStringSpans(value: AstNode, seen?: Set<AstNode>): CollectedClassSpan[] {
  const spans: CollectedClassSpan[] = [];
  collectClassExpressionSpans(value, spans, seen);
  return spans;
}

/** Collects class spans from a standalone recognized class helper call expression. */
export function collectClassHelperCallSpans(
  call: AstNode,
  seen?: Set<AstNode>,
): CollectedClassSpan[] {
  if (call.type !== 'CallExpression') return [];
  const callee = call['callee'];
  if (!isNode(callee) || callee.type !== 'Identifier') return [];
  const name = callee['name'];
  if (typeof name !== 'string' || !CLASS_HELPER_NAMES.has(name)) return [];
  const spans: CollectedClassSpan[] = [];
  if (VARIANT_HELPER_NAMES.has(name)) {
    collectVariantHelperSpans(call, name, spans, seen);
  } else {
    for (const arg of nodeArray(call['arguments'])) {
      collectClassExpressionSpans(arg, spans, seen);
    }
  }
  return spans;
}

function recordLeafSpan(node: AstNode, out: CollectedClassSpan[], seen?: Set<AstNode>): void {
  if (seen) {
    if (seen.has(node)) return;
    seen.add(node);
  }
  const span = stringSpan(node);
  if (span) out.push({ span, node });
}

function collectClassExpressionSpans(
  node: AstNode,
  out: CollectedClassSpan[],
  seen?: Set<AstNode>,
): void {
  const target =
    node.type === 'JSXExpressionContainer' && isNode(node['expression'])
      ? unwrap(node['expression'])
      : unwrap(node);
  switch (target.type) {
    case 'Literal':
    case 'TemplateElement':
      recordLeafSpan(target, out, seen);
      return;
    case 'TemplateLiteral':
      for (const quasi of nodeArray(target['quasis'])) recordLeafSpan(quasi, out, seen);
      for (const expr of nodeArray(target['expressions'])) {
        collectClassExpressionSpans(expr, out, seen);
      }
      return;
    case 'ArrayExpression':
      for (const elem of nodeArray(target['elements'])) {
        collectClassExpressionSpans(elem, out, seen);
      }
      return;
    case 'ObjectExpression':
      // In clsx, cn, and Astro class:list objects, keys are class lists and values are conditions.
      for (const prop of nodeArray(target['properties'])) {
        if (prop.type === 'SpreadElement' && isNode(prop['argument'])) {
          collectClassExpressionSpans(prop['argument'], out, seen);
          continue;
        }
        if (prop.type !== 'Property') continue;
        const key = prop['key'];
        if (!isNode(key)) continue;
        if (prop['computed'] === true) {
          collectClassExpressionSpans(key, out, seen);
        } else if (key.type === 'Literal') {
          recordLeafSpan(key, out, seen);
        }
      }
      return;
    case 'ConditionalExpression':
      if (isNode(target['consequent']))
        collectClassExpressionSpans(target['consequent'], out, seen);
      if (isNode(target['alternate'])) collectClassExpressionSpans(target['alternate'], out, seen);
      return;
    case 'LogicalExpression':
      if (target['operator'] !== '&&' && isNode(target['left'])) {
        collectClassExpressionSpans(target['left'], out, seen);
      }
      if (isNode(target['right'])) collectClassExpressionSpans(target['right'], out, seen);
      return;
    case 'BinaryExpression':
      if (target['operator'] === '+') {
        if (isNode(target['left'])) collectClassExpressionSpans(target['left'], out, seen);
        if (isNode(target['right'])) collectClassExpressionSpans(target['right'], out, seen);
      }
      return;
    case 'CallExpression': {
      const callee = target['callee'];
      if (isNode(callee) && callee.type === 'Identifier' && typeof callee['name'] === 'string') {
        const name = callee['name'];
        if (VARIANT_HELPER_NAMES.has(name)) {
          collectVariantHelperSpans(target, name, out, seen);
        } else if (CLASS_HELPER_NAMES.has(name)) {
          for (const arg of nodeArray(target['arguments'])) {
            collectClassExpressionSpans(arg, out, seen);
          }
        }
        return;
      }
      if (isNode(callee) && callee.type === 'CallExpression') {
        collectClassExpressionSpans(callee, out, seen);
        return;
      }
      if (
        isNode(callee) &&
        callee.type === 'MemberExpression' &&
        isNode(callee['object']) &&
        isNode(callee['property']) &&
        callee['property'].type === 'Identifier' &&
        typeof callee['property']['name'] === 'string' &&
        CHAINED_ARRAY_METHODS.has(callee['property']['name'])
      ) {
        collectClassExpressionSpans(callee['object'], out, seen);
      }
      return;
    }
    case 'SpreadElement':
      if (isNode(target['argument'])) collectClassExpressionSpans(target['argument'], out, seen);
      return;
  }
}

function isVariantConfigObject(node: AstNode, helperName: string, argCount: number): boolean {
  if (node.type !== 'ObjectExpression') return false;
  if (helperName === 'tv') return true;
  if (argCount !== 1) return false;
  return nodeArray(node['properties']).some((prop) => {
    if (prop.type !== 'Property' || prop['computed'] === true) return false;
    const key = propertyKey(prop['key']);
    return key !== undefined && VARIANT_CONFIG_KEYS.has(key);
  });
}

function isSlotClassMap(node: AstNode): boolean {
  const props = nodeArray(node['properties']).filter((p) => p.type === 'Property');
  if (props.length === 0) return false;
  return props.every((prop) => {
    const raw = prop['value'];
    if (!isNode(raw)) return false;
    const value = unwrap(raw);
    return (
      (value.type === 'Literal' && typeof value['value'] === 'string') ||
      value.type === 'TemplateLiteral' ||
      value.type === 'ArrayExpression' ||
      value.type === 'CallExpression'
    );
  });
}

function collectVariantClassValue(
  node: AstNode,
  out: CollectedClassSpan[],
  seen?: Set<AstNode>,
): void {
  const value = unwrap(node);
  if (value.type === 'ObjectExpression' && isSlotClassMap(value)) {
    for (const slot of nodeArray(value['properties'])) {
      if (slot.type === 'Property' && isNode(slot['value'])) {
        collectClassExpressionSpans(slot['value'], out, seen);
      }
    }
    return;
  }
  collectClassExpressionSpans(node, out, seen);
}

/**
 * Extracts classes from classic `cva(base, config)` and single-object `cva({ base, variants,
 * compoundVariants, slots })` / `tv({ ... })` definitions without misreading variant keys.
 */
function collectVariantHelperSpans(
  call: AstNode,
  helperName: string,
  out: CollectedClassSpan[],
  seen?: Set<AstNode>,
): void {
  const args = nodeArray(call['arguments']);
  const first = args[0] ? unwrap(args[0]) : undefined;
  if (first && isVariantConfigObject(first, helperName, args.length)) {
    collectVariantConfigSpans(first, out, seen);
    return;
  }
  if (args[0]) collectClassExpressionSpans(args[0], out, seen);
  const config = args[1] ? unwrap(args[1]) : undefined;
  if (config?.type === 'ObjectExpression') {
    collectVariantConfigSpans(config, out, seen);
  }
}

function collectVariantConfigSpans(
  config: AstNode,
  out: CollectedClassSpan[],
  seen?: Set<AstNode>,
): void {
  for (const prop of nodeArray(config['properties'])) {
    if (prop.type !== 'Property' || prop['computed'] === true) continue;
    const key = propertyKey(prop['key']);
    const rawValue = prop['value'];
    if (!isNode(rawValue)) continue;
    const value = unwrap(rawValue);
    if (key === 'base') {
      collectClassExpressionSpans(rawValue, out, seen);
    } else if (key === 'slots' && value.type === 'ObjectExpression') {
      for (const slot of nodeArray(value['properties'])) {
        if (slot.type === 'Property' && isNode(slot['value'])) {
          collectClassExpressionSpans(slot['value'], out, seen);
        }
      }
    } else if (key === 'variants' && value.type === 'ObjectExpression') {
      for (const group of nodeArray(value['properties'])) {
        if (group.type !== 'Property' || !isNode(group['value'])) continue;
        const groupObj = unwrap(group['value']);
        if (groupObj.type !== 'ObjectExpression') continue;
        for (const variant of nodeArray(groupObj['properties'])) {
          if (variant.type === 'Property' && isNode(variant['value'])) {
            collectVariantClassValue(variant['value'], out, seen);
          }
        }
      }
    } else if (
      (key === 'compoundVariants' || key === 'compoundSlots') &&
      value.type === 'ArrayExpression'
    ) {
      for (const item of nodeArray(value['elements'])) {
        const entry = unwrap(item);
        if (entry.type !== 'ObjectExpression') continue;
        for (const field of nodeArray(entry['properties'])) {
          if (field.type !== 'Property' || field['computed'] === true) continue;
          const fieldKey = propertyKey(field['key']);
          if ((fieldKey === 'class' || fieldKey === 'className') && isNode(field['value'])) {
            collectVariantClassValue(field['value'], out, seen);
          }
        }
      }
    }
  }
}
