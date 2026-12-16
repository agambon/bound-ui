import contractsJson from '@boundui/contracts/contracts.json' with { type: 'json' };
import { GOVERNED_UI_PACKAGE } from '@boundui/contracts/literals';
import { messages } from './findings.js';
import type { ComponentReplacement } from './index.js';
import {
  attributeName,
  endOf,
  isNode,
  nodeArray,
  nodeRange,
  startOf,
  staticStringSpan,
  unwrap,
  type AstNode,
  type RunState,
} from './tsx-ast.js';
import type { TextEdit } from './types.js';

interface ContractGovernanceEntry {
  readonly displayName: string;
  readonly importPath: string;
  readonly requiresLabel: boolean;
  readonly replaces?:
    | {
        readonly element: string;
        readonly inputTypes?: readonly string[] | undefined;
      }
    | undefined;
}

const CONTRACT_ENTRIES = (
  contractsJson as { readonly components: readonly ContractGovernanceEntry[] }
).components;

/** Governed components whose public props require a visible `label`, derived from contracts. */
export const LABELED_COMPONENTS: ReadonlySet<string> = new Set(
  CONTRACT_ENTRIES.filter((entry) => entry.requiresLabel).map((entry) => entry.displayName),
);

/** Default raw HTML element to governed component mapping derived from contracts `replaces`. */
export const DEFAULT_COMPONENT_MAP: Readonly<Record<string, ComponentReplacement>> =
  Object.fromEntries(
    CONTRACT_ENTRIES.filter(
      (entry): entry is ContractGovernanceEntry & { replaces: { element: string } } =>
        entry.replaces !== undefined && entry.replaces.inputTypes === undefined,
    ).map((entry) => [
      entry.replaces.element,
      { component: entry.displayName, importPath: entry.importPath },
    ]),
  );

/** Per-tag override entry in bound-guard.config.json; `false` opts out of a default mapping. */
export type ComponentMapOverride = ComponentReplacement | false;

/**
 * Merges config overrides onto the contract-derived `DEFAULT_COMPONENT_MAP`.
 * Any tag mapped to `false` is removed; any tag mapped to a replacement overrides or extends it.
 */
export function resolveComponentMap(
  overrides?: Readonly<Record<string, ComponentMapOverride>> | undefined,
): Record<string, ComponentReplacement> {
  const resolved: Record<string, ComponentReplacement> = { ...DEFAULT_COMPONENT_MAP };
  if (!overrides) return resolved;
  for (const [tag, entry] of Object.entries(overrides)) {
    if (entry === false) {
      delete resolved[tag];
    } else {
      resolved[tag] = entry;
    }
  }
  return resolved;
}

/** Specific `<input type="...">` replacements derived from contracts (e.g. checkbox -> Checkbox). */
const INPUT_TYPE_COMPONENTS: ReadonlyMap<string, string> = new Map(
  CONTRACT_ENTRIES.flatMap((entry) =>
    entry.replaces?.element === 'input' && entry.replaces.inputTypes
      ? entry.replaces.inputTypes.map((type) => [type.toLowerCase(), entry.displayName] as const)
      : [],
  ),
);

/** Input types whose native control has no governed replacement. */
export const UNGOVERNED_INPUT_TYPES: ReadonlySet<string> = new Set([
  'hidden',
  'file',
  'date',
  'color',
  'time',
  'datetime-local',
  'month',
  'week',
  'image',
]);

/** Input types that act as buttons and map to Button (never auto-renamed since value becomes children). */
const BUTTON_INPUT_TYPES: ReadonlySet<string> = new Set(['submit', 'reset', 'button']);

/** Tag renames below mirror the public @boundui/ui prop interfaces, so they apply to it only. */
const GOVERNED_IMPORT_PATH = GOVERNED_UI_PACKAGE;

/** Decides whether one JSX attribute value (undefined for a bare attribute) is accepted. */
type AttributeCheck = (value: AstNode | undefined) => boolean;

const anyValue: AttributeCheck = () => true;

const staticOneOf =
  (allowed: readonly string[]): AttributeCheck =>
  (value) => {
    const span = value === undefined ? undefined : staticStringSpan(value);
    return span !== undefined && allowed.includes(span.text);
  };

