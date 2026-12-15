import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import postcss from 'postcss';
import stylelint from 'stylelint';
import { describe, expect, it } from 'vitest';
import { loadBoundGuardConfig } from '../src/config/index.js';
import { DeclEditTracker, readDeclValue } from '../src/stylelint/decl-fix.js';
import {
  BOUND_STYLELINT_RULE_IDS,
  FIXABLE_STYLELINT_RULE_IDS,
  createBoundStylelintPlugins,
  recommendedStylelintRules,
} from '../src/stylelint/index.js';
import { ruleOptions as namesOnlyRuleOptions } from './fixtures.js';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const defaultStylelintOptions = loadBoundGuardConfig(repoRoot).stylelintOptions;
const plugins = createBoundStylelintPlugins();

function lintFix(
  code: string,
  options: {
    codeFilename?: string;
    customSyntax?: string;
    rules?: stylelint.Config['rules'];
    fix?: boolean;
    computeEditInfo?: boolean;
  } = {},
) {
  return stylelint.lint({
    code,
    codeFilename: options.codeFilename ?? 'apps/web/src/card.css',
    ...(options.customSyntax !== undefined ? { customSyntax: options.customSyntax } : {}),
    fix: options.fix ?? true,
    ...(options.computeEditInfo !== undefined ? { computeEditInfo: options.computeEditInfo } : {}),
    config: {
      plugins,
      rules: options.rules ?? recommendedStylelintRules(defaultStylelintOptions),
    },
  });
}

