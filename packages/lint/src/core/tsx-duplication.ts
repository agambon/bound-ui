import { GOVERNED_UI_PACKAGE } from '@boundui/contracts/literals';
import {
  attributeName,
  endOf,
  isNode,
  nodeArray,
  startOf,
  staticStringSpan,
  type AstNode,
  type RunState,
} from './tsx-ast.js';

const DUPLICATED_WIDGET_ROLES: Readonly<Record<string, readonly string[]>> = {
  dialog: ['Dialog', 'Drawer'],
  alertdialog: ['AlertDialog'],
  button: ['Button', 'IconButton'],
  alert: ['Alert'],
  tablist: ['Tabs'],
  checkbox: ['Checkbox'],
  switch: ['Switch'],
  progressbar: ['Progress'],
};

function formatComponentChoices(names: readonly string[]): string {
  return names.map((name) => `<${name}>`).join(' or ');
}

const RAW_CONTAINER_TAGS = new Set(['div', 'span', 'section', 'aside', 'p', 'a']);
const PILL_BADGE_CLASS_RE = /\brounded-full\b/;
const BADGE_SURFACE_RE =
  /\b(?:bg-|border|inline-flex|px-|py-|text-xs|font-medium|badge|pill|status)\b/i;

function staticAttr(opening: AstNode, name: string): string | undefined {
  for (const attr of nodeArray(opening['attributes'])) {
    if (attributeName(attr) !== name) continue;
    return isNode(attr['value']) ? staticStringSpan(attr['value'])?.text : undefined;
  }
  return undefined;
}

function hasTextChild(element: AstNode): boolean {
  return nodeArray(element['children']).some((child) => {
    if (child.type === 'JSXText') return String(child['value']).trim().length > 0;
    return child.type === 'JSXExpressionContainer';
  });
}

/**
 * Flags raw HTML wrappers that re-implement governed widgets via ARIA roles
 * (`<div role="dialog|button|alert|alertdialog|tablist|checkbox|switch|progressbar">`)
 * or pill-styled status `<span>` elements duplicating `<Badge>`.
 */
export function checkPrimitiveDuplication(run: RunState, element: AstNode): void {
  const { collector } = run;
  if (!collector.wants('bound/no-primitive-duplication')) return;

  const opening = element['openingElement'];
  if (!isNode(opening)) return;
  const nameNode = opening['name'];
  if (!isNode(nameNode) || nameNode.type !== 'JSXIdentifier') return;
  const tag = nameNode['name'];
  if (typeof tag !== 'string' || !RAW_CONTAINER_TAGS.has(tag)) return;

  const role = staticAttr(opening, 'role')?.trim().toLowerCase();
  if (role !== undefined && Object.hasOwn(DUPLICATED_WIDGET_ROLES, role)) {
    const formatted = formatComponentChoices(DUPLICATED_WIDGET_ROLES[role]!);
    collector.add(
      'bound/no-primitive-duplication',
      `Avoid duplicating governed primitives with <${tag} role="${role}">; use ${formatted} from "${GOVERNED_UI_PACKAGE}".`,
      startOf(nameNode),
      endOf(nameNode),
      { suggestion: `${formatted} from "${GOVERNED_UI_PACKAGE}"` },
    );
    return;
  }

  if (tag === 'span') {
    const ariaHidden = staticAttr(opening, 'aria-hidden');
    if (ariaHidden === 'true') return;
    const classText = staticAttr(opening, 'className') ?? staticAttr(opening, 'class');
    if (
      classText !== undefined &&
      PILL_BADGE_CLASS_RE.test(classText) &&
      BADGE_SURFACE_RE.test(classText) &&
      hasTextChild(element)
    ) {
      collector.add(
        'bound/no-primitive-duplication',
        `Avoid duplicating <Badge> with a pill-styled <span>; use <Badge> from "${GOVERNED_UI_PACKAGE}".`,
        startOf(nameNode),
        endOf(nameNode),
        { suggestion: `<Badge> from "${GOVERNED_UI_PACKAGE}"` },
      );
    }
  }
}
