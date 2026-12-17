import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parse } from '@babel/parser';
import { COMPONENT_IDS } from '@boundui/contracts/literals';

// Traces @boundui/ui component modules and their composed CSS Modules to record which components
// reference each --bound-* custom property. Anchored to the repository root so running from
// another directory can never write an empty map.
const ROOT = path.resolve(import.meta.dirname, '..');
const uiSrcDir = path.join(ROOT, 'packages', 'ui', 'src');
const uiComponentsDir = path.join(uiSrcDir, 'components');
const uiStylesDir = path.join(uiSrcDir, 'styles');
const uiIndexFile = path.join(uiSrcDir, 'index.ts');
const uiDatePickerFile = path.join(uiSrcDir, 'date-picker.ts');
const themeProviderFile = path.join(uiSrcDir, 'theme', 'ThemeProvider.tsx');
const outFile = path.join(ROOT, 'packages', 'tokens', 'dist', 'token-usage.json');

for (const required of [uiSrcDir, uiComponentsDir, uiIndexFile, uiDatePickerFile]) {
  if (!fs.existsSync(required)) {
    console.error(`scan-token-usage.mjs failed: ${path.relative(ROOT, required)} is missing.`);
    process.exit(1);
  }
}

const tokenRefRe = /var\(\s*(--bound-[a-z0-9-]+)\s*[,)]/g;
const cssTokenCache = new Map();
const astCache = new Map();

function kebabToPascal(id) {
  return id
    .split('-')
    .map((segment) => (segment ? `${segment[0].toUpperCase()}${segment.slice(1)}` : ''))
    .join('');
}

function parseModule(filePath) {
  let cached = astCache.get(filePath);
  if (cached) return cached;
  const source = fs.readFileSync(filePath, 'utf8');
  cached = parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] });
  astCache.set(filePath, cached);
  return cached;
}

