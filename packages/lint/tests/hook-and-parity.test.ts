import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadBoundGuardConfig } from '../src/config/index.js';
import {
  createLintContext,
  lintSource,
  suggestFix,
  type MinimalTokenManifest,
} from '../src/core/index.js';
import { agentStrictConfig, recommendedConfig } from '../src/eslint/index.js';
import { runPostEditHook } from '../src/hook.js';
import rawManifest from '@boundui/tokens/manifest' with { type: 'json' };

const manifest = rawManifest as unknown as MinimalTokenManifest;

const tmpDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('non-Bound componentMap typed input handling', () => {
  it('never fabricates Bound component names for foreign input import paths', () => {
    const context = createLintContext(manifest, {
      input: { component: 'AppInput', importPath: '@/components/ui/input' },
    });
    const checkbox = lintSource('<input type="checkbox" />', context, { syntax: 'tsx' });
    expect(checkbox).toHaveLength(1);
    expect(checkbox[0]?.message).not.toContain('Checkbox');
    expect(checkbox[0]?.message).toContain('input[type="checkbox"]');
    expect(checkbox[0]?.suggestion).toBeUndefined();

    const submit = lintSource('<input type="submit" value="Go" />', context, { syntax: 'tsx' });
    expect(submit).toHaveLength(1);
    expect(submit[0]?.message).not.toContain('Button');
    expect(submit[0]?.message).toContain('input[type="submit"]');
  });

  it('uses explicit input[type="..."] entries when configured for custom component libraries', () => {
    const context = createLintContext(manifest, {
      input: { component: 'AppInput', importPath: '@/components/ui/input' },
      'input[type="checkbox"]': {
        component: 'AppCheckbox',
        importPath: '@/components/ui/checkbox',
      },
    });
    const findings = lintSource('<input type="checkbox" />', context, { syntax: 'tsx' });
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toContain('<AppCheckbox>');
    expect(findings[0]?.message).toContain('@/components/ui/checkbox');
  });
});