/** The governed Button's `onClick` takes no arguments, so only zero parameter functions fit. */
const zeroArgumentFunction: AttributeCheck = (value) => {
  if (value?.type !== 'JSXExpressionContainer' || !isNode(value['expression'])) return false;
  const fn = unwrap(value['expression']);
  const isFunction = fn.type === 'ArrowFunctionExpression' || fn.type === 'FunctionExpression';
  return isFunction && Array.isArray(fn['params']) && fn['params'].length === 0;
};

/**
 * Exact prop allow-lists of the governed components a raw control can be renamed to. A
 * rename happens only when the element has content (Button requires children) and every
 * attribute is listed here; anything else (className, id, style, aria-*, data-*, spreads,
 * event handlers with parameters) is reported without an edit, because the renamed
 * element would not type check against the public @boundui/ui prop interfaces.
 *
 * Input and Textarea are absent on purpose: both require a `label` prop that no native
 * attribute supplies, so raw `<input>` and `<textarea>` are reported without a rename.
 */
const SAFE_RENAMES: Readonly<Record<string, Readonly<Record<string, AttributeCheck>>>> = {
  Button: {
    key: anyValue,
    type: staticOneOf(['button', 'submit', 'reset']),
    disabled: anyValue,
    onClick: zeroArgumentFunction,
  },
};

export function checkRawControl(run: RunState, element: AstNode): void {
  const { collector, context } = run;
  if (!collector.wants('bound/no-raw-html-controls')) return;
  const opening = element['openingElement'];
  if (!isNode(opening)) return;
  const nameNode = opening['name'];
  if (!isNode(nameNode)) return;

  const extracted = extractRawControlName(nameNode);
  if (!extracted) return;
  const { tag, displayTag, isMember } = extracted;
  if (!Object.hasOwn(context.componentMap, tag)) return;
  const mapped = context.componentMap[tag];
  if (!mapped) return;

  let target: ComponentReplacement = mapped;
  let label = displayTag;
  const mappedIsGoverned = mapped.importPath === GOVERNED_IMPORT_PATH;
  if (tag === 'input') {
    const type = staticAttributeText(opening, 'type')?.trim().toLowerCase();
    if (type !== undefined && UNGOVERNED_INPUT_TYPES.has(type)) return;
    const explicitTypeKey = type === undefined ? undefined : `input[type="${type}"]`;
    const explicitTypeMapped =
      explicitTypeKey !== undefined && Object.hasOwn(context.componentMap, explicitTypeKey)
        ? context.componentMap[explicitTypeKey]
        : undefined;
    if (explicitTypeMapped) {
      target = explicitTypeMapped;
      label = `${displayTag} type="${type}"`;
    } else if (mappedIsGoverned) {
      const typedComponent = type === undefined ? undefined : INPUT_TYPE_COMPONENTS.get(type);
      if (typedComponent !== undefined) {
        target = { component: typedComponent, importPath: mapped.importPath };
        label = `${displayTag} type="${type}"`;
      } else if (type !== undefined && BUTTON_INPUT_TYPES.has(type)) {
        target = context.componentMap['button'] ?? {
          component: 'Button',
          importPath: mapped.importPath,
        };
        label = `${displayTag} type="${type}"`;
      }
    } else if (
      type !== undefined &&
      (INPUT_TYPE_COMPONENTS.has(type) || BUTTON_INPUT_TYPES.has(type))
    ) {
      label = `${displayTag} type="${type}"`;
      collector.add(
        'bound/no-raw-html-controls',
        `Avoid raw <${label}>; map 'input[type="${type}"]' in componentMap to your custom replacement component.`,
        startOf(nameNode),
        endOf(nameNode),
        { edits: [] },
      );
      return;
    }
  }

  const governed = target.importPath === GOVERNED_IMPORT_PATH;
  const labeled = governed && LABELED_COMPONENTS.has(target.component);
  // Never auto-rename member expressions (<motion.button>) or <input> elements.
  const edits =
    !isMember && tag !== 'input' && governed && isSafeRename(element, opening, target.component)
      ? renameEdits(element, nameNode, target.component)
      : [];
  collector.add(
    'bound/no-raw-html-controls',
    messages.rawControl(label, target, labeled),
    startOf(nameNode),
    endOf(nameNode),
    {
      suggestion: `<${target.component}${labeled ? ' label="..."' : ''}> from "${target.importPath}"`,
      edits,
      requiredImport: edits.length > 0 ? target : undefined,
    },
  );
}