describe('Stylelint 18 autofix', () => {
  it('marks exactly the five token-replacing CSS rules as fixable and keeps the rest report-only', () => {
    const fixable: string[] = [];
    const reportOnly: string[] = [];
    for (const plugin of plugins) {
      const entry = 'ruleName' in plugin ? plugin : plugin.default;
      if (!entry) continue;
      if (entry.rule.meta?.fixable) {
        fixable.push(entry.ruleName);
      } else {
        reportOnly.push(entry.ruleName);
      }
    }
    expect(fixable.sort()).toEqual([...FIXABLE_STYLELINT_RULE_IDS].sort());
    expect(fixable.sort()).toEqual([
      'bound/no-arbitrary-motion',
      'bound/no-hardcoded-color',
      'bound/no-off-scale-font-weight',
      'bound/no-off-scale-spacing',
      'bound/no-unknown-token',
    ]);
    expect(reportOnly.sort()).toEqual([
      'bound/no-arbitrary-breakpoint',
      'bound/no-arbitrary-z-index',
      'bound/no-layout-animation',
      'bound/no-physical-direction',
      'bound/no-protected-token-override',
      'bound/no-raw-vh',
      'bound/no-transition-all',
      'bound/require-reduced-motion',
    ]);
    expect([...fixable, ...reportOnly].sort()).toEqual([...BOUND_STYLELINT_RULE_IDS].sort());
  });

  it('autofixes near-exact colors, off-scale spacing, unknown token typos, and exact font weights under default config', async () => {
    const code = [
      '.card {',
      '  color: #0f5c73;',
      '  background-color: #f4f7f9;',
      '  border-color: #7b8187;',
      '  padding: 13px;',
      '  outline-color: var(--bound-focus-rng);',
      '  font-weight: 600;',
      '  font: italic bold var(--bound-text-base)/1.5 var(--bound-font-sans);',
      '}',
    ].join('\n');
    const result = await lintFix(code);
    expect(result.errored).toBe(false);
    expect(result.results[0]?.warnings).toEqual([]);
    expect(result.code).toBe(
      [
        '.card {',
        '  color: var(--bound-text-link);',
        '  background-color: var(--bound-surface-subtle);',
        '  border-color: var(--bound-border-default);',
        '  padding: var(--bound-space-3);',
        '  outline-color: var(--bound-focus-ring);',
        '  font-weight: var(--bound-weight-semibold);',
        '  font: italic var(--bound-weight-bold) var(--bound-text-base)/1.5 var(--bound-font-sans);',
        '}',
      ].join('\n'),
    );
  });

  it('leaves distant colors, gradients, hint-only lengths, off-scale weights, and unrecognizable tokens unfixed', async () => {
    const code = [
      '.hint-only {',
      '  color: #ff0000;',
      '  border-color: #2563eb;',
      '  background: linear-gradient(#2563eb, #ff0000);',
      '  padding: 2px;',
      '  font-weight: 800;',
      '  color: var(--bound-nonexistent-xyz-token);',
      '}',
    ].join('\n');
    const result = await lintFix(code);
    expect(result.errored).toBe(true);
    expect(result.code).toBe(code);
    expect(result.results[0]?.warnings.map((w) => w.rule).sort()).toEqual([
      'bound/no-hardcoded-color',
      'bound/no-hardcoded-color',
      'bound/no-hardcoded-color',
      'bound/no-hardcoded-color',
      'bound/no-off-scale-font-weight',
      'bound/no-off-scale-spacing',
      'bound/no-unknown-token',
    ]);

    // Names-only manifests also keep hardcoded colors strictly suggestion-only.
    const namesOnly = await lintFix('.a { color: #12171b; }', {
      rules: recommendedStylelintRules(namesOnlyRuleOptions),
    });
    expect(namesOnly.errored).toBe(true);
    expect(namesOnly.code).toBe('.a { color: #12171b; }');
  });

  it('fixes multiple findings in one declaration and drops redundant var() fallbacks in any rule order', async () => {
    const code = [
      '.multi {',
      '  padding: 13px 21px;',
      '  background: linear-gradient(#ffffff, #f4f7f9);',
      '  margin: 13px var(--bound-spac-4);',
      '  color: var(--bound-text-primay, #12171b);',
      '  border-color: var(--bound-border-defaul, #0f5c73);',
      '  font: italic 600 var(--bound-tex-base)/1.5 var(--bound-font-sans);',
      '}',
      '.same-line { padding: 13px var(--bound-spac-4); color: #105d74; }',
    ].join('\n');
    const result = await lintFix(code);
    expect(result.errored).toBe(false);
    expect(result.results[0]?.warnings).toEqual([]);
    expect(result.code).toBe(
      [
        '.multi {',
        '  padding: var(--bound-space-3) var(--bound-space-5);',
        '  background: linear-gradient(var(--bound-surface-canvas), var(--bound-surface-subtle));',
        '  margin: var(--bound-space-3) var(--bound-space-4);',
        '  color: var(--bound-text-primary);',
        '  border-color: var(--bound-border-default, var(--bound-selected-border));',
        '  font: italic var(--bound-weight-semibold) var(--bound-text-base)/1.5 var(--bound-font-sans);',
        '}',
        '.same-line { padding: var(--bound-space-3) var(--bound-space-4); color: var(--bound-text-link); }',
      ].join('\n'),
    );

    // Order A: hardcoded-color runs before unknown-token on the same declaration.
    const colorFirst = await lintFix(
      '.line { padding: 13px var(--bound-spac-4); color: var(--bound-text-primay, #12171b); }',
      {
        rules: {
          'bound/no-off-scale-spacing': [true, defaultStylelintOptions],
          'bound/no-hardcoded-color': [true, defaultStylelintOptions],
          'bound/no-unknown-token': [true, defaultStylelintOptions],
        },
      },
    );
    expect(colorFirst.errored).toBe(false);
    expect(colorFirst.code).toBe(
      '.line { padding: var(--bound-space-3) var(--bound-space-4); color: var(--bound-text-primary); }',
    );

    // Order B: unknown-token runs before hardcoded-color on the same declaration.
    const unknownFirst = await lintFix(
      '.line { padding: 13px var(--bound-spac-4); color: var(--bound-text-primay, #12171b); }',
      {
        rules: {
          'bound/no-unknown-token': [true, defaultStylelintOptions],
          'bound/no-hardcoded-color': [true, defaultStylelintOptions],
          'bound/no-off-scale-spacing': [true, defaultStylelintOptions],
        },
      },
    );
    expect(unknownFirst.errored).toBe(false);
    expect(unknownFirst.code).toBe(
      '.line { padding: var(--bound-space-3) var(--bound-space-4); color: var(--bound-text-primary); }',
    );
  });

  it('preserves !important, inline comments, and surrounding formatting', async () => {
    const code = [
      '/* Keep header comment */',
      '.banner {',
      '  color: #12171b !important;',
      '  background-color: #ffffff   !important;',
      '  border-color: /* leading */ #7b8187;',
      '  padding: 13px /* mid */ 21px !important;',
      '  outline-color: var(--bound-focus-rng) /* trail */ !important;',
      '}',
    ].join('\n');
    const result = await lintFix(code);
    expect(result.errored).toBe(false);
    expect(result.results[0]?.warnings).toEqual([]);
    expect(result.code).toBe(
      [
        '/* Keep header comment */',
        '.banner {',
        '  color: var(--bound-text-primary) !important;',
        '  background-color: var(--bound-surface-canvas)   !important;',
        '  border-color: /* leading */ var(--bound-border-default);',
        '  padding: var(--bound-space-3) /* mid */ var(--bound-space-5) !important;',
        '  outline-color: var(--bound-focus-ring) /* trail */ !important;',
        '}',
      ].join('\n'),
    );
  });

  it('keeps non-fixable rules strictly report-only under fix: true', async () => {
    const code = [
      ':root {',
      '  --bound-action-primary-bg: var(--custom-bg);',
      '}',
      '.panel {',
      '  z-index: 9999;',
      '  height: 100vh;',
      '  transition: all var(--bound-duration-base);',
      '  will-change: width;',
      '  animation-name: spin;',
      '  margin-left: var(--bound-space-4);',
      '}',
      '@media (max-width: 900px) {',
      '  .panel {',
      '    display: block;',
      '  }',
      '}',
    ].join('\n');
    const result = await lintFix(code);
    expect(result.errored).toBe(true);
    expect(result.code).toBe(code);
    expect(result.results[0]?.warnings.map((w) => w.rule).sort()).toEqual([
      'bound/no-arbitrary-breakpoint',
      'bound/no-arbitrary-z-index',
      'bound/no-layout-animation',
      'bound/no-physical-direction',
      'bound/no-protected-token-override',
      'bound/no-raw-vh',
      'bound/no-transition-all',
      'bound/require-reduced-motion',
    ]);
  });

  it('respects stylelint-disable comments and emits computeEditInfo for single and multi-rule declarations', async () => {
    const disabled = [
      '.disabled {',
      '  /* stylelint-disable-next-line bound/no-hardcoded-color */',
      '  color: #12171b;',
      '  padding: 13px;',
      '}',
    ].join('\n');
    const disabledResult = await lintFix(disabled);
    expect(disabledResult.errored).toBe(false);
    expect(disabledResult.code).toBe(
      [
        '.disabled {',
        '  /* stylelint-disable-next-line bound/no-hardcoded-color */',
        '  color: #12171b;',
        '  padding: var(--bound-space-3);',
        '}',
      ].join('\n'),
    );

    const singleCode = '.quick { color: #12171b; }';
    const editInfoResult = await lintFix(singleCode, {
      fix: false,
      computeEditInfo: true,
    });
    expect(editInfoResult.errored).toBe(true);
    expect(editInfoResult.results[0]?.warnings[0]?.fix).toEqual({
      range: [16, 23],
      text: 'var(--bound-text-primary)',
    });

    // Multi-finding declaration across two rules: Stylelint records the first non-overlapping
    // EditInfo per PostCSS node, and restoring the declaration keeps the second warning's range exact.
    const multiCode = '.multi { padding: 13px var(--bound-spac-4); }';
    const multiEditInfo = await lintFix(multiCode, {
      fix: false,
      computeEditInfo: true,
    });
    expect(multiEditInfo.errored).toBe(true);
    const warnings = multiEditInfo.results[0]?.warnings ?? [];
    expect(warnings).toHaveLength(2);
    const spacingWarn = warnings.find((w) => w.rule === 'bound/no-off-scale-spacing');
    const unknownWarn = warnings.find((w) => w.rule === 'bound/no-unknown-token');
    expect(spacingWarn).toMatchObject({
      line: 1,
      column: 19,
      endLine: 1,
      endColumn: 23,
      fix: { range: [18, 22], text: 'var(--bound-space-3)' },
    });
    expect(multiCode.slice(18, 22)).toBe('13px');
    expect(unknownWarn).toMatchObject({
      line: 1,
      column: 28,
      endLine: 1,
      endColumn: 42,
    });
    expect(multiCode.slice(27, 41)).toBe('--bound-spac-4');
    expect(unknownWarn?.fix).toBeUndefined();

    // When evaluated as the sole rule on the same declaration, unknown-token emits its exact
    // narrowed EditInfo (Stylelint trims the shared prefix/suffix down to the changed letters).
    const unknownOnlyEditInfo = await lintFix(multiCode, {
      fix: false,
      computeEditInfo: true,
      rules: { 'bound/no-unknown-token': [true, defaultStylelintOptions] },
    });
    const unknownFix = unknownOnlyEditInfo.results[0]?.warnings[0]?.fix;
    expect(unknownFix).toBeDefined();
    if (unknownFix) {
      expect(
        multiCode.slice(0, unknownFix.range[0]) +
          unknownFix.text +
          multiCode.slice(unknownFix.range[1]),
      ).toBe('.multi { padding: 13px var(--bound-space-4); }');
    }

    // Across two declarations in the same rule block, both EditInfo edits apply cleanly to original text.
    const pairCode = '.pair { padding: 13px; color: var(--bound-text-primay); }';
    const pairEditInfo = await lintFix(pairCode, {
      fix: false,
      computeEditInfo: true,
    });
    const pairWarnings = pairEditInfo.results[0]?.warnings ?? [];
    expect(pairWarnings).toHaveLength(2);
    const pairByRule = Object.fromEntries(pairWarnings.map((w) => [w.rule, w.fix]));
    const pairSpacing = pairByRule['bound/no-off-scale-spacing'];
    const pairUnknown = pairByRule['bound/no-unknown-token'];
    expect(pairSpacing).toBeDefined();
    expect(pairUnknown).toBeDefined();
    if (pairSpacing && pairUnknown) {
      expect(
        pairCode.slice(0, pairSpacing.range[0]) +
          pairSpacing.text +
          pairCode.slice(pairSpacing.range[1]),
      ).toBe('.pair { padding: var(--bound-space-3); color: var(--bound-text-primay); }');
      expect(
        pairCode.slice(0, pairUnknown.range[0]) +
          pairUnknown.text +
          pairCode.slice(pairUnknown.range[1]),
      ).toBe('.pair { padding: 13px; color: var(--bound-text-primary); }');
    }
  });

  it('autofixes style blocks inside Astro files via postcss-html without corrupting markup', async () => {
    const astro = [
      '---',
      "const title = 'Bound';",
      '---',
      '<section class="hero" data-title={title}>',
      '  <h1>{title}</h1>',
      '</section>',
      '<style>',
      '  .hero {',
      '    color: #0f5c73 !important;',
      '    padding: 13px 21px;',
      '    font-weight: 600;',
      '    z-index: 9999;',
      '  }',
      '</style>',
      '<style is:global>',
      '  .frame {',
      '    padding: 13px var(--bound-spac-4);',
      '    color: var(--bound-text-primay, #12171b);',
      '    border-color: #ff0000;',
      '  }',
      '</style>',
    ].join('\n');
    const result = await lintFix(astro, {
      codeFilename: 'apps/web/src/pages/demo.astro',
      customSyntax: 'postcss-html',
    });
    expect(result.errored).toBe(true);
    expect(result.results[0]?.warnings.map((w) => w.rule).sort()).toEqual([
      'bound/no-arbitrary-z-index',
      'bound/no-hardcoded-color',
    ]);
    expect(result.code).toBe(
      [
        '---',
        "const title = 'Bound';",
        '---',
        '<section class="hero" data-title={title}>',
        '  <h1>{title}</h1>',
        '</section>',
        '<style>',
        '  .hero {',
        '    color: var(--bound-text-link) !important;',
        '    padding: var(--bound-space-3) var(--bound-space-5);',
        '    font-weight: var(--bound-weight-semibold);',
        '    z-index: 9999;',
        '  }',
        '</style>',
        '<style is:global>',
        '  .frame {',
        '    padding: var(--bound-space-3) var(--bound-space-4);',
        '    color: var(--bound-text-primary);',
        '    border-color: #ff0000;',
        '  }',
        '</style>',
      ].join('\n'),
    );
  });

  it('fixes CSS and Astro files on disk via the real stylelint CLI and is idempotent on rerun', () => {
    const tempDir = fs.realpathSync.native(
      fs.mkdtempSync(path.join(os.tmpdir(), 'bound-stylelint-cli-')),
    );
    try {
      const requireFromRepo = createRequire(path.join(repoRoot, 'package.json'));
      const stylelintBin = path.join(repoRoot, 'node_modules', 'stylelint', 'bin', 'stylelint.mjs');
      const configModuleUrl = pathToFileURL(
        path.join(repoRoot, 'packages', 'lint', 'dist', 'config', 'index.js'),
      ).href;
      const stylelintModuleUrl = pathToFileURL(
        path.join(repoRoot, 'packages', 'lint', 'dist', 'stylelint', 'index.js'),
      ).href;
      const postcssHtmlPath = requireFromRepo.resolve('postcss-html');

      const configPath = path.join(tempDir, 'stylelint.config.mjs');
      const cssFile = path.join(tempDir, 'card.css');
      const astroFile = path.join(tempDir, 'page.astro');
      const distantFile = path.join(tempDir, 'distant.css');

      fs.writeFileSync(
        configPath,
        [
          `import { loadBoundGuardConfig } from ${JSON.stringify(configModuleUrl)};`,
          `import { createBoundStylelintPlugins, recommendedStylelintRules } from ${JSON.stringify(stylelintModuleUrl)};`,
          `const { config, stylelintOptions } = loadBoundGuardConfig(${JSON.stringify(repoRoot)});`,
          'const rules = recommendedStylelintRules(stylelintOptions, config.rules);',
          'export default {',
          '  plugins: createBoundStylelintPlugins(),',
          '  rules: {},',
          '  overrides: [',
          `    { files: ['**/*.astro'], customSyntax: ${JSON.stringify(postcssHtmlPath)} },`,
          "    { files: ['**/*.{css,astro}'], rules },",
          '  ],',
          '};',
          '',
        ].join('\n'),
        'utf8',
      );

      fs.writeFileSync(
        cssFile,
        [
          '.card {',
          '  color: #105d74;',
          '  background-color: #f4f7f9;',
          '  padding: 13px var(--bound-spac-4);',
          '  border-color: var(--bound-border-defaul, #7b8187);',
          '  font-weight: 600;',
          '}',
          '',
        ].join('\n'),
        'utf8',
      );

      fs.writeFileSync(
        astroFile,
        [
          '---',
          "const label = 'Demo';",
          '---',
          '<main class="demo">{label}</main>',
          '<style>',
          '  .demo {',
          '    color: var(--bound-text-primay, #12171b);',
          '    padding: 13px !important;',
          '  }',
          '</style>',
          '',
        ].join('\n'),
        'utf8',
      );

      const distantSource = '.far {\n  background: linear-gradient(#2563eb, #ff0000);\n}\n';
      fs.writeFileSync(distantFile, distantSource, 'utf8');

      const runCli = (targets: string[]) =>
        spawnSync(process.execPath, [stylelintBin, '--config', configPath, '--fix', ...targets], {
          cwd: tempDir,
          encoding: 'utf8',
        });

      const firstRun = runCli([cssFile, astroFile]);
      expect(firstRun.status, firstRun.stderr || firstRun.stdout).toBe(0);

      const expectedCss = [
        '.card {',
        '  color: var(--bound-text-link);',
        '  background-color: var(--bound-surface-subtle);',
        '  padding: var(--bound-space-3) var(--bound-space-4);',
        '  border-color: var(--bound-border-default);',
        '  font-weight: var(--bound-weight-semibold);',
        '}',
        '',
      ].join('\n');
      const expectedAstro = [
        '---',
        "const label = 'Demo';",
        '---',
        '<main class="demo">{label}</main>',
        '<style>',
        '  .demo {',
        '    color: var(--bound-text-primary);',
        '    padding: var(--bound-space-3) !important;',
        '  }',
        '</style>',
        '',
      ].join('\n');

      expect(fs.readFileSync(cssFile, 'utf8')).toBe(expectedCss);
      expect(fs.readFileSync(astroFile, 'utf8')).toBe(expectedAstro);

      // Re-running --fix must be cleanly idempotent with zero edits and exit code 0.
      const secondRun = runCli([cssFile, astroFile]);
      expect(secondRun.status, secondRun.stderr || secondRun.stdout).toBe(0);
      expect(fs.readFileSync(cssFile, 'utf8')).toBe(expectedCss);
      expect(fs.readFileSync(astroFile, 'utf8')).toBe(expectedAstro);

      // Distant colors report errors and remain untouched on disk.
      const distantRun = runCli([distantFile]);
      expect(distantRun.status).toBe(2);
      expect(fs.readFileSync(distantFile, 'utf8')).toBe(distantSource);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }, 30_000);

  it('guards against stale raws, original-slice mismatch, trimmed comment values, and unsafe edits', () => {
    const root = postcss.parse('.a { padding: 13px 21px; }');
    let decl: postcss.Declaration | undefined;
    root.walkDecls((node) => {
      decl = node;
    });
    expect(decl).toBeDefined();
    const target = decl as postcss.Declaration;
    const valStart =
      (target.source?.start?.offset ?? 0) +
      target.prop.length +
      (target.raws.between ?? ':').length;
    const tracker = new DeclEditTracker(target);

    // Out-of-bounds, overlapping, and original-slice mismatch edits are rejected cleanly.
    expect(
      tracker.prepareFix([{ start: valStart - 1, end: valStart + 2, text: 'x' }]),
    ).toBeUndefined();
    expect(
      tracker.prepareFix([{ start: valStart, end: valStart + 99, text: 'x' }]),
    ).toBeUndefined();
    expect(
      tracker.prepareFix([{ start: valStart, end: valStart + 4, text: 'x', original: '99px' }]),
    ).toBeUndefined();
    expect(
      tracker.prepareFix([
        { start: valStart, end: valStart + 4, text: 'a' },
        { start: valStart + 2, end: valStart + 6, text: 'b' },
      ]),
    ).toBeUndefined();

    // Valid first edit with matching original applies; overlapping second edit is rejected cleanly.
    const first = tracker.prepareFix([
      { start: valStart, end: valStart + 4, text: 'var(--bound-space-3)', original: '13px' },
    ]);
    expect(first).toBeDefined();
    first?.apply();
    expect(target.value).toBe('var(--bound-space-3) 21px');
    expect(
      tracker.prepareFix([{ start: valStart + 1, end: valStart + 5, text: 'bad' }]),
    ).toBeUndefined();

    // Trailing comments leave decl.value trimmed when synchronized back onto PostCSS raws.
    const commentRoot = postcss.parse('.b { outline-color: var(--bound-focus-rng) /* trail */; }');
    let commentDecl: postcss.Declaration | undefined;
    commentRoot.walkDecls((node) => {
      commentDecl = node;
    });
    const cDecl = commentDecl as postcss.Declaration;
    const cStart =
      (cDecl.source?.start?.offset ?? 0) + cDecl.prop.length + (cDecl.raws.between ?? ':').length;
    const cTracker = new DeclEditTracker(cDecl);
    const cFix = cTracker.prepareFix([
      {
        start: cStart + 4,
        end: cStart + 21,
        text: '--bound-focus-ring',
        original: '--bound-focus-rng',
      },
    ]);
    expect(cFix).toBeDefined();
    cFix?.apply();
    expect(cDecl.value).toBe('var(--bound-focus-ring)');
    expect(cDecl.raws.value?.value).toBe('var(--bound-focus-ring)');
    expect(cDecl.raws.value?.raw).toBe('var(--bound-focus-ring) /* trail */');

    // Stale raws.value (where raws.value.value !== decl.value) is ignored, matching PostCSS.
    const staleRoot = postcss.parse('.c { color: #12171b /* note */; }');
    let staleDecl: postcss.Declaration | undefined;
    staleRoot.walkDecls((node) => {
      staleDecl = node;
    });
    const sDecl = staleDecl as postcss.Declaration;
    sDecl.value = 'var(--bound-text-primary)';
    expect(readDeclValue(sDecl)).toBe('var(--bound-text-primary)');

    // Offset-free synthetic declaration falls back to report-only without throwing.
    const synthetic = postcss.decl({ prop: 'color', value: '#12171b' });
    const syntheticTracker = new DeclEditTracker(synthetic);
    expect(syntheticTracker.prepareFix([{ start: 0, end: 7, text: 'x' }])).toBeUndefined();
  });
});
