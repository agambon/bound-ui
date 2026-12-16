import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COMPONENT_CONTRACTS } from '@boundui/contracts';
import {
  LABELED_COMPONENTS,
  deriveDefaultComponentMap,
  loadBoundGuardConfig,
} from '../src/config/index.js';
import { contextFromRuleOptions, isBoundLintRuleOptions, suggestFix } from '../src/core/index.js';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const guardConfig = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'bound-guard.config.json'), 'utf8'),
) as { tokensManifest: string };
const builtManifest = JSON.parse(
  fs.readFileSync(path.join(repoRoot, guardConfig.tokensManifest), 'utf8'),
) as {
  prefix: string;
  tokens: {
    name: string;
    tier: string;
    category: string;
    dtcgType: string;
    values: object;
    motion?: { reducedValue: string; noneValue: string };
  }[];
};

const keepsValuesByDefault = (token: { name: string; dtcgType: string }, prefix: string) =>
  token.dtcgType === 'color' ||
  token.name.startsWith(`${prefix}space-`) ||
  token.name.startsWith(`${prefix}radius-`) ||
  token.name.startsWith(`${prefix}text-`) ||
  token.name.startsWith(`${prefix}weight-`) ||
  token.name.startsWith(`${prefix}duration-`);

let sandbox: string;

function workspace(name: string, files: Record<string, unknown>): string {
  const root = path.join(sandbox, name);
  for (const [rel, data] of Object.entries(files)) {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data), 'utf8');
  }
  return root;
}

beforeAll(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'bound-lint-config-'));
});