/**
 * Extracts a lowercase HTML tag from either a plain JSXIdentifier (`<button>`) or a
 * JSXMemberExpression (`<motion.button>`, `<styled.input>`). Capitalized identifiers
 * and properties (`<Button>`, `<Dialog.Trigger>`) are components and return undefined.
 */
function extractRawControlName(
  nameNode: AstNode,
): { readonly tag: string; readonly displayTag: string; readonly isMember: boolean } | undefined {
  if (nameNode.type === 'JSXIdentifier') {
    const tag = nameNode['name'];
    if (typeof tag !== 'string' || !/^[a-z]/.test(tag)) return undefined;
    return { tag, displayTag: tag, isMember: false };
  }
  if (nameNode.type === 'JSXMemberExpression') {
    const property = nameNode['property'];
    if (!isNode(property) || property.type !== 'JSXIdentifier') return undefined;
    const tag = property['name'];
    if (typeof tag !== 'string' || !/^[a-z]/.test(tag)) return undefined;
    const displayTag = jsxNameText(nameNode) ?? tag;
    return { tag, displayTag, isMember: true };
  }
  return undefined;
}

function jsxNameText(node: AstNode): string | undefined {
  if (node.type === 'JSXIdentifier' && typeof node['name'] === 'string') return node['name'];
  if (node.type === 'JSXMemberExpression' && isNode(node['object']) && isNode(node['property'])) {
    const left = jsxNameText(node['object']);
    const right = jsxNameText(node['property']);
    return left && right ? `${left}.${right}` : undefined;
  }
  return undefined;
}

/** True when renaming the tag yields an element that type checks against the governed props. */
function isSafeRename(element: AstNode, opening: AstNode, component: string): boolean {
  if (!Object.hasOwn(SAFE_RENAMES, component) || !hasContent(element)) return false;
  const props = SAFE_RENAMES[component] as Readonly<Record<string, AttributeCheck>>;
  return nodeArray(opening['attributes']).every((attribute) => {
    // Spreads and Astro attribute forms cannot be checked against the allow-list.
    if (attribute.type !== 'JSXAttribute') return false;
    const name = attributeName(attribute);
    if (name === undefined || !Object.hasOwn(props, name)) return false;
    const check = props[name] as AttributeCheck;
    return check(isNode(attribute['value']) ? attribute['value'] : undefined);
  });
}

function renameEdits(element: AstNode, nameNode: AstNode, component: string): TextEdit[] {
  const closing = element['closingElement'];
  const closingName = isNode(closing) && isNode(closing['name']) ? closing['name'] : undefined;
  const edits: TextEdit[] = [];
  for (const node of [nameNode, closingName]) {
    const range = node ? nodeRange(node) : undefined;
    if (range) edits.push({ start: range[0], end: range[1], text: component });
  }
  return edits;
}

/** Whether an element has children other than whitespace text and empty expressions. */
function hasContent(element: AstNode): boolean {
  return nodeArray(element['children']).some((child) => {
    if (child.type === 'JSXText') return String(child['value']).trim() !== '';
    if (child.type === 'JSXExpressionContainer') {
      return !isNode(child['expression']) || child['expression'].type !== 'JSXEmptyExpression';
    }
    return true;
  });
}

/** Static text of the first attribute named `name`; undefined when absent or dynamic. */
function staticAttributeText(opening: AstNode, name: string): string | undefined {
  for (const attribute of nodeArray(opening['attributes'])) {
    if (attributeName(attribute) !== name) continue;
    return isNode(attribute['value']) ? staticStringSpan(attribute['value'])?.text : undefined;
  }
  return undefined;
}
