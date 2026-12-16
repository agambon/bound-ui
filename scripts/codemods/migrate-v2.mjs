#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';
import MagicString from 'magic-string';

// Migrates @boundui/ui v1 call sites to v2 with range edits, so quotes, comments, and layout survive.
//   1. <Button intent="..."> becomes <Button variant="..."> (danger maps to destructive).
//   2. <Dialog confirmDestructive> becomes <AlertDialog>, and the @boundui/ui import follows.
// Call sites that cannot be migrated safely are reported in `manual` and left untouched.

const UI_SOURCE = '@boundui/ui';
const INTENT_TO_VARIANT = new Map([
  ['danger', 'destructive'],
  ['primary', 'primary'],
  ['secondary', 'secondary'],
  ['ghost', 'ghost'],
]);
// In .ts, .mts, and .cts files `<T>(x: T) => x` is a generic arrow, which the jsx plugin misreads.
const JSX_EXTENSIONS = new Set(['.tsx', '.jsx', '.js', '.mjs', '.cjs']);

function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const [key, child] of Object.entries(node)) {
    if (key === 'loc' || key.endsWith('Comments')) continue;
    if (Array.isArray(child)) {
      for (const item of child) walk(item, visit);
    } else if (child && typeof child.type === 'string') {
      walk(child, visit);
    }
  }
}

function findAttribute(opening, name) {
  return opening.attributes.find(
    (attr) =>
      attr.type === 'JSXAttribute' && attr.name.type === 'JSXIdentifier' && attr.name.name === name,
  );
}

/** Returns the string literal node for `x="v"` or `x={'v'}`, or null for dynamic values. */
function stringLiteralOf(attr) {
  const value = attr.value;
  if (value?.type === 'StringLiteral') return value;
  if (value?.type === 'JSXExpressionContainer' && value.expression.type === 'StringLiteral') {
    return value.expression;
  }
  return null;
}

/** Reads a boolean JSX attribute: bare `x` is true, `x={true|false}` is literal, anything else is null. */
function booleanOf(attr) {
  if (attr.value === null) return true;
  const expression = attr.value.type === 'JSXExpressionContainer' ? attr.value.expression : null;
  return expression?.type === 'BooleanLiteral' ? expression.value : null;
}

function position(node) {
  return `${node.loc.start.line}:${node.loc.start.column + 1}`;
}

/** Picks a local name for AlertDialog that no identifier in the file already uses. */
function freeAlertDialogName(usedNames) {
  if (!usedNames.has('AlertDialog')) return 'AlertDialog';
  let name = 'BoundAlertDialog';
  for (let n = 2; usedNames.has(name); n += 1) name = `BoundAlertDialog${n}`;
  return name;
}

/**
 * @param {string} code
 * @param {{ filename?: string }} [options] The extension picks the parser plugins; defaults to TSX.
 * @returns {{
 *   code: string;
 *   changed: boolean;
 *   changes: string[];
 *   manual: Array<{ line: number; reason: string }>;
 * }}
 */