afterAll(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

describe('loadBoundGuardConfig', () => {
  it('loads the repository config into timestamp free plugin options with contract defaults merged', () => {
    const { config, eslintOptions, stylelintOptions } = loadBoundGuardConfig(repoRoot);
    const defaults = deriveDefaultComponentMap();
    expect(Object.keys(defaults).sort()).toEqual([
      'button',
      'details',
      'dialog',
      'fieldset',
      'hr',
      'input',
      'progress',
      'select',
      'table',
      'textarea',
    ]);
    expect(defaults['a']).toBeUndefined();
    expect(eslintOptions).toEqual({
      tokensManifest: {
        prefix: builtManifest.prefix,
        tokens: builtManifest.tokens.map((token) => {
          const motionMeta =
            token.category === 'motion'
              ? {
                  category: token.category,
                  ...(token.motion === undefined
                    ? {}
                    : {
                        motion: {
                          reducedValue: token.motion.reducedValue,
                          noneValue: token.motion.noneValue,
                        },
                      }),
                }
              : {};
          return keepsValuesByDefault(token, builtManifest.prefix)
            ? { name: token.name, tier: token.tier, ...motionMeta, values: token.values }
            : { name: token.name, tier: token.tier, ...motionMeta };
        }),
      },
      tokenPrefix: config.tokenPrefix,
      componentMap: defaults,
      protectedTokenGlobs: config.protectedTokenGlobs,
      rootDir: path.resolve(repoRoot),
    });
    expect(stylelintOptions).toEqual({
      tokensManifest: eslintOptions.tokensManifest,
      tokenPrefix: config.tokenPrefix,
      protectedTokenGlobs: config.protectedTokenGlobs,
      rootDir: path.resolve(repoRoot),
    });
    expect(isBoundLintRuleOptions(eslintOptions)).toBe(true);
    expect(JSON.stringify(eslintOptions)).not.toContain('generatedAt');
  });

  it('keeps color, scale, weight, and duration values by default and honors explicit includeValues true or false', () => {
    const defaultLoaded = loadBoundGuardConfig(repoRoot);
    const defaultTokens = defaultLoaded.eslintOptions.tokensManifest.tokens;
    expect(defaultTokens.find((t) => t.name === '--bound-text-link')?.values).toBeDefined();
    expect(defaultTokens.find((t) => t.name === '--bound-space-4')?.values).toBeDefined();
    expect(defaultTokens.find((t) => t.name === '--bound-radius-md')?.values).toBeDefined();
    expect(defaultTokens.find((t) => t.name === '--bound-text-base')?.values).toBeDefined();
    expect(defaultTokens.find((t) => t.name === '--bound-weight-bold')?.values).toBeDefined();
    expect(defaultTokens.find((t) => t.name === '--bound-duration-fast')?.values).toBeDefined();
    expect(defaultTokens.find((t) => t.name === '--bound-ease-standard')?.values).toBeUndefined();
    expect(defaultTokens.find((t) => t.name === '--bound-shadow-sm')?.values).toBeUndefined();
    expect(defaultTokens.find((t) => t.name === '--bound-z-overlay')?.values).toBeUndefined();

    const allValues = loadBoundGuardConfig(repoRoot, { includeValues: true });
    expect(allValues.eslintOptions.tokensManifest.tokens.every((t) => t.values !== undefined)).toBe(
      true,
    );
    expect(allValues.eslintOptions.tokensManifest.tokens[0]).toEqual({
      name: builtManifest.tokens[0]?.name,
      tier: builtManifest.tokens[0]?.tier,
      values: builtManifest.tokens[0]?.values,
    });

    const noValues = loadBoundGuardConfig(repoRoot, { includeValues: false });
    expect(noValues.eslintOptions.tokensManifest.tokens.every((t) => t.values === undefined)).toBe(
      true,
    );
  });

  it('enables perceptual color and scale autofixes under the default documented config', () => {
    const { stylelintOptions } = loadBoundGuardConfig(repoRoot);
    const ctx = contextFromRuleOptions(stylelintOptions);
    const source = [
      '.card {',
      '  color: #105d74;',
      '  background: #f4f7f9;',
      '  padding: 13px;',
      '  border-color: #ff0000;',
      '}',
    ].join('\n');
    const fixed = suggestFix(source, ctx, { syntax: 'css' });
    expect(fixed.appliedCount).toBe(3);
    expect(fixed.output).toBe(
      [
        '.card {',
        '  color: var(--bound-text-link);',
        '  background: var(--bound-surface-subtle);',
        '  padding: var(--bound-space-3);',
        '  border-color: #ff0000;',
        '}',
      ].join('\n'),
    );
    expect(fixed.remaining).toHaveLength(1);
    expect(fixed.remaining[0]?.ruleId).toBe('bound/no-hardcoded-color');
    expect(fixed.remaining[0]?.suggestion).toBe('var(--bound-status-danger-border)');
  });

  it('reads a config file at a custom path', () => {
    const root = workspace('custom', {
      'config/guard.json': {
        ...JSON.parse(fs.readFileSync(path.join(repoRoot, 'bound-guard.config.json'), 'utf8')),
        tokensManifest: 'build/tokens.json',
      },
      'build/tokens.json': builtManifest,
    });
    const loaded = loadBoundGuardConfig(root, { configFile: 'config/guard.json' });
    expect(loaded.eslintOptions.tokensManifest.tokens).toHaveLength(builtManifest.tokens.length);
  });

  it('names the missing config file', () => {
    const root = workspace('empty', { 'README.md': 'x' });
    expect(() => loadBoundGuardConfig(root)).toThrow(
      'Bound guard config not found at bound-guard.config.json.',
    );
  });

  it('rejects an invalid config with the failing fields', () => {
    const root = workspace('invalid', {
      'bound-guard.config.json': { schemaVersion: 2, tokenPrefix: 'bound' },
    });
    expect(() => loadBoundGuardConfig(root)).toThrow(
      /^Invalid bound-guard\.config\.json: schemaVersion: .+; tokenPrefix: .+; and \d+ more\.$/,
    );
    const broken = workspace('broken', { 'bound-guard.config.json': '{ "schemaVersion": 1,' });
    expect(() => loadBoundGuardConfig(broken)).toThrow(
      'bound-guard.config.json is not valid JSON.',
    );
  });

  it('fails with an actionable error when the token manifest is not built', () => {
    const root = workspace('unbuilt', {
      'bound-guard.config.json': fs.readFileSync(
        path.join(repoRoot, 'bound-guard.config.json'),
        'utf8',
      ),
    });
    expect(() => loadBoundGuardConfig(root)).toThrow(
      `Token manifest not found at ${guardConfig.tokensManifest}. Run npm run build:packages first.`,
    );
  });

  it('rejects a stale manifest instead of returning a partial registry', () => {
    const root = workspace('stale', {
      'bound-guard.config.json': fs.readFileSync(
        path.join(repoRoot, 'bound-guard.config.json'),
        'utf8',
      ),
      [guardConfig.tokensManifest]: { ...builtManifest, tokens: [{ name: '--bound-x' }] },
    });
    expect(() => loadBoundGuardConfig(root)).toThrow(
      /^Invalid packages\/tokens\/dist\/tokens\.manifest\.json: tokens\.0\.path: /,
    );
  });

  it('rejects a config whose tokenPrefix disagrees with the built manifest', () => {
    const root = workspace('prefix-mismatch', {
      'bound-guard.config.json': {
        ...JSON.parse(fs.readFileSync(path.join(repoRoot, 'bound-guard.config.json'), 'utf8')),
        tokenPrefix: '--acme-',
      },
      [guardConfig.tokensManifest]: builtManifest,
    });
    expect(() => loadBoundGuardConfig(root)).toThrow(
      /^Token prefix mismatch: bound-guard\.config\.json sets "--acme-" but /,
    );
  });

  it('rejects unknown @boundui/ui component names in componentMap while allowing custom packages', () => {
    const baseConfig = JSON.parse(
      fs.readFileSync(path.join(repoRoot, 'bound-guard.config.json'), 'utf8'),
    );
    const badRoot = workspace('unknown-component', {
      'bound-guard.config.json': {
        ...baseConfig,
        componentMap: {
          ...baseConfig.componentMap,
          button: { component: 'PhantomButton', importPath: '@boundui/ui' },
        },
      },
      [guardConfig.tokensManifest]: builtManifest,
    });
    expect(() => loadBoundGuardConfig(badRoot)).toThrow(
      'Invalid bound-guard.config.json: componentMap.button targets unknown @boundui/ui component "PhantomButton".',
    );

    const customRoot = workspace('custom-package', {
      'bound-guard.config.json': {
        ...baseConfig,
        componentMap: {
          button: { component: 'AcmeButton', importPath: '@acme/ui' },
          details: false,
        },
      },
      [guardConfig.tokensManifest]: builtManifest,
    });
    const customLoaded = loadBoundGuardConfig(customRoot);
    expect(customLoaded.eslintOptions.componentMap?.['button']).toEqual({
      component: 'AcmeButton',
      importPath: '@acme/ui',
    });
    expect(customLoaded.eslintOptions.componentMap?.['details']).toBeUndefined();
    expect(customLoaded.eslintOptions.componentMap?.['fieldset']).toEqual({
      component: 'Fieldset',
      importPath: '@boundui/ui',
    });
  });

  it('derives default componentMap and LABELED_COMPONENTS from @boundui/contracts', () => {
    const derived = deriveDefaultComponentMap();
    expect(derived['button']).toEqual({ component: 'Button', importPath: '@boundui/ui' });
    expect(derived['table']).toEqual({ component: 'Table', importPath: '@boundui/ui' });
    expect(derived['input']).toEqual({ component: 'Input', importPath: '@boundui/ui' });
    expect([...LABELED_COMPONENTS].sort()).toEqual(
      COMPONENT_CONTRACTS.filter((c) => c.requiresLabel)
        .map((c) => c.displayName)
        .sort(),
    );
  });

  it('forwards optional rules overrides into loaded rules and plugin ruleLevels', () => {
    const baseConfig = JSON.parse(
      fs.readFileSync(path.join(repoRoot, 'bound-guard.config.json'), 'utf8'),
    );
    const rules = {
      'bound/no-physical-direction': 'error' as const,
      'bound/no-arbitrary-breakpoint': 'off' as const,
      'bound/no-raw-vh': 'warn' as const,
    };
    const root = workspace('with-rules', {
      'bound-guard.config.json': { ...baseConfig, rules },
      [guardConfig.tokensManifest]: builtManifest,
    });
    const loaded = loadBoundGuardConfig(root);
    expect(loaded.rules).toEqual(rules);
    expect(loaded.eslintOptions.ruleLevels).toEqual(rules);
    expect(loaded.stylelintOptions.ruleLevels).toEqual(rules);
    expect(isBoundLintRuleOptions(loaded.eslintOptions)).toBe(true);
    expect(isBoundLintRuleOptions(loaded.stylelintOptions)).toBe(true);

    const badRoot = workspace('bad-rules', {
      'bound-guard.config.json': { ...baseConfig, rules: { 'bound/nope': 'error' } },
      [guardConfig.tokensManifest]: builtManifest,
    });
    expect(() => loadBoundGuardConfig(badRoot)).toThrow(/Invalid bound-guard\.config\.json:/);
  });
});