function resolveLocalModule(fromFile, specifier) {
  const base = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [
    base,
    `${base}.tsx`,
    `${base}.ts`,
    path.join(base, 'index.tsx'),
    path.join(base, 'index.ts'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      // Verify exact path casing on case-insensitive filesystems so Linux CI stays in parity.
      if (fs.realpathSync.native(candidate) === path.resolve(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

function walkAst(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra') continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value) walkAst(child, visit);
    } else if (value && typeof value.type === 'string') {
      walkAst(value, visit);
    }
  }
}

function collectIdentifiers(node, out) {
  walkAst(node, (sub) => {
    if (sub.type === 'Identifier') out.add(sub.name);
  });
}

/**
 * Collects local identifier names used for rendering or styling (JSX tags, call targets,
 * className expressions, or cx/clsx arguments). Pure identity checks such as Tooltip's
 * FOCUSABLE_COMPONENTS Set are excluded so inspecting child types never inherits their styles.
 */
function collectComposedBindings(program) {
  const active = new Set();
  walkAst(program, (node) => {
    if (node.type === 'JSXOpeningElement') {
      let current = node.name;
      while (current.type === 'JSXMemberExpression') current = current.object;
      if (current.type === 'JSXIdentifier') active.add(current.name);
    } else if (node.type === 'CallExpression') {
      if (node.callee.type === 'Identifier') {
        active.add(node.callee.name);
        if (node.callee.name === 'cx' || node.callee.name === 'clsx') {
          for (const arg of node.arguments) collectIdentifiers(arg, active);
        }
      } else if (
        node.callee.type === 'MemberExpression' &&
        node.callee.object.type === 'Identifier'
      ) {
        active.add(node.callee.object.name);
      }
    } else if (
      node.type === 'JSXAttribute' &&
      node.name.type === 'JSXIdentifier' &&
      node.name.name === 'className'
    ) {
      collectIdentifiers(node.value, active);
    }
  });
  return active;
}

/** Transitively collects local CSS files composed by a TS or TSX entry module. */
function traceCssFiles(entryFile, seen = new Set(), cssFiles = new Set()) {
  if (seen.has(entryFile)) return cssFiles;
  seen.add(entryFile);

  const ast = parseModule(entryFile);
  const active = collectComposedBindings(ast.program);

  for (const node of ast.program.body) {
    if (node.type === 'ImportDeclaration') {
      if (node.importKind === 'type') continue;
      const specifier = node.source.value;
      if (!specifier.startsWith('.')) continue;

      if (specifier.endsWith('.css')) {
        const target = path.resolve(path.dirname(entryFile), specifier);
        if (!fs.existsSync(target)) {
          console.error(
            `scan-token-usage.mjs failed: missing CSS import "${specifier}" in ${path.relative(ROOT, entryFile)}.`,
          );
          process.exit(1);
        }
        cssFiles.add(target);
        continue;
      }

      const valueNames = node.specifiers
        .filter((spec) => spec.importKind !== 'type')
        .map((spec) => spec.local.name);
      if (node.specifiers.length === 0 || valueNames.some((name) => active.has(name))) {
        const target = resolveLocalModule(entryFile, specifier);
        if (target) traceCssFiles(target, seen, cssFiles);
      }
    } else if (
      (node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') &&
      node.exportKind !== 'type' &&
      node.source &&
      node.source.value.startsWith('.')
    ) {
      const target = resolveLocalModule(entryFile, node.source.value);
      if (target) traceCssFiles(target, seen, cssFiles);
    }
  }

  return cssFiles;
}

function tokensInCssFile(cssPath) {
  let cached = cssTokenCache.get(cssPath);
  if (cached) return cached;
  const css = fs.readFileSync(cssPath, 'utf8');
  const tokens = new Set();
  for (const match of css.matchAll(tokenRefRe)) {
    if (match[1]) tokens.add(match[1]);
  }
  cached = [...tokens];
  cssTokenCache.set(cssPath, cached);
  return cached;
}

/** Maps value exports from packages/ui/src/index.ts to their source component module paths. */
function buildBarrelExportMap(indexFile) {
  const map = new Map();
  const ast = parseModule(indexFile);
  for (const node of ast.program.body) {
    if (
      node.type !== 'ExportNamedDeclaration' ||
      node.exportKind === 'type' ||
      !node.source ||
      !node.source.value.startsWith('./components/')
    ) {
      continue;
    }
    const target = resolveLocalModule(indexFile, node.source.value);
    if (!target) continue;
    for (const spec of node.specifiers) {
      if (spec.exportKind === 'type') continue;
      const exported =
        spec.exported.type === 'Identifier' ? spec.exported.name : spec.exported.value;
      map.set(exported, target);
    }
  }
  return map;
}

const usageByToken = new Map();

function recordCssTokens(consumerName, cssFiles) {
  for (const cssPath of cssFiles) {
    for (const token of tokensInCssFile(cssPath)) {
      let consumers = usageByToken.get(token);
      if (!consumers) {
        consumers = new Set();
        usageByToken.set(token, consumers);
      }
      consumers.add(consumerName);
    }
  }
}

const exportToFile = new Map([
  ...buildBarrelExportMap(uiIndexFile),
  ...buildBarrelExportMap(uiDatePickerFile),
]);

for (const id of COMPONENT_IDS) {
  const displayName = kebabToPascal(id);
  const componentDir = path.join(uiComponentsDir, id);
  const cssFiles = new Set();

  if (fs.existsSync(componentDir)) {
    const entries = fs.readdirSync(componentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith('.css')) {
        cssFiles.add(path.join(componentDir, entry.name));
      }
    }
    const primaryTsx = path.join(componentDir, `${displayName}.tsx`);
    const tsxFiles = fs.existsSync(primaryTsx)
      ? [primaryTsx]
      : entries
          .filter((entry) => entry.isFile() && entry.name.endsWith('.tsx'))
          .map((entry) => path.join(componentDir, entry.name));

    for (const tsxFile of tsxFiles) {
      traceCssFiles(tsxFile, new Set(), cssFiles);
    }
  } else {
    const barrelTarget = exportToFile.get(displayName);
    if (!barrelTarget) {
      console.error(
        `scan-token-usage.mjs failed: could not resolve source module for component "${id}" (${displayName}).`,
      );
      process.exit(1);
    }
    traceCssFiles(barrelTarget, new Set(), cssFiles);
  }

  recordCssTokens(displayName, cssFiles);
}

if (fs.existsSync(themeProviderFile)) {
  recordCssTokens('ThemeProvider', traceCssFiles(themeProviderFile));
}

if (fs.existsSync(uiStylesDir)) {
  for (const entry of fs.readdirSync(uiStylesDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.css') && !entry.name.endsWith('.module.css')) {
      const sheetName = entry.name.replace(/\.css$/, '');
      recordCssTokens(sheetName, [path.join(uiStylesDir, entry.name)]);
    }
  }
}

const sortedUsage = {};
for (const token of [...usageByToken.keys()].sort()) {
  sortedUsage[token] = [...usageByToken.get(token)].sort();
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify(sortedUsage, null, 2)}\n`, 'utf8');
console.log(`Generated token-usage.json (${Object.keys(sortedUsage).length} tokens mapped).`);