export function transformSource(code, { filename = 'source.tsx' } = {}) {
  const jsx = JSX_EXTENSIONS.has(path.extname(filename).toLowerCase());
  const ast = parse(code, {
    sourceType: 'module',
    plugins: jsx ? ['typescript', 'jsx'] : ['typescript'],
  });
  const out = new MagicString(code);
  const changes = [];
  const manual = [];
  const flag = (node, reason) => manual.push({ line: node.loc.start.line, reason });

  // Maps imported @boundui/ui names to their local bindings so aliased imports migrate too.
  const imports = new Map();
  const namespaces = new Set();
  for (const decl of ast.program.body) {
    if (decl.type !== 'ImportDeclaration' || decl.source.value !== UI_SOURCE) continue;
    if (decl.importKind === 'type') continue;
    for (const spec of decl.specifiers) {
      if (spec.type === 'ImportNamespaceSpecifier') namespaces.add(spec.local.name);
      if (spec.type !== 'ImportSpecifier' || spec.importKind === 'type') continue;
      const imported =
        spec.imported.type === 'Identifier' ? spec.imported.name : spec.imported.value;
      imports.set(imported, { local: spec.local.name, spec, decl });
    }
  }

  const buttonName = imports.get('Button')?.local;
  const dialogName = imports.get('Dialog')?.local;
  if (!buttonName && !dialogName && namespaces.size === 0) {
    return { code, changed: false, changes, manual };
  }

  const usedNames = new Set();
  walk(ast.program, (node) => {
    if (node.type === 'Identifier' || node.type === 'JSXIdentifier') usedNames.add(node.name);
  });
  const alertDialogName = imports.get('AlertDialog')?.local ?? freeAlertDialogName(usedNames);

  const removeAttribute = (attr) => {
    // Remove the whitespace that separated the attribute so the tag keeps its original layout.
    let start = attr.start;
    while (start > 0 && /\s/.test(code[start - 1])) start -= 1;
    out.remove(start, attr.end);
  };

  const migrateButton = (opening) => {
    const intent = findAttribute(opening, 'intent');
    if (!intent) return;
    if (findAttribute(opening, 'variant')) {
      flag(
        intent,
        'Button sets both intent and variant; keep the intended variant and delete intent.',
      );
      return;
    }
    const literal = stringLiteralOf(intent);
    if (!literal) {
      flag(
        intent,
        'Button intent is dynamic; map it to variant by hand (danger becomes destructive).',
      );
      return;
    }
    const variant = INTENT_TO_VARIANT.get(literal.value);
    if (!variant) {
      flag(
        intent,
        `Button intent="${literal.value}" has no v2 variant; choose primary, secondary, ghost, or destructive.`,
      );
      return;
    }
    out.overwrite(intent.name.start, intent.name.end, 'variant');
    if (variant !== literal.value) out.overwrite(literal.start + 1, literal.end - 1, variant);
    changes.push(`${position(intent)} Button intent="${literal.value}" -> variant="${variant}"`);
  };

  const migratedNameNodes = new Set();
  const migrateDialog = (element) => {
    const opening = element.openingElement;
    const confirm = findAttribute(opening, 'confirmDestructive');
    if (!confirm) return;
    const enabled = booleanOf(confirm);
    if (enabled === null) {
      flag(
        confirm,
        'Dialog confirmDestructive is dynamic; split it into Dialog and AlertDialog by hand.',
      );
      return;
    }
    removeAttribute(confirm);
    if (!enabled) {
      changes.push(`${position(confirm)} Dialog confirmDestructive={false} removed`);
      return;
    }
    for (const tag of [opening, element.closingElement]) {
      if (!tag) continue;
      out.overwrite(tag.name.start, tag.name.end, alertDialogName);
      migratedNameNodes.add(tag.name);
    }
    changes.push(
      `${position(opening)} Dialog confirmDestructive -> ${alertDialogName} (add title, description, confirmLabel, cancelLabel, onConfirm)`,
    );
  };

  // Namespace call sites (<UI.Button intent>) are reported rather than rewritten.
  const flagNamespaced = (opening) => {
    const { object, property } = opening.name;
    if (object.type !== 'JSXIdentifier' || !namespaces.has(object.name)) return;
    const v1Prop = { Button: 'intent', Dialog: 'confirmDestructive' }[property.name];
    const attr = v1Prop && findAttribute(opening, v1Prop);
    if (attr) {
      flag(
        attr,
        `${object.name}.${property.name} ${v1Prop} goes through a namespace import; migrate it by hand.`,
      );
    }
  };

  const dialogReferences = [];
  walk(ast.program, (node) => {
    if (node.type === 'JSXElement') {
      const name = node.openingElement.name;
      if (name.type === 'JSXIdentifier') {
        if (name.name === buttonName) migrateButton(node.openingElement);
        if (name.name === dialogName) migrateDialog(node);
      } else if (name.type === 'JSXMemberExpression') {
        flagNamespaced(node.openingElement);
      }
    }
    if ((node.type === 'Identifier' || node.type === 'JSXIdentifier') && node.name === dialogName) {
      dialogReferences.push(node);
    }
  });

  if (migratedNameNodes.size > 0) {
    const { spec, decl } = imports.get('Dialog');
    const remaining = dialogReferences.filter(
      (node) => node !== spec.local && node !== spec.imported && !migratedNameNodes.has(node),
    );
    const addAlertDialog = !imports.has('AlertDialog');
    const dropDialog = remaining.length === 0;
    const specifier =
      alertDialogName === 'AlertDialog' ? 'AlertDialog' : `AlertDialog as ${alertDialogName}`;

    if (dropDialog && addAlertDialog) {
      out.overwrite(spec.start, spec.end, specifier);
    } else {
      if (addAlertDialog) out.appendLeft(spec.end, `, ${specifier}`);
      if (dropDialog) removeSpecifier(out, code, decl, spec);
    }
    if (addAlertDialog) changes.push(`${position(decl)} import ${specifier} from ${UI_SOURCE}`);
    if (dropDialog) changes.push(`${position(decl)} drop unused Dialog import`);
  }

  manual.sort((a, b) => a.line - b.line);
  return { code: out.toString(), changed: out.hasChanged(), changes, manual };
}