describe('bound-guard.config.json parity for enforceTailwindPaletteBan and fixScales', () => {
  it('propagates enforceTailwindPaletteBan and fixScales from config to eslintOptions and stylelintOptions', () => {
    const dir = makeTempDir('bound-config-parity-');
    const manifestPath = path.join(dir, 'tokens.manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest), 'utf8');
    fs.writeFileSync(
      path.join(dir, 'bound-guard.config.json'),
      JSON.stringify({
        schemaVersion: 1,
        tokenPrefix: '--bound-',
        tokensManifest: 'tokens.manifest.json',
        contractsManifest: 'contracts.json',
        protectedTokenGlobs: [],
        governedAppGlobs: ['src/**/*.tsx'],
        componentMap: {},
        enforceTailwindPaletteBan: false,
        fixScales: { space: { '4': 18 } },
      }),
      'utf8',
    );

    const loaded = loadBoundGuardConfig(dir);
    expect(loaded.eslintOptions.enforceTailwindPaletteBan).toBe(false);
    expect(loaded.stylelintOptions.enforceTailwindPaletteBan).toBe(false);
    expect(loaded.eslintOptions.fixScales).toEqual({ space: { '4': 18 } });
    expect(loaded.stylelintOptions.fixScales).toEqual({ space: { '4': 18 } });

    const ctx = createLintContext(
      loaded.eslintOptions.tokensManifest,
      {},
      {
        enforceTailwindPaletteBan: loaded.eslintOptions.enforceTailwindPaletteBan,
        fixScales: loaded.eslintOptions.fixScales,
      },
    );
    // Palette ban disabled via config: Tailwind palette utility is not flagged.
    const paletteFindings = lintSource('<div className="bg-blue-500" />', ctx, { syntax: 'tsx' });
    expect(paletteFindings).toEqual([]);

    // Custom fixScales steers 18px to --bound-space-4 via suggestFix.
    const cssFix = suggestFix('.card { padding: 18px; }', ctx, { syntax: 'css' });
    expect(cssFix.output).toContain('var(--bound-space-4)');
  });
});

describe('runPostEditHook cross-platform behavior', () => {
  it('returns exitCode 0 for missing or non-linted files and exitCode 2 on invalid JSON', () => {
    expect(runPostEditHook('')).toEqual({ exitCode: 0, stderr: '' });
    expect(
      runPostEditHook(JSON.stringify({ tool_input: { file_path: 'does-not-exist.tsx' } })),
    ).toEqual({ exitCode: 0, stderr: '' });

    const invalid = runPostEditHook('{bad json');
    expect(invalid.exitCode).toBe(2);
    expect(invalid.stderr).toContain('bound-hook');
  });

  it('runs local stylelint via process.execPath and exits 2 with stderr when errors remain', () => {
    const dir = makeTempDir('bound-hook-css-');
    const stylelintPluginUrl = new URL('../dist/stylelint/index.js', import.meta.url).href;
    const manifestPath = path.join(dir, 'tokens.manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest), 'utf8');
    fs.writeFileSync(
      path.join(dir, 'stylelint.config.mjs'),
      [
        `import fs from 'node:fs';`,
        `import { createBoundStylelintPlugins, recommendedStylelintRules } from ${JSON.stringify(stylelintPluginUrl)};`,
        `const tokensManifest = JSON.parse(fs.readFileSync(${JSON.stringify(manifestPath)}, 'utf8'));`,
        `export default {`,
        `  plugins: createBoundStylelintPlugins(),`,
        `  rules: recommendedStylelintRules({ tokensManifest }),`,
        `};`,
      ].join('\n'),
      'utf8',
    );
    const target = path.join(dir, 'sample.css');
    // Unfixable arbitrary color hex that does not match a known token within auto-fix threshold.
    fs.writeFileSync(target, '.box { color: #12ab34; }\n', 'utf8');

    const result = runPostEditHook(JSON.stringify({ tool_input: { file_path: target } }), {
      cwd: dir,
    });
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('bound/no-hardcoded-color');

    // Clean CSS exits 0 with empty stderr.
    fs.writeFileSync(target, '.box { color: var(--bound-text-primary); }\n', 'utf8');
    const clean = runPostEditHook(JSON.stringify({ tool_input: { file_path: target } }), {
      cwd: dir,
    });
    expect(clean).toEqual({ exitCode: 0, stderr: '' });
  });

  it('skips CSS lint cleanly when stylelint is uninstalled without config, and fails closed when configured', () => {
    const dir = makeTempDir('bound-hook-no-stylelint-');
    const target = path.join(dir, 'sample.css');
    fs.writeFileSync(target, '.box { color: #12ab34; }\n', 'utf8');
    const missingResolver = () => {
      throw new Error('Could not resolve local "stylelint" binary.');
    };

    const skipped = runPostEditHook(JSON.stringify({ tool_input: { file_path: target } }), {
      cwd: dir,
      resolveBin: missingResolver,
    });
    expect(skipped.exitCode).toBe(0);
    expect(skipped.stderr).toContain('skipping CSS lint');

    fs.writeFileSync(path.join(dir, 'stylelint.config.mjs'), 'export default {};\n', 'utf8');
    const blocked = runPostEditHook(JSON.stringify({ tool_input: { file_path: target } }), {
      cwd: dir,
      resolveBin: missingResolver,
    });
    expect(blocked.exitCode).toBe(2);
    expect(blocked.stderr).toContain('stylelint');
  });
});

describe('bound/no-primitive-duplication rule', () => {
  it('warns by default on ARIA widget wrappers and pill status spans, and escalates to error in agentStrictConfig', () => {
    const context = createLintContext(manifest, {});
    const bad = [
      'export function Bad() {',
      '  return (',
      '    <div>',
      '      <div role="dialog">Modal</div>',
      '      <div role="button">Click</div>',
      '      <div role="alert">Failed</div>',
      '      <span className="inline-flex rounded-full px-2 text-xs bg-surface-subtle">Active</span>',
      '      <span aria-hidden="true" className="inline-flex rounded-full bg-surface-subtle" />',
      '    </div>',
      '  );',
      '}',
    ].join('\n');

    const findings = lintSource(bad, context, { syntax: 'tsx' }).filter(
      (f) => f.ruleId === 'bound/no-primitive-duplication',
    );
    expect(findings).toHaveLength(4);
    expect(findings.every((f) => f.severity === 'warning')).toBe(true);
    expect(findings[0]?.message).toContain('<Dialog> or <Drawer>');
    expect(findings[0]?.message).not.toContain('<Dialog or Drawer>');
    expect(findings[1]?.message).toContain('<Button> or <IconButton>');

    const rec = recommendedConfig({ tokensManifest: manifest });
    expect(rec.rules?.['bound/no-primitive-duplication']).toBe('warn');

    const strict = agentStrictConfig({ tokensManifest: manifest });
    expect(strict.rules?.['bound/no-primitive-duplication']).toBe('error');
  });
});

describe('governance guardrails for bound-guard.config.json and localComponentsDir', () => {
  it('blocks silent edits to bound-guard.config.json in bound-hook and rejects broad localComponentsDir', () => {
    const dir = makeTempDir('bound-guard-scope-');
    const manifestPath = path.join(dir, 'tokens.manifest.json');
    const configPath = path.join(dir, 'bound-guard.config.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest), 'utf8');
    fs.writeFileSync(
      configPath,
      JSON.stringify({
        schemaVersion: 1,
        tokenPrefix: '--bound-',
        tokensManifest: 'tokens.manifest.json',
        contractsManifest: 'contracts.json',
        protectedTokenGlobs: [],
        governedAppGlobs: ['src/**/*.{ts,tsx}'],
        localComponentsDir: 'src',
        componentMap: {},
      }),
      'utf8',
    );

    expect(() => loadBoundGuardConfig(dir)).toThrow(/covers every governedAppGlobs root/);

    const hookResult = runPostEditHook(JSON.stringify({ tool_input: { file_path: configPath } }), {
      cwd: dir,
    });
    expect(hookResult.exitCode).toBe(2);
    expect(hookResult.stderr).toContain('human review is required');
  });
});
