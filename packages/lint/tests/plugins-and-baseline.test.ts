import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as astroParser from 'astro-eslint-parser';
import { Linter } from 'eslint';
import stylelint from 'stylelint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { LINT_RULE_IDS } from '@boundui/contracts/literals';
import { loadBoundGuardConfig } from '../src/config/index.js';
import { resolveRepoRelative } from '../src/repo-path.js';
import {
  assertBaselineShrinks,
  auditBoundSuppressions,
  createBaseline,
  diffAgainstBaseline,
  entriesFromStylelintResults,
  findUnexplainedSuppressions,
  fingerprintEntry,
  normalizeRepoPath,
  parseBaseline,
  serializeBaseline,
  type StylelintBaselineEntry,
} from '../src/baseline/index.js';
import { DEFAULT_RULE_LEVELS, lintCss, lintTsx, type LintDiagnostic } from '../src/core/index.js';
import boundEslintPlugin, {
  BASE_UI_IMPORT_RESTRICTION_PATTERNS,
  BASE_UI_IMPORT_RESTRICTION_PATHS,
  BASE_UI_RESTRICTED_IMPORTS,
  BOUND_ESLINT_PLUGIN_NAME,
  BOUND_ESLINT_RULE_IDS,
  agentStrictConfig,
  createBoundEslintPlugin,
  recommendedConfig,
  requireBoundSuppressionReasonConfig,
  type BoundEslintRuleName,
} from '../src/eslint/index.js';
import {
  BOUND_STYLELINT_RULE_IDS,
  createBoundStylelintPlugins,
  recommendedStylelintRules,
} from '../src/stylelint/index.js';
import { context, ruleOptions } from './fixtures.js';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const defaultGuardOptions = loadBoundGuardConfig(repoRoot).eslintOptions;

const TSX_SOURCE = [
  "import { useState } from 'react';",
  'export function Panel({ tone }: { tone?: string }) {',
  '  const [open] = useState(false);',
  '  return (',
  '    <section',
  '      className={cn("bg-[#fff] p-[13px]", tone && `text-blue-600',
  '        mt-17 ${tone} border-red-500`)}',
  "      style={{ color: '#ff0000', padding: 13, '--row-offset': '12px', width: 300 }}",
  '    >',
  '      <button type="button">Save</button>',
  '      <input type="hidden" name="id" />',
  '      <textarea />',
  "      <span data-token={'var(--bound-text-primay)'} />",
  '      <svg><path fill="#123456" stroke="currentColor" /></svg>',
  '    </section>',
  '  );',
  '}',
].join('\n');

const CSS_SOURCE = [
  ':root {',
  '  --bound-action-primary-bg: var(--custom-bg);',
  '  --bound-comp-button-radius: var(--bound-radius-md);',
  '}',
  '.card {',
  '  color: #13171d;',
  '  background: color-mix(in oklch, var(--bound-surface-canvas) 80%, transparent);',
  '  padding: 13px calc(var(--bound-space-4) - 1px);',
  '  border: 1px solid red;',
  '  margin-bottom: env(safe-area-inset-bottom);',
  '  outline-color: var(--bound-focus-rng);',
  '  border-radius: 9999px;',
  '}',
].join('\n');

type Comparable = Pick<
  LintDiagnostic,
  'ruleId' | 'message' | 'line' | 'column' | 'endLine' | 'endColumn'
>;

const comparable = (d: Comparable): Comparable => ({
  ruleId: d.ruleId,
  message: d.message,
  line: d.line,
  column: d.column,
  endLine: d.endLine,
  endColumn: d.endColumn,
});

function eslintConfig(
  parser?: Linter.Parser,
  names: readonly string[] = Object.keys(BOUND_ESLINT_RULE_IDS),
  options = ruleOptions,
): Linter.Config[] {
  const rules: Linter.RulesRecord = {};
  for (const name of names) {
    rules[`${BOUND_ESLINT_PLUGIN_NAME}/${name}`] = ['error', options];
  }
  return [
    {
      files: ['**/*.tsx', '**/*.jsx'],
      languageOptions: {
        ...(parser ? { parser } : {}),
        parserOptions: { ecmaFeatures: { jsx: true } },
      },
      plugins: { [BOUND_ESLINT_PLUGIN_NAME]: boundEslintPlugin },
      rules,
    },
  ];
}

/**
 * The runtime parser takes ESLint's parser options (JSX support comes from them), but
 * typescript-eslint's compatibility typings declare only the source text.
 */
const tsParser = tseslint.parser as unknown as {
  parseForESLint(code: string, options?: Record<string, unknown>): { ast: unknown };
};

/** Wraps typescript-eslint so every read of `Program.body` is counted. */
function countingParser(counter: { reads: number }): Linter.Parser {
  return {
    parseForESLint(code: string, options?: Record<string, unknown>) {
      const result = tsParser.parseForESLint(code, options);
      const program = result.ast as unknown as Record<string, unknown>;
      const body = program['body'];
      Object.defineProperty(program, 'body', {
        enumerable: true,
        configurable: true,
        get() {
          counter.reads += 1;
          return body;
        },
      });
      return result;
    },
  } as Linter.Parser;
}

function eslintDiagnostics(messages: Linter.LintMessage[]): Comparable[] {
  return messages.map((m) => {
    const name = (m.ruleId ?? '').slice(BOUND_ESLINT_PLUGIN_NAME.length + 1) as BoundEslintRuleName;
    return {
      ruleId: BOUND_ESLINT_RULE_IDS[name],
      message: m.message,
      line: m.line,
      column: m.column,
      endLine: m.endLine ?? m.line,
      endColumn: m.endColumn ?? m.column,
    };
  });
}

