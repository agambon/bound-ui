import fs from 'node:fs';
import path from 'node:path';
import postcss, { type AnyNode } from 'postcss';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { CSS_LAYER_ORDER } from '@boundui/contracts/literals';

/** True when a selector is already wrapped in a single balanced :where(...) call. */
function isSingleWhereWrapper(selector: string): boolean {
  if (!selector.startsWith(':where(') || !selector.endsWith(')')) return false;
  let depth = 0;
  for (let i = ':where'.length; i < selector.length; i += 1) {
    const ch = selector[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return i === selector.length - 1;
    }
  }
  return false;
}

const LEGACY_PSEUDO_ELEMENT_RE = /^:(?:before|after|first-line|first-letter)(?![\w-])/i;

/** True when a selector contains a nesting `&` outside quotes and attribute brackets. */
function hasNestingSelector(selector: string): boolean {
  let bracket = 0;
  let quote: string | undefined;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote !== undefined) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = undefined;
      continue;
    }
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '[') bracket += 1;
    else if (ch === ']' && bracket > 0) bracket -= 1;
    else if (bracket === 0 && ch === '&') return true;
  }
  return false;
}

/** Index of the first top-level pseudo-element (`::` or legacy single-colon) outside parens, brackets, and quotes. */
function topLevelPseudoElementIndex(selector: string): number {
  let paren = 0;
  let bracket = 0;
  let quote: string | undefined;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote !== undefined) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = undefined;
      continue;
    }
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') paren += 1;
    else if (ch === ')' && paren > 0) paren -= 1;
    else if (ch === '[') bracket += 1;
    else if (ch === ']' && bracket > 0) bracket -= 1;
    else if (
      paren === 0 &&
      bracket === 0 &&
      ch === ':' &&
      (selector[i + 1] === ':' || LEGACY_PSEUDO_ELEMENT_RE.test(selector.slice(i)))
    ) {
      return i;
    }
  }
  return -1;
}

/** Wraps a selector in :where(...) for zero specificity without breaking pseudo-elements or nested rules. */
function wrapSelectorInWhere(selector: string): string {
  const trimmed = selector.trim();
  if (
    trimmed.length === 0 ||
    isSingleWhereWrapper(trimmed) ||
    /^[>+~]/.test(trimmed) ||
    hasNestingSelector(trimmed)
  ) {
    return trimmed;
  }
  const pseudoIdx = topLevelPseudoElementIndex(trimmed);
  if (pseudoIdx === 0) return trimmed;
  if (pseudoIdx > 0) {
    const base = trimmed.slice(0, pseudoIdx).trimEnd();
    const pseudo = trimmed.slice(pseudoIdx);
    return isSingleWhereWrapper(base) ? `${base}${pseudo}` : `:where(${base})${pseudo}`;
  }
  return `:where(${trimmed})`;
}

function isInsideKeyframes(node: AnyNode): boolean {
  let parent: AnyNode | undefined = node.parent;
  while (parent !== undefined) {
    if (parent.type === 'atrule' && parent.name.toLowerCase().endsWith('keyframes')) {
      return true;
    }
    parent = parent.parent;
  }
  return false;
}

function unwrapBoundComponentsLayer(rawCss: string): string {
  const root = postcss.parse(rawCss);
  root.walkAtRules('layer', (rule) => {
    if (!rule.nodes) {
      rule.remove();
    } else if (rule.params.trim() === 'bound.components') {
      rule.replaceWith(...rule.nodes);
    }
  });
  return `${root.toString().trim()}\n`;
}

function emitLayeredAndUnlayered(rawCss: string): {
  readonly layered: string;
  readonly unlayered: string;
} {
  const unlayered = unwrapBoundComponentsLayer(rawCss);
  const body = unlayered.trim();
  const layered =
    body.length === 0
      ? `${CSS_LAYER_ORDER}\n@layer bound.components {}\n`
      : `${CSS_LAYER_ORDER}\n@layer bound.components {\n${body}\n}\n`;
  return { layered, unlayered };
}

const BARE_CSS_IMPORT_RE = /^\s*import\s+['"][^'"]+\.css['"];\r?\n?/gm;

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'emit-ui-css-artifacts',
      generateBundle(_options, bundle) {
        const coreCssParts: string[] = [];
        const datePickerCssParts: string[] = [];

        for (const [fileName, output] of Object.entries(bundle)) {
          if (output.type === 'asset' && fileName.endsWith('.css')) {
            const source =
              typeof output.source === 'string'
                ? output.source
                : Buffer.from(output.source).toString('utf8');
            if (fileName.includes('date-picker')) {
              datePickerCssParts.push(source);
            } else {
              coreCssParts.push(source);
            }
            delete bundle[fileName];
          } else if (output.type === 'chunk') {
            // Strip bare CSS side-effect imports so direct Node ESM SSR never trips on `.css` files.
            output.code = output.code.replace(BARE_CSS_IMPORT_RE, '');
          }
        }

        const core = emitLayeredAndUnlayered(coreCssParts.join('\n'));
        this.emitFile({ type: 'asset', fileName: 'styles.css', source: core.layered });
        this.emitFile({ type: 'asset', fileName: 'styles.unlayered.css', source: core.unlayered });

        const dp = emitLayeredAndUnlayered(datePickerCssParts.join('\n'));
        this.emitFile({ type: 'asset', fileName: 'date-picker.css', source: dp.layered });
        this.emitFile({
          type: 'asset',
          fileName: 'date-picker.unlayered.css',
          source: dp.unlayered,
        });
      },
      closeBundle() {
        const distDir = path.resolve(import.meta.dirname, 'dist');
        fs.mkdirSync(distDir, { recursive: true });

        // Emit standalone opt-in base stylesheet (layered and zero-specificity unlayered mirror).
        const baseSrcFile = path.resolve(import.meta.dirname, 'src/styles/base.css');
        const baseCss = fs.readFileSync(baseSrcFile, 'utf8');
        const layeredBase = `${CSS_LAYER_ORDER}\n${baseCss.trimStart()}`;
        fs.writeFileSync(
          path.join(distDir, 'base.css'),
          layeredBase.endsWith('\n') ? layeredBase : `${layeredBase}\n`,
          'utf8',
        );

        const baseRoot = postcss.parse(baseCss);
        baseRoot.walkAtRules('layer', (rule) => {
          if (!rule.nodes) {
            rule.remove();
          } else {
            rule.replaceWith(...rule.nodes);
          }
        });
        baseRoot.walkRules((rule) => {
          if (isInsideKeyframes(rule)) return;
          rule.selectors = rule.selectors.map(wrapSelectorInWhere);
        });
        fs.writeFileSync(
          path.join(distDir, 'base.unlayered.css'),
          `${baseRoot.toString().trim()}\n`,
          'utf8',
        );
      },
    },
  ],
  build: {
    assetsInlineLimit: 0,
    lib: {
      entry: {
        index: path.resolve(import.meta.dirname, 'src/index.ts'),
        'date-picker': path.resolve(import.meta.dirname, 'src/date-picker.ts'),
        theme: path.resolve(import.meta.dirname, 'src/theme.ts'),
        'theme-script': path.resolve(import.meta.dirname, 'src/theme-script.ts'),
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    cssCodeSplit: true,
    rollupOptions: {
      external: ['react', 'react-dom', 'react/jsx-runtime', /^@base-ui\/react/, /^@boundui\//],
      output: {
        preserveModules: true,
        preserveModulesRoot: 'src',
        entryFileNames: '[name].js',
        banner: (chunk) => (chunk.name === 'theme-script' ? '' : "'use client';\n"),
      },
    },
  },
});