function removeSpecifier(out, code, decl, spec) {
  const specs = decl.specifiers;
  const index = specs.indexOf(spec);
  if (specs.length === 1) {
    const lineBreak = /^\r?\n/.exec(code.slice(decl.end));
    out.remove(decl.start, decl.end + (lineBreak?.[0].length ?? 0));
  } else if (index < specs.length - 1) {
    out.remove(spec.start, specs[index + 1].start);
  } else {
    out.remove(specs[index - 1].end, spec.end);
  }
}

const SOURCE_FILE = /\.[cm]?[jt]sx?$/;
const SKIPPED_NAMES = new Set(['node_modules', 'dist', '.git', '.astro']);
const UI_IMPORT = /\bfrom\s*['"]@boundui\/ui['"]|\bimport\s*['"]@boundui\/ui['"]/;

/**
 * Collects migratable sources and .astro files. Never follows symbolic links or junctions, so a
 * link cannot pull files from outside the target into the scan or into --write.
 */
function collectFiles(target, found) {
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink()) {
    found.links.push(target);
    return found;
  }
  if (stat.isFile()) {
    if (SOURCE_FILE.test(target)) found.sources.push(target);
    else if (target.endsWith('.astro')) found.astro.push(target);
    return found;
  }
  if (!stat.isDirectory()) return found;
  for (const entry of fs.readdirSync(target)) {
    if (SKIPPED_NAMES.has(entry)) continue;
    collectFiles(path.join(target, entry), found);
  }
  return found;
}

const USAGE = 'Usage: node scripts/codemods/migrate-v2.mjs [--write] <paths...>';
const EXIT_OK = 0;
const EXIT_ERROR = 1;
const EXIT_MANUAL = 2;

function main(argv) {
  const unknown = argv.filter((arg) => arg.startsWith('--') && arg !== '--write');
  if (unknown.length > 0) {
    console.error(`Unknown option ${unknown.join(', ')}.`);
    console.error(USAGE);
    return EXIT_ERROR;
  }
  const write = argv.includes('--write');
  const targets = argv.filter((arg) => arg !== '--write');
  if (targets.length === 0) {
    console.error(USAGE);
    return EXIT_ERROR;
  }

  const missing = targets.filter(
    (target) => !fs.lstatSync(path.resolve(target), { throwIfNoEntry: false }),
  );
  if (missing.length > 0) {
    for (const target of missing) console.error(`Path not found: ${target}`);
    return EXIT_ERROR;
  }

  const found = { sources: [], astro: [], links: [] };
  for (const target of targets) collectFiles(path.resolve(target), found);
  const label = (file) => path.relative(process.cwd(), file).replace(/\\/g, '/');

  let changedFiles = 0;
  let failures = 0;
  const review = [];
  for (const file of found.sources) {
    let result;
    try {
      result = transformSource(fs.readFileSync(file, 'utf8'), { filename: file });
    } catch (error) {
      failures += 1;
      console.error(`${label(file)}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    for (const item of result.manual) review.push(`${label(file)}:${item.line} ${item.reason}`);
    if (!result.changed) continue;
    changedFiles += 1;
    for (const change of result.changes) console.log(`${label(file)}:${change}`);
    if (write) fs.writeFileSync(file, result.code, 'utf8');
  }

  const astroImports = found.astro.filter((file) => UI_IMPORT.test(fs.readFileSync(file, 'utf8')));
  for (const file of astroImports) {
    review.push(`${label(file)} imports ${UI_SOURCE}; .astro files are skipped, migrate by hand.`);
  }
  for (const link of found.links) console.log(`${label(link)}: skipped symbolic link.`);

  console.log(
    write
      ? `Migrated ${changedFiles} file(s).`
      : `${changedFiles} file(s) would change. Re-run with --write to apply.`,
  );
  if (review.length > 0) {
    console.error(
      `Manual review needed for ${review.length} call site(s), including ${astroImports.length} skipped .astro file(s):`,
    );
    for (const line of review) console.error(`  ${line}`);
  }
  if (failures > 0) return EXIT_ERROR;
  return review.length > 0 ? EXIT_MANUAL : EXIT_OK;
}

/** Compares real paths so junctions, symlinks, and drive letter case never skip main() on Windows. */
function isEntryPoint() {
  const invoked = process.argv[1];
  if (!invoked || !fs.existsSync(invoked)) return false;
  const canonical = (file) => {
    const real = fs.realpathSync(file);
    return process.platform === 'win32' ? real.toLowerCase() : real;
  };
  return canonical(invoked) === canonical(fileURLToPath(import.meta.url));
}

if (isEntryPoint()) {
  process.exitCode = main(process.argv.slice(2));
}