const sortComparable = (list: Comparable[]) =>
  [...list].sort(
    (a, b) => a.line - b.line || a.column - b.column || a.ruleId.localeCompare(b.ruleId),
  );

describe('ESLint 10 plugin', () => {
  it('exposes a flat config plugin with all 16 JS rules', () => {
    expect(boundEslintPlugin.meta?.name).toBe('@boundui/lint');
    expect(Object.keys(createBoundEslintPlugin().rules ?? {}).sort()).toEqual([
      'no-arbitrary-breakpoint',
      'no-arbitrary-motion',
      'no-arbitrary-z-index',
      'no-hardcoded-color',
      'no-inline-style-drift',
      'no-layout-animation',
      'no-off-scale-font-weight',
      'no-off-scale-spacing',
      'no-physical-direction',
      'no-primitive-duplication',
      'no-protected-token-override',
      'no-raw-html-controls',
      'no-raw-vh',
      'no-transition-all',
      'no-unknown-token',
      'require-reduced-motion',
    ]);
  });

  it('reports protected token overrides in inline styles, as @boundui/lint/core does', () => {
    const source =
      "export const A = () => <div style={{ '--bound-action-primary-bg': '#f00' }} />;";
    const filename = 'apps/web/src/A.tsx';
    const messages = new Linter().verify(source, eslintConfig(tseslint.parser), { filename });
    const expected = lintTsx(source, context, { filePath: filename });
    expect(expected.map((d) => d.ruleId)).toEqual(['bound/no-protected-token-override']);
    expect(eslintDiagnostics(messages)).toEqual(expected.map(comparable));
    expect(messages[0]?.ruleId).toBe('@boundui/lint/no-protected-token-override');
  });

  it('walks each file once no matter how many of its rules are enabled', () => {
    const verify = (names: readonly string[]) => {
      const counter = { reads: 0 };
      new Linter().verify(TSX_SOURCE, eslintConfig(countingParser(counter), names), {
        filename: 'apps/web/src/Panel.tsx',
      });
      return counter.reads;
    };
    const single = verify(['no-hardcoded-color']);
    expect(verify(Object.keys(BOUND_ESLINT_RULE_IDS))).toBe(single);
  });

  it('matches lintTsx exactly on typescript-eslint ASTs', () => {
    const messages = new Linter().verify(TSX_SOURCE, eslintConfig(tseslint.parser), {
      filename: 'apps/web/src/Panel.tsx',
    });
    const expected = lintTsx(TSX_SOURCE, context, { filePath: 'apps/web/src/Panel.tsx' });
    expect(expected.length).toBeGreaterThanOrEqual(10);
    expect(sortComparable(eslintDiagnostics(messages))).toEqual(
      sortComparable(expected.map(comparable)),
    );
  });

  it('matches lintTsx exactly on espree ASTs for plain JSX', () => {
    const source = TSX_SOURCE.replace(': { tone?: string }', '');
    const messages = new Linter().verify(source, eslintConfig(), { filename: 'src/Panel.jsx' });
    expect(sortComparable(eslintDiagnostics(messages))).toEqual(
      sortComparable(lintTsx(source, context).map(comparable)),
    );
  });

  it('marks exactly the six token replacing rules as fixable', () => {
    const fixable = Object.entries(boundEslintPlugin.rules ?? {})
      .filter(([, rule]) => rule.meta?.fixable === 'code')
      .map(([name]) => name)
      .sort();
    expect(fixable).toEqual([
      'no-arbitrary-motion',
      'no-hardcoded-color',
      'no-inline-style-drift',
      'no-off-scale-font-weight',
      'no-off-scale-spacing',
      'no-unknown-token',
    ]);
  });

  it('applies safe token fixes with eslint --fix and leaves distant colors, palette classes, controls, and overrides alone', () => {
    const source = [
      'export const A = () => (',
      "  <div className=\"bg-[#f4f7f9] text-blue-600 p-[13px]\" style={{ padding: 13, color: '#12171b', borderColor: '#ff0000' }}>",
      "    <span data-x={'var(--bound-text-primay)'} />",
      '    <button>Save</button>',
      "    <i style={{ '--bound-action-primary-bg': 'var(--x)' }} />",
      '  </div>',
      ');',
    ].join('\n');
    const report = new Linter().verifyAndFix(
      source,
      eslintConfig(tseslint.parser, Object.keys(BOUND_ESLINT_RULE_IDS), defaultGuardOptions),
      {
        filename: 'apps/web/src/A.tsx',
      },
    );
    expect(report.fixed).toBe(true);
    expect(report.output).toBe(
      [
        'export const A = () => (',
        "  <div className=\"bg-[var(--bound-surface-subtle)] text-blue-600 p-3\" style={{ padding: 'var(--bound-space-3)', color: 'var(--bound-text-primary)', borderColor: '#ff0000' }}>",
        "    <span data-x={'var(--bound-text-primary)'} />",
        '    <button>Save</button>',
        "    <i style={{ '--bound-action-primary-bg': 'var(--x)' }} />",
        '  </div>',
        ');',
      ].join('\n'),
    );
    expect(report.messages.map((m) => m.ruleId).sort()).toEqual([
      '@boundui/lint/no-hardcoded-color',
      '@boundui/lint/no-inline-style-drift',
      '@boundui/lint/no-protected-token-override',
      '@boundui/lint/no-raw-html-controls',
    ]);
  });

  it('reports hint only lengths without a fix', () => {
    const source = '<div className="p-[2px]" />;';
    const report = new Linter().verifyAndFix(source, eslintConfig(tseslint.parser), {
      filename: 'a.tsx',
    });
    expect(report.output).toBe(source);
    expect(report.messages.map((m) => m.message)).toEqual([
      'Off-scale length "2px" in class "p-[2px]"; use a --bound-space-* token such as p-1.',
    ]);
  });

  it('reads options from settings.bound when rule options are omitted', () => {
    const source = '<div className="text-blue-600" />;';
    const config: Linter.Config[] = [
      {
        files: ['**/*.tsx'],
        languageOptions: { parser: tseslint.parser },
        plugins: { bound: boundEslintPlugin },
        settings: { bound: ruleOptions },
        rules: { 'bound/no-hardcoded-color': 'error' },
      },
    ];
    const messages = new Linter().verify(source, config, { filename: 'a.tsx' });
    expect(messages.map((m) => m.ruleId)).toEqual(['bound/no-hardcoded-color']);
  });

  it('prefers per rule options over settings.bound', () => {
    const relaxed = { ...ruleOptions, enforceTailwindPaletteBan: false };
    const config: Linter.Config[] = [
      {
        files: ['**/*.tsx'],
        languageOptions: { parser: tseslint.parser },
        plugins: { bound: boundEslintPlugin },
        settings: { bound: ruleOptions },
        rules: { 'bound/no-hardcoded-color': ['error', relaxed] },
      },
    ];
    const messages = new Linter().verify('<div className="text-blue-600" />;', config, {
      filename: 'a.tsx',
    });
    expect(messages).toEqual([]);
  });

  it('recommendedConfig enables all 16 rules at default levels and bans direct @base-ui/react imports', () => {
    const config = recommendedConfig(ruleOptions);
    expect(config.settings).toEqual({ bound: ruleOptions });
    expect(config.plugins?.['bound']).toBe(boundEslintPlugin);
    expect(config.rules).toEqual({
      ...Object.fromEntries(
        (
          Object.entries(BOUND_ESLINT_RULE_IDS) as [
            BoundEslintRuleName,
            keyof typeof DEFAULT_RULE_LEVELS,
          ][]
        ).map(([name, ruleId]) => [`bound/${name}`, DEFAULT_RULE_LEVELS[ruleId]]),
      ),
      'no-restricted-imports': expect.any(Array),
    });
    expect(config.rules?.['bound/no-physical-direction']).toBe('error');
    expect(config.rules?.['bound/no-arbitrary-breakpoint']).toBe('error');
    expect(boundEslintPlugin.configs.recommended.settings).toBeUndefined();

    const messages = new Linter().verify(
      TSX_SOURCE,
      [{ ...config, files: ['**/*.tsx'], languageOptions: { parser: tseslint.parser } }],
      { filename: 'apps/web/src/Panel.tsx' },
    );
    const expected = lintTsx(TSX_SOURCE, context, { filePath: 'apps/web/src/Panel.tsx' });
    expect(messages.map((m) => m.ruleId).sort()).toEqual(expected.map((d) => d.ruleId).sort());

    const baseUiImports = [
      "import { Button } from '@base-ui/react';",
      "import { Dialog } from '@base-ui/react/dialog';",
      "import { x } from '@base-ui/react/internals/foo';",
      "import { Button as BoundButton } from '@boundui/ui';",
      'export const ok = [Button, Dialog, x, BoundButton];',
    ].join('\n');
    const importMessages = new Linter().verify(
      baseUiImports,
      [{ ...config, files: ['**/*.tsx'], languageOptions: { parser: tseslint.parser } }],
      { filename: 'apps/web/src/Panel.tsx' },
    );
    expect(importMessages.map((m) => m.ruleId)).toEqual([
      'no-restricted-imports',
      'no-restricted-imports',
      'no-restricted-imports',
    ]);
    for (const msg of importMessages) {
      expect(msg.message).toContain('@boundui/ui');
      expect(msg.message).toContain('list_components');
    }

    expect(BASE_UI_RESTRICTED_IMPORTS.paths).toBe(BASE_UI_IMPORT_RESTRICTION_PATHS);
    expect(BASE_UI_RESTRICTED_IMPORTS.patterns).toBe(BASE_UI_IMPORT_RESTRICTION_PATTERNS);
    const composedMessages = new Linter().verify(
      "import { z } from 'zod';\nimport { Dialog } from '@base-ui/react/dialog';\nexport const x = [z, Dialog];",
      [
        {
          ...config,
          files: ['**/*.tsx'],
          languageOptions: { parser: tseslint.parser },
        },
        {
          files: ['**/*.tsx'],
          rules: {
            'no-restricted-imports': [
              'error',
              {
                paths: [{ name: 'zod', message: 'No zod' }, ...BASE_UI_RESTRICTED_IMPORTS.paths],
                patterns: [...BASE_UI_RESTRICTED_IMPORTS.patterns],
              },
            ],
          },
        },
      ],
      { filename: 'apps/web/src/Composed.tsx' },
    );
    expect(composedMessages.map((m) => m.ruleId)).toEqual([
      'no-restricted-imports',
      'no-restricted-imports',
    ]);
  });

  it('enforces contract-derived raw controls when componentMap is omitted from rule options', () => {
    const minimalConfig = recommendedConfig({ tokensManifest: ruleOptions.tokensManifest });
    const source = [
      'export const Page = () => (',
      '  <div>',
      '    <a href="/docs/">Docs</a>',
      '    <button>Save</button>',
      '    <fieldset><legend>Section</legend></fieldset>',
      '    <details><summary>More</summary></details>',
      '    <hr />',
      '    <progress value={50} max={100} />',
      '    <table><tbody><tr><td>Cell</td></tr></tbody></table>',
      '  </div>',
      ');',
    ].join('\n');
    const messages = new Linter().verify(
      source,
      [{ ...minimalConfig, files: ['**/*.tsx'], languageOptions: { parser: tseslint.parser } }],
      { filename: 'apps/web/src/Page.tsx' },
    );
    expect(messages.map((m) => m.ruleId)).toEqual(Array(6).fill('bound/no-raw-html-controls'));
    expect(messages.map((m) => m.message)).toEqual([
      expect.stringContaining('<Button>'),
      expect.stringContaining('<Fieldset>'),
      expect.stringContaining('<Collapsible>'),
      expect.stringContaining('<Separator>'),
      expect.stringContaining('<Progress> from "@boundui/ui" with its required label'),
      expect.stringContaining('<Table>'),
    ]);
  });

  it('anchors protectedTokenGlobs to options.rootDir across sub-package and cross-drive cwds', () => {
    const source =
      "export const A = () => <div style={{ '--bound-action-primary-bg': '#f00' }} />;";
    const anchoredOptions = { ...ruleOptions, rootDir: 'F:\\repo' };
    const config: Linter.Config[] = [
      {
        ...recommendedConfig(anchoredOptions),
        files: ['**/*.tsx'],
        languageOptions: { parser: tseslint.parser },
      },
    ];

    // Sub-package cwd inside packages/tokens must still recognize the real protected source.
    const tokensSubLinter = new Linter({ cwd: 'F:\\repo\\packages\\tokens' });
    expect(
      tokensSubLinter.verify(source, config, {
        filename: 'F:\\repo\\packages\\tokens\\src\\protected\\Preview.tsx',
      }),
    ).toEqual([]);

    // Sub-package cwd inside a vendor directory must never falsely exempt a vendored copy.
    const vendorSubLinter = new Linter({ cwd: 'F:\\repo\\apps\\web\\src\\vendor' });
    const vendored = vendorSubLinter.verify(source, config, {
      filename: 'F:\\repo\\apps\\web\\src\\vendor\\packages\\tokens\\src\\protected\\Preview.tsx',
    });
    expect(vendored.map((m) => m.ruleId)).toEqual(['bound/no-protected-token-override']);

    // Cross-drive cwd outside rootDir must never falsely exempt a file on another drive.
    const crossDriveLinter = new Linter({ cwd: 'D:\\external' });
    const outside = crossDriveLinter.verify(source, config, {
      filename: 'D:\\external\\packages\\tokens\\src\\protected\\Preview.tsx',
    });
    expect(outside.map((m) => m.ruleId)).toEqual(['bound/no-protected-token-override']);

    // Positive control: without rootDir, a vendor sub-package cwd would falsely exempt the file.
    const unanchoredConfig: Linter.Config[] = [
      {
        ...recommendedConfig(ruleOptions),
        files: ['**/*.tsx'],
        languageOptions: { parser: tseslint.parser },
      },
    ];
    expect(
      vendorSubLinter.verify(source, unanchoredConfig, {
        filename: 'F:\\repo\\apps\\web\\src\\vendor\\packages\\tokens\\src\\protected\\Preview.tsx',
      }),
    ).toEqual([]);
  });

  it('reports the package.json version in plugin meta', () => {
    const pkg = JSON.parse(
      fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { version: string };
    expect(boundEslintPlugin.meta?.version).toBe(pkg.version);
  });

  it('lints real Astro templates through astro-eslint-parser', () => {
    const source = [
      '---',
      "const tone = 'quiet';",
      '---',
      "<section class:list={['p-[13px]', { 'text-blue-600': tone }]}",
      '  data-token=`var(--bound-text-primay) var(--bound-space-${tone})`',
      '  style="color: #ff0000; padding: 13px">',
      '  <button>Go</button>',
      '</section>',
    ].join('\n');
    const rules: Linter.RulesRecord = {};
    for (const name of Object.keys(BOUND_ESLINT_RULE_IDS)) {
      rules[`${BOUND_ESLINT_PLUGIN_NAME}/${name}`] = ['error', ruleOptions];
    }
    const config: Linter.Config[] = [
      {
        files: ['**/*.astro'],
        languageOptions: {
          parser: astroParser,
          parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.astro'] },
        },
        plugins: { [BOUND_ESLINT_PLUGIN_NAME]: boundEslintPlugin },
        rules,
      },
    ];
    const messages = new Linter().verify(source, config, {
      filename: 'apps/web/src/pages/demo.astro',
    });
    expect(messages.filter((m) => m.fatal)).toEqual([]);
    expect(sortComparable(eslintDiagnostics(messages))).toEqual([
      {
        ruleId: 'bound/no-off-scale-spacing',
        message:
          'Off-scale length "13px" in class "p-[13px]"; use a --bound-space-* token such as p-3.',
        line: 4,
        column: 24,
        endLine: 4,
        endColumn: 32,
      },
      {
        ruleId: 'bound/no-hardcoded-color',
        message:
          'Tailwind palette class "text-blue-600" bypasses the token system; use a --bound-* color token such as text-[var(--bound-text-link)].',
        line: 4,
        column: 38,
        endLine: 4,
        endColumn: 51,
      },
      {
        ruleId: 'bound/no-unknown-token',
        message:
          'Unknown token "--bound-text-primay" is not in the token registry; did you mean --bound-text-primary?',
        line: 5,
        column: 19,
        endLine: 5,
        endColumn: 38,
      },
      {
        ruleId: 'bound/no-inline-style-drift',
        message:
          'Inline style "color" uses raw value "#ff0000"; use a --bound-* token such as var(--bound-text-primary).',
        line: 6,
        column: 17,
        endLine: 6,
        endColumn: 24,
      },
      {
        ruleId: 'bound/no-inline-style-drift',
        message:
          'Inline style "padding" uses raw value "13px"; use a --bound-* token such as var(--bound-space-3).',
        line: 6,
        column: 35,
        endLine: 6,
        endColumn: 39,
      },
      {
        ruleId: 'bound/no-raw-html-controls',
        message: 'Use <Button> from "@boundui/ui" instead of a raw <button> element.',
        line: 7,
        column: 4,
        endLine: 7,
        endColumn: 10,
      },
    ]);
  });

  it('applies fixes at the right offsets in Astro templates while leaving distant colors and palette classes unmutated', () => {
    const source = [
      '---',
      "const tone = 'quiet';",
      '---',
      "<section class:list={['p-[13px]', 'bg-[#f4f7f9]', { 'text-blue-600': tone }]}",
      '  style="color: #12171b; border-color: #ff0000; padding: 13px">',
      '  <button>Go</button>',
      '</section>',
    ].join('\n');
    const config: Linter.Config[] = [
      {
        ...recommendedConfig(defaultGuardOptions),
        files: ['**/*.astro'],
        languageOptions: {
          parser: astroParser,
          parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.astro'] },
        },
      },
    ];
    const report = new Linter().verifyAndFix(source, config, {
      filename: 'apps/web/src/pages/demo.astro',
    });
    expect(report.output).toBe(
      [
        '---',
        "const tone = 'quiet';",
        '---',
        "<section class:list={['p-3', 'bg-[var(--bound-surface-subtle)]', { 'text-blue-600': tone }]}",
        '  style="color: var(--bound-text-primary); border-color: #ff0000; padding: var(--bound-space-3)">',
        '  <button>Go</button>',
        '</section>',
      ].join('\n'),
    );
    expect(report.messages.map((m) => m.ruleId).sort()).toEqual([
      'bound/no-hardcoded-color',
      'bound/no-inline-style-drift',
      'bound/no-raw-html-controls',
    ]);
  });

  it('fails loudly when the tokens manifest option is missing', () => {
    const config: Linter.Config[] = [
      {
        files: ['**/*.tsx'],
        languageOptions: { parser: tseslint.parser },
        plugins: { [BOUND_ESLINT_PLUGIN_NAME]: boundEslintPlugin },
        rules: { '@boundui/lint/no-unknown-token': 'error' },
      },
    ];
    expect(() => new Linter().verify('const a = 1;', config, { filename: 'a.tsx' })).toThrow(
      /tokensManifest, passed as rule options or as settings\.bound/,
    );
  });

  it('validates tokensManifest.tokens[].values against BOUND_LINT_RULE_OPTIONS_SCHEMA', () => {
    const validOptions = {
      tokensManifest: {
        prefix: '--bound-',
        tokens: [{ name: '--bound-duration-fast', tier: 'protected', values: { light: '120ms' } }],
      },
    };
    const validConfig: Linter.Config[] = [
      {
        files: ['**/*.tsx'],
        languageOptions: { parser: tseslint.parser },
        plugins: { [BOUND_ESLINT_PLUGIN_NAME]: boundEslintPlugin },
        rules: { '@boundui/lint/no-unknown-token': ['error', validOptions] },
      },
    ];
    expect(new Linter().verify('const a = 1;', validConfig, { filename: 'a.tsx' })).toEqual([]);

    const invalidOptions = {
      tokensManifest: {
        prefix: '--bound-',
        tokens: [{ name: '--bound-duration-fast', tier: 'protected', values: { light: 120 } }],
      },
    };
    const invalidConfig: Linter.Config[] = [
      {
        files: ['**/*.tsx'],
        languageOptions: { parser: tseslint.parser },
        plugins: { [BOUND_ESLINT_PLUGIN_NAME]: boundEslintPlugin },
        rules: { '@boundui/lint/no-unknown-token': ['error', invalidOptions] },
      },
    ];
    expect(() => new Linter().verify('const a = 1;', invalidConfig, { filename: 'a.tsx' })).toThrow(
      /Value 120 should be string/,
    );
  });
});

describe('Stylelint 18 plugin', () => {
  const config = (options: unknown = ruleOptions) => ({
    plugins: createBoundStylelintPlugins(),
    rules: Object.fromEntries(BOUND_STYLELINT_RULE_IDS.map((id) => [id, [true, options]])),
  });

  it('matches lintCss exactly on Stylelint postcss roots', async () => {
    const { results } = await stylelint.lint({
      code: CSS_SOURCE,
      codeFilename: 'packages/ui/src/card.css',
      config: config(),
    });
    const warnings = results[0]?.warnings ?? [];
    const expected = lintCss(CSS_SOURCE, context, { filePath: 'packages/ui/src/card.css' });
    expect(expected.map((d) => d.ruleId).sort()).toEqual(
      [
        'bound/no-hardcoded-color',
        'bound/no-hardcoded-color',
        'bound/no-off-scale-spacing',
        'bound/no-protected-token-override',
        'bound/no-unknown-token',
      ].sort(),
    );
    expect(
      sortComparable(
        warnings.map((w) => ({
          ruleId: w.rule as Comparable['ruleId'],
          message: w.text.replace(` (${w.rule})`, ''),
          line: w.line,
          column: w.column,
          endLine: w.endLine ?? w.line,
          endColumn: w.endColumn ?? w.column,
        })),
      ),
    ).toEqual(sortComparable(expected.map(comparable)));
  });

  it('allows protected overrides inside protected token sources', async () => {
    const { results } = await stylelint.lint({
      code: ':root { --bound-action-primary-bg: oklch(0.45 0.09 220); }',
      codeFilename: 'packages/tokens/src/protected/theme.css',
      config: config(),
    });
    expect(results[0]?.warnings).toEqual([]);
  });

  it('anchors Stylelint protectedTokenGlobs to options.rootDir', async () => {
    const virtualRoot = path.resolve('virtual-bound-repo');
    const anchored = { ...ruleOptions, rootDir: virtualRoot };
    const code = ':root { --bound-action-primary-bg: oklch(0.45 0.09 220); }';
    const realProtected = await stylelint.lint({
      code,
      codeFilename: path.join(virtualRoot, 'packages', 'tokens', 'src', 'protected', 'theme.css'),
      config: config(anchored),
    });
    expect(realProtected.results[0]?.warnings).toEqual([]);

    const vendored = await stylelint.lint({
      code,
      codeFilename: path.join(
        virtualRoot,
        'apps',
        'web',
        'src',
        'vendor',
        'packages',
        'tokens',
        'src',
        'protected',
        'theme.css',
      ),
      config: config(anchored),
    });
    expect(vendored.results[0]?.warnings.map((w) => w.rule)).toEqual([
      'bound/no-protected-token-override',
    ]);
  });

  it('resolveRepoRelative keeps Windows, UNC, POSIX, and mismatched-OS paths anchored', () => {
    expect(
      resolveRepoRelative('F:\\repo\\packages\\tokens\\src\\protected\\theme.css', 'F:\\repo', '/'),
    ).toBe('packages/tokens/src/protected/theme.css');
    expect(
      resolveRepoRelative(
        'F:\\repo\\apps\\web\\src\\vendor\\packages\\tokens\\src\\protected\\theme.css',
        'F:\\repo',
        '/',
      ),
    ).toBe('apps/web/src/vendor/packages/tokens/src/protected/theme.css');
    expect(
      resolveRepoRelative(
        '\\\\server\\share\\packages\\tokens\\src\\protected\\theme.css',
        'F:\\repo',
        '/',
      ),
    ).toMatch(/^\.\.\//);
    expect(
      resolveRepoRelative(
        '/home/runner/work/bound-ui/packages/tokens/src/protected/theme.css',
        'F:\\repo',
        '/home/runner/work/bound-ui',
      ),
    ).toMatch(/^\.\.\//);
    expect(
      resolveRepoRelative(
        '/srv/repo/apps/web/src/vendor/packages/tokens/src/protected/theme.css',
        '/srv/repo',
        '/srv/repo',
      ),
    ).toBe('apps/web/src/vendor/packages/tokens/src/protected/theme.css');
  });

  it('rejects rule options without a tokens manifest', async () => {
    const { results } = await stylelint.lint({
      code: '.a { color: red; }',
      codeFilename: 'a.css',
      config: config({ componentMap: {} }),
    });
    expect(results[0]?.invalidOptionWarnings.length).toBeGreaterThan(0);
    expect(results[0]?.warnings.filter((w) => w.rule.startsWith('bound/'))).toEqual([]);
  });

  it('recommendedStylelintRules configures all 13 CSS rules with error defaults and overrides', async () => {
    const defaultRules = recommendedStylelintRules(ruleOptions);
    expect(Object.keys(defaultRules).sort()).toEqual([...BOUND_STYLELINT_RULE_IDS].sort());
    expect(defaultRules['bound/no-physical-direction']).toEqual([true, ruleOptions]);
    expect(defaultRules['bound/no-arbitrary-breakpoint']).toEqual([true, ruleOptions]);
    expect(defaultRules['bound/no-raw-vh']).toEqual([true, ruleOptions]);

    const overridden = recommendedStylelintRules(ruleOptions, {
      'bound/no-physical-direction': 'warn',
      'bound/no-arbitrary-breakpoint': 'off',
      'bound/no-raw-vh': 'warn',
    });
    expect(overridden['bound/no-arbitrary-breakpoint']).toBeUndefined();
    expect(overridden['bound/no-physical-direction']).toEqual([
      true,
      { ...ruleOptions, severity: 'warning' },
    ]);
    expect(overridden['bound/no-raw-vh']).toEqual([true, { ...ruleOptions, severity: 'warning' }]);

    const warnOnly = await stylelint.lint({
      code: '.a { margin-left: var(--bound-space-4); }',
      codeFilename: 'apps/web/src/card.css',
      config: { plugins: createBoundStylelintPlugins(), rules: overridden },
    });
    expect(warnOnly.errored).toBe(false);
    expect(warnOnly.results[0]?.warnings.map((w) => [w.rule, w.severity])).toEqual([
      ['bound/no-physical-direction', 'warning'],
    ]);

    const withBreakpointError = await stylelint.lint({
      code: '.a { margin-left: var(--bound-space-4); }\n@media (max-width: 61.25rem) { .a { display: block; } }',
      codeFilename: 'apps/web/src/card.css',
      config: { plugins: createBoundStylelintPlugins(), rules: defaultRules },
    });
    expect(withBreakpointError.errored).toBe(true);
    expect(withBreakpointError.results[0]?.warnings.map((w) => [w.rule, w.severity])).toEqual([
      ['bound/no-physical-direction', 'error'],
      ['bound/no-arbitrary-breakpoint', 'error'],
    ]);
  });
});

describe('rule ID parity', () => {
  it('covers all 16 core rules across ESLint and Stylelint with the shared IDs', () => {
    const eslintIds = Object.values(BOUND_ESLINT_RULE_IDS);
    const covered = new Set<string>([...eslintIds, ...BOUND_STYLELINT_RULE_IDS]);
    expect([...covered].sort()).toEqual([...LINT_RULE_IDS].sort());
    for (const [name, id] of Object.entries(BOUND_ESLINT_RULE_IDS)) {
      expect(id).toBe(`bound/${name}`);
    }
  });
});

describe('Stylelint baseline ratchet', () => {
  const windowsEntry: StylelintBaselineEntry = {
    file: 'C:\\repo\\packages\\ui\\src\\card.css',
    ruleId: 'bound/no-hardcoded-color',
    message: 'Hardcoded color "red" in "border".\r\n (bound/no-hardcoded-color)',
  };
  const posixEntry: StylelintBaselineEntry = {
    file: '/ci/repo/packages/ui/src/card.css',
    ruleId: 'bound/no-hardcoded-color',
    message: 'Hardcoded color "red" in "border".',
  };

  it('normalizes Windows and POSIX paths to repo relative POSIX form', () => {
    expect(normalizeRepoPath('C:\\repo\\packages\\a.css', 'C:\\repo')).toBe('packages/a.css');
    expect(normalizeRepoPath('c:\\Repo\\packages\\a.css', 'C:\\repo\\')).toBe('packages/a.css');
    expect(normalizeRepoPath('/ci/repo/packages/a.css', '/ci/repo')).toBe('packages/a.css');
    expect(normalizeRepoPath('./packages\\a.css', '/ci/repo')).toBe('packages/a.css');
  });

  it('fingerprints the same violation identically across platforms and line endings', () => {
    const fromWindows = createBaseline([windowsEntry], 'C:\\repo');
    const fromLinux = createBaseline([posixEntry], '/ci/repo');
    expect(fromWindows).toEqual(fromLinux);
    expect(fingerprintEntry({ ...posixEntry, file: 'packages/ui/src/card.css' })).toBe(
      fromLinux.entries[0]?.fingerprint,
    );
  });

  it('ratchets: new violations fail, resolved ones count down', () => {
    const other: StylelintBaselineEntry = {
      file: 'packages/ui/src/menu.css',
      ruleId: 'bound/no-off-scale-spacing',
      message: 'Off-scale length "13px" in "padding".',
    };
    const baseline = createBaseline([windowsEntry, other], 'C:\\repo');
    const fresh: StylelintBaselineEntry = {
      ...posixEntry,
      message: 'Hardcoded color "blue" in "color".',
    };

    const diff = diffAgainstBaseline([posixEntry, fresh], baseline, '/ci/repo');
    expect(diff.newViolations.map((v) => v.message)).toEqual([
      'Hardcoded color "blue" in "color".',
    ]);
    expect(diff.resolvedCount).toBe(1);
    expect(diff.remainingBaselineCount).toBe(1);

    const doubled = diffAgainstBaseline([posixEntry, posixEntry], baseline, '/ci/repo');
    expect(doubled.newViolations).toHaveLength(1);
  });

  it('serializes deterministically and parses CRLF and BOM files', () => {
    const baseline = createBaseline([posixEntry, posixEntry], '/ci/repo');
    const text = serializeBaseline(baseline);
    expect(text.endsWith('\n')).toBe(true);
    expect(text).not.toContain('\r');
    expect(parseBaseline(`\uFEFF${text.replace(/\n/g, '\r\n')}`)).toEqual(baseline);
    expect(baseline.entries[0]?.count).toBe(2);
    expect(() => parseBaseline('{"version":2,"entries":[]}')).toThrow(/version 1/);
    expect(() => parseBaseline('{"version":1,"entries":[{"file":"a"}]}')).toThrow(/malformed/);
  });

  it('orders records by code units, independent of locale', () => {
    const entry = (file: string): StylelintBaselineEntry => ({ ...posixEntry, file });
    const baseline = createBaseline(
      [entry('src/b.css'), entry('src/a.css'), entry('src/B.css')],
      '',
    );
    expect(baseline.entries.map((e) => e.file)).toEqual(['src/B.css', 'src/a.css', 'src/b.css']);
  });

  it('rejects tampered, duplicated, and non positive entries on parse', () => {
    const text = serializeBaseline(createBaseline([posixEntry], '/ci/repo'));
    const edit = (change: (record: Record<string, unknown>) => void) => {
      const data = JSON.parse(text) as { entries: Record<string, unknown>[] };
      change(data.entries[0] as Record<string, unknown>);
      return JSON.stringify(data);
    };
    expect(() => parseBaseline(edit((r) => (r['file'] = 'packages/ui/src/other.css')))).toThrow(
      /fingerprint that does not match/,
    );
    expect(() => parseBaseline(edit((r) => (r['message'] = 'Reworded.')))).toThrow(
      /fingerprint that does not match/,
    );
    expect(() => parseBaseline(edit((r) => (r['fingerprint'] = '0000000000000000')))).toThrow(
      /fingerprint that does not match/,
    );
    expect(() => parseBaseline(edit((r) => (r['count'] = -1)))).toThrow(/malformed/);
    expect(() => parseBaseline(edit((r) => (r['count'] = 0)))).toThrow(/malformed/);
    const data = JSON.parse(text) as { entries: unknown[] };
    data.entries.push(data.entries[0]);
    expect(() => parseBaseline(JSON.stringify(data))).toThrow(/repeats fingerprint/);
  });

  it('keeps selectors so fingerprints that include them survive a round trip', () => {
    const withSelector = { ...posixEntry, selector: '.card > .title' };
    const baseline = createBaseline([withSelector, posixEntry], '/ci/repo');
    expect(baseline.entries).toHaveLength(2);
    expect(parseBaseline(serializeBaseline(baseline))).toEqual(baseline);
    expect(diffAgainstBaseline([withSelector], baseline, '/ci/repo').newViolations).toEqual([]);
  });

  it('assertBaselineShrinks allows shrinking and rejects any growth', () => {
    const other: StylelintBaselineEntry = { ...posixEntry, message: 'Hardcoded color "blue".' };
    const previous = createBaseline([posixEntry, posixEntry, other], '/ci/repo');
    expect(() => assertBaselineShrinks(previous, previous)).not.toThrow();
    expect(() =>
      assertBaselineShrinks(previous, createBaseline([posixEntry], '/ci/repo')),
    ).not.toThrow();
    expect(() =>
      assertBaselineShrinks(
        previous,
        createBaseline([posixEntry, posixEntry, posixEntry], '/ci/repo'),
      ),
    ).toThrow(/grows 1 entry: packages\/ui\/src\/card\.css .*\(from 2 to 3\)/);
    const fresh: StylelintBaselineEntry = { ...posixEntry, message: 'Hardcoded color "teal".' };
    expect(() =>
      assertBaselineShrinks(previous, createBaseline([posixEntry, fresh], '/ci/repo')),
    ).toThrow(/\(from 0 to 1\)/);
  });

  it('round trips real Stylelint results with zero new violations', async () => {
    const { results } = await stylelint.lint({
      code: CSS_SOURCE,
      codeFilename: 'packages/ui/src/card.css',
      config: {
        plugins: createBoundStylelintPlugins(),
        rules: Object.fromEntries(BOUND_STYLELINT_RULE_IDS.map((id) => [id, [true, ruleOptions]])),
      },
    });
    const entries = entriesFromStylelintResults(results);
    const baseline = parseBaseline(serializeBaseline(createBaseline(entries, process.cwd())));
    const diff = diffAgainstBaseline(entries, baseline, process.cwd());
    expect(entries).toHaveLength(5);
    expect(diff).toEqual({ newViolations: [], resolvedCount: 0, remainingBaselineCount: 5 });
    expect(baseline.entries.every((e) => e.file === 'packages/ui/src/card.css')).toBe(true);
  });
});

describe('agentStrictConfig and suppression-reason guardrails', () => {
  it('agentStrictConfig escalates warn overrides to error while preserving off opt-outs', () => {
    const strict = agentStrictConfig(ruleOptions, {
      'bound/no-physical-direction': 'warn',
      'bound/no-raw-vh': 'off',
    });
    expect(strict.rules?.['bound/no-physical-direction']).toBe('error');
    expect(strict.rules?.['bound/no-raw-vh']).toBe('off');
    expect(strict.rules?.['bound/no-hardcoded-color']).toBe('error');
  });

  it('auditBoundSuppressions catches blanket disables, unexplained bound waivers, and guard bypasses while recording explained waivers', () => {
    const tsx = [
      '/* eslint-disable */',
      '// eslint-disable-next-line bound/no-hardcoded-color',
      '// eslint-disable-next-line bound/no-hardcoded-color -- third-party chart canvas palette',
      '// eslint-disable-next-line no-console',
      '// eslint-disable-next-line bound-meta/require-suppression-reason -- trying to bypass',
      'const docExample = "// eslint-disable-next-line bound/no-hardcoded-color";',
      'export const ok = docExample;',
    ].join('\n');

    const result = auditBoundSuppressions(tsx, 'src/Chart.tsx');
    expect(result.findings.map((f) => [f.kind, f.line])).toEqual([
      ['blanket-disable', 1],
      ['missing-reason', 2],
      ['guard-bypass', 5],
    ]);
    expect(result.waivers).toEqual([
      {
        tool: 'eslint',
        file: 'src/Chart.tsx',
        line: 3,
        column: 1,
        directive: 'eslint-disable-next-line',
        rules: ['bound/no-hardcoded-color'],
        reason: 'third-party chart canvas palette',
      },
    ]);

    const css = [
      '/* stylelint-disable */',
      '/* stylelint-disable-next-line bound/no-arbitrary-motion */',
      '/* stylelint-disable-next-line bound/no-arbitrary-motion -- third-party keyframe sync */',
      '.box { opacity: 1; }',
    ].join('\n');
    const cssFindings = findUnexplainedSuppressions(css, 'src/Chart.css');
    expect(cssFindings.map((f) => [f.kind, f.tool, f.line])).toEqual([
      ['blanket-disable', 'stylelint', 1],
      ['missing-reason', 'stylelint', 2],
    ]);
  });

  it('requireBoundSuppressionReasonConfig blocks unexplained disables inside ESLint 10', () => {
    const source = [
      '// eslint-disable-next-line bound/no-inline-style-drift',
      'export const Bad = () => <div style={{ color: "#123456" }} />;',
      '// eslint-disable-next-line bound/no-inline-style-drift -- third-party canvas palette',
      'export const Explained = () => <div style={{ color: "#123456" }} />;',
    ].join('\n');
    const messages = new Linter().verify(
      source,
      [
        {
          ...recommendedConfig(ruleOptions),
          files: ['**/*.tsx'],
          languageOptions: { parser: tseslint.parser },
        },
        requireBoundSuppressionReasonConfig(['**/*.tsx']),
      ],
      { filename: 'apps/web/src/Chart.tsx' },
    );
    expect(messages.map((m) => [m.ruleId, m.line])).toEqual([
      ['bound-meta/require-suppression-reason', 1],
    ]);
  });
});
