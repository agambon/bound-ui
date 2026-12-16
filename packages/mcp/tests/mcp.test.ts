import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BREAKPOINT_NAMES, BREAKPOINTS, THEME_MODES } from '@boundui/contracts/literals';
import {
  LintDiagnosticSchema,
  type ComponentContract,
  type ExcludedPrimitive,
} from '@boundui/contracts/schemas';
import { createLintContext, suggestFix } from '@boundui/lint/core';
import { PROTECTED_TOKEN_NAMES, SCOPED_TOKEN_NAMES } from '@boundui/tokens';
import { BOUND_MOTION_DURATIONS, DEFAULT_MOTION_BOUNDS } from '@boundui/tokens/motion';
// The worker thread loads compiled JavaScript, so these tests exercise the built package.
import { BOUND_MCP_USAGE, parseCliArgs } from '../dist/cli.js';
import { MAX_ERROR_LENGTH, boundedErrorMessage } from '../dist/errors.js';
import {
  BOUND_MCP_INSTRUCTIONS,
  BOUND_MCP_VERSION,
  DEFAULT_MCP_VALIDATION_LIMITS,
  MCP_TOOL_NAMES,
  SEARCH_TOKENS_MAX_LIMIT,
  SnippetValidationError,
  TOKEN_CATEGORIES,
  createMcpHandlers,
  createBoundMcpServer,
  loadWorkspaceConfig,
  resolveConfinedPath,
  validateSnippetInWorker,
} from '../dist/index.js';

const fixtureWorker = (name: string) => new URL(`./fixtures/${name}`, import.meta.url);

const componentMap = {
  button: { component: 'Button', importPath: '@boundui/ui' },
  input: { component: 'Input', importPath: '@boundui/ui' },
};

const guardConfig = {
  schemaVersion: 1,
  tokenPrefix: '--bound-',
  tokensManifest: 'packages/tokens/dist/tokens.manifest.json',
  contractsManifest: 'packages/contracts/dist/contracts.json',
  protectedTokenGlobs: ['packages/tokens/src/protected/**'],
  governedAppGlobs: ['apps/web/src/**/*.{tsx,astro}'],
  componentMap,
};

const protectedSet = new Set<string>(PROTECTED_TOKEN_NAMES);
const tokensManifest = {
  schemaVersion: 1,
  prefix: '--bound-',
  generatedAt: '2026-12-12T00:00:00.000Z',
  tokens: [...PROTECTED_TOKEN_NAMES, ...SCOPED_TOKEN_NAMES].map((name) => ({
    name,
    path: name.slice(6).replace(/-/g, '.'),
    tier: protectedSet.has(name) ? 'protected' : 'scoped',
    category: name.startsWith('--bound-space-')
      ? 'spacing'
      : protectedSet.has(name)
        ? 'color-semantic'
        : 'component',
    dtcgType: 'other',
    description: `Fixture token ${name}.`,
    // Not lengths, so fixes snap to DEFAULT_FIX_SCALES, which @boundui/lint pins to the real scale.
    values: {
      light: 'fixture',
      dark: 'fixture',
      'light-contrast': 'fixture',
      'dark-contrast': 'fixture',
    },
  })),
  contrastPairs: [],
  motionProofs: [
    {
      id: 'duration-monotonicity',
      description: 'Fixture motion proof.',
      passed: true,
      detail: 'Fixture proof passes.',
      tokens: ['--bound-duration-fast'],
    },
  ],
};

const buttonContract: ComponentContract = {
  id: 'button',
  displayName: 'Button',
  group: 'actions',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/button',
  backing: { kind: 'base-ui', entries: ['button'] },
  replaces: { element: 'button' },
  requiresLabel: false,
  summary: 'Triggers an action.',
  whenToUse: 'For actions.',
  whenNotToUse: 'For navigation.',
  compileTimeGuards: ['variant is a ButtonVariant'],
  props: [
    { name: 'variant', type: 'ButtonVariant', required: false, description: 'Visual weight.' },
  ],
  keyboardMap: [{ key: 'Enter', effect: 'Activates the button.' }],
  guidance: [{ doText: 'Use one primary action.', dontText: 'Stack primary buttons.' }],
  usageExample: '<Button>Save</Button>',
};
const dialogContract: ComponentContract = {
  ...buttonContract,
  id: 'dialog',
  displayName: 'Dialog',
  group: 'overlays',
  baseUiPrimitive: '@base-ui/react/dialog',
  backing: { kind: 'base-ui', entries: ['dialog'] },
  replaces: { element: 'dialog' },
  summary: 'Modal surface for focused tasks.',
};
const excludedFixture: readonly ExcludedPrimitive[] = [
  {
    entry: 'context-menu',
    reason: 'Right-click menus hide actions from touch users.',
    useInstead: 'Menu attached to a visible trigger button.',
  },
  {
    entry: 'otp-field',
    reason: 'Split boxes break paste and autofill.',
    useInstead: 'Input with autoComplete="one-time-code" and inputMode="numeric".',
  },
];

let sandbox: string;
let workspace: string;
let outside: string;

function writeJson(root: string, rel: string, data: unknown): void {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data), 'utf8');
}

function makeWorkspace(name: string, config: object = guardConfig): string {
  const root = path.join(sandbox, name);
  writeJson(root, 'bound-guard.config.json', config);
  writeJson(root, guardConfig.tokensManifest, tokensManifest);
  writeJson(root, guardConfig.contractsManifest, {
    schemaVersion: 1,
    generatedAt: '2026-12-12T00:00:00.000Z',
    components: [buttonContract, dialogContract],
    excludedPrimitives: excludedFixture,
  });
  return root;
}

function payload(result: CallToolResult): Record<string, unknown> {
  const first = result.content[0];
  if (first?.type !== 'text') throw new Error('Expected a text result.');
  return JSON.parse(first.text) as Record<string, unknown>;
}

const context = createLintContext(
  {
    prefix: '--bound-',
    tokens: tokensManifest.tokens as { name: string; tier: 'protected' | 'scoped' }[],
  },
  componentMap,
  { protectedTokenGlobs: guardConfig.protectedTokenGlobs },
);

beforeAll(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'bound-mcp-test-'));
  workspace = makeWorkspace('workspace');
  outside = path.join(sandbox, 'outside');
  writeJson(outside, 'tokens.json', tokensManifest);
});

afterAll(() => {
  // Links are removed first so the recursive delete can never follow one out of the sandbox.
  for (const name of ['linked', 'dangling']) {
    const link = path.join(workspace, name);
    if (fs.lstatSync(link, { throwIfNoEntry: false })) fs.unlinkSync(link);
  }
  fs.rmSync(sandbox, { recursive: true, force: true });
});

describe('workspace confinement', () => {
  it('loads and validates the JSON config', () => {
    const loaded = loadWorkspaceConfig(workspace);
    expect(loaded.config.componentMap['button']).toEqual({
      component: 'Button',
      importPath: '@boundui/ui',
    });
    expect(path.isAbsolute(loaded.workspaceRoot)).toBe(true);
  });

  it('rejects traversal and absolute paths outside the root', () => {
    expect(() => resolveConfinedPath(workspace, '../outside.json')).toThrow(
      /outside the workspace/,
    );
    expect(() => resolveConfinedPath(workspace, path.join(outside, 'tokens.json'))).toThrow(
      /outside the workspace/,
    );
    expect(() => resolveConfinedPath(workspace, 'packages/../../outside/tokens.json')).toThrow(
      /outside the workspace/,
    );
    expect(resolveConfinedPath(workspace, 'packages/tokens/dist/tokens.manifest.json')).toBe(
      path.join(fs.realpathSync(workspace), 'packages', 'tokens', 'dist', 'tokens.manifest.json'),
    );
  });

  it('rejects symlinks and junctions that escape the root, even for missing files', () => {
    fs.symlinkSync(outside, path.join(workspace, 'linked'), 'junction');
    expect(() => resolveConfinedPath(workspace, 'linked/tokens.json')).toThrow(
      /outside the workspace/,
    );
    expect(() => resolveConfinedPath(workspace, 'linked/not-built-yet.json')).toThrow(
      /outside the workspace/,
    );
  });

  it('treats a link whose target is missing as outside the root', () => {
    const gone = path.join(sandbox, 'gone');
    fs.mkdirSync(gone);
    fs.symlinkSync(gone, path.join(workspace, 'dangling'), 'junction');
    fs.rmSync(gone, { recursive: true });
    expect(() => resolveConfinedPath(workspace, 'dangling')).toThrow(/outside the workspace/);
    expect(() => resolveConfinedPath(workspace, 'dangling/tokens.json')).toThrow(
      /outside the workspace/,
    );
    // A plain missing path inside the root is still allowed (manifests not built yet).
    expect(resolveConfinedPath(workspace, 'missing/later.json')).toBe(
      path.join(fs.realpathSync(workspace), 'missing', 'later.json'),
    );
  });

  it('rejects configs whose manifests point outside the root', () => {
    const root = makeWorkspace('escaping', {
      ...guardConfig,
      tokensManifest: '../outside/tokens.json',
    });
    expect(() => loadWorkspaceConfig(root)).toThrow(/outside the workspace/);
    const absolute = makeWorkspace('absolute', {
      ...guardConfig,
      contractsManifest: path.join(outside, 'tokens.json'),
    });
    expect(() => loadWorkspaceConfig(absolute)).toThrow(/outside the workspace/);
  });

  it('rejects config paths outside the root, non JSON configs, and invalid schemas', () => {
    expect(() => loadWorkspaceConfig(workspace, '../outside/tokens.json')).toThrow(
      /outside the workspace/,
    );
    fs.writeFileSync(path.join(workspace, 'bound-guard.config.mjs'), 'export default {};', 'utf8');
    expect(() => loadWorkspaceConfig(workspace, 'bound-guard.config.mjs')).toThrow(/\.json file/);
    const invalid = makeWorkspace('invalid', { ...guardConfig, schemaVersion: 2 });
    expect(() => loadWorkspaceConfig(invalid)).toThrow(
      /Invalid bound-guard\.config\.json: schemaVersion/,
    );
  });
});

describe('validateSnippetInWorker', () => {
  it('rejects payloads over 64 KB before starting a worker, counting UTF-8 bytes', async () => {
    const ascii = 'a'.repeat(65537);
    await expect(
      validateSnippetInWorker({ code: ascii, syntax: 'css', context }),
    ).rejects.toMatchObject({
      kind: 'too_large',
      message: 'Snippet is 65537 bytes; the limit is 65536 bytes.',
    });
    const multibyte = '\u00e9'.repeat(32769);
    expect(multibyte.length).toBeLessThan(65536);
    await expect(
      validateSnippetInWorker({ code: multibyte, syntax: 'css', context }),
    ).rejects.toBeInstanceOf(SnippetValidationError);
  });

  it('returns exact LintDiagnostic objects and the same fix as the browser checker', async () => {
    const code =
      '/* PRIVATE-MARKER-7731 */\n<div className="text-blue-600" style={{ padding: 13 }}><button /></div>;';
    const result = await validateSnippetInWorker({ code, syntax: 'tsx', context });
    const expected = suggestFix(code, context, { syntax: 'tsx' });
    expect(result).toEqual({
      syntax: 'tsx',
      diagnostics: expected.diagnostics,
      fixedCode: expected.output,
      appliedCount: 1,
      remaining: expected.remaining,
    });
    expect(result.fixedCode).toBe(
      '/* PRIVATE-MARKER-7731 */\n<div className="text-blue-600" style={{ padding: \'var(--bound-space-3)\' }}><button /></div>;',
    );
    expect(result.remaining.map((d) => d.ruleId)).toEqual([
      'bound/no-hardcoded-color',
      'bound/no-raw-html-controls',
    ]);
    for (const diagnostic of [...result.diagnostics, ...result.remaining]) {
      expect(LintDiagnosticSchema.strict().parse(diagnostic)).toEqual(diagnostic);
    }
    // Only fixedCode carries the source; diagnostics never quote comments back.
    expect(JSON.stringify(result.diagnostics)).not.toContain('PRIVATE-MARKER-7731');
  });

  it('returns the input unchanged as fixedCode when nothing is fixable', async () => {
    const code = '.a { color: var(--bound-text-primary); }';
    const result = await validateSnippetInWorker({ code, syntax: 'css', context });
    expect(result).toEqual({
      syntax: 'css',
      diagnostics: [],
      fixedCode: code,
      appliedCount: 0,
      remaining: [],
    });
  });

  it('reports parse failures as bounded errors', async () => {
    await expect(
      validateSnippetInWorker({ code: '.a { color: red;', syntax: 'css', context }),
    ).rejects.toMatchObject({ kind: 'parse' });
  });

  it('terminates a worker that is busy on the CPU when the time limit is hit', async () => {
    const marker = path.join(sandbox, 'spin-marker.txt');
    const started = performance.now();
    await expect(
      validateSnippetInWorker(
        { code: marker, syntax: 'css', context },
        { ...DEFAULT_MCP_VALIDATION_LIMITS, timeoutMs: 1000 },
        fixtureWorker('spin-worker.mjs'),
      ),
    ).rejects.toMatchObject({
      kind: 'timeout',
      message: 'Validation exceeded 1000 ms and was stopped.',
    });
    expect(performance.now() - started).toBeGreaterThanOrEqual(990);
    // The marker is written just before the endless loop, so the worker was spinning
    // when the timer fired; the promise settles only after terminate() completes.
    expect(fs.readFileSync(marker, 'utf8')).toBe('spinning');
  });

  it('never charges a slow cold start to the lint time limit', async () => {
    const result = await validateSnippetInWorker(
      { code: '.a {}', syntax: 'css', context },
      { ...DEFAULT_MCP_VALIDATION_LIMITS, timeoutMs: 500 },
      fixtureWorker('slow-start-worker.mjs'),
    );
    expect(result).toEqual({
      syntax: 'css',
      diagnostics: [],
      fixedCode: '.a {}',
      appliedCount: 0,
      remaining: [],
    });
  });

  it('stops a worker that never becomes ready with a worker error', async () => {
    await expect(
      validateSnippetInWorker(
        { code: '.a {}', syntax: 'css', context },
        { ...DEFAULT_MCP_VALIDATION_LIMITS, startupTimeoutMs: 300 },
        fixtureWorker('silent-worker.mjs'),
      ),
    ).rejects.toMatchObject({
      kind: 'worker',
      message: 'Validation worker did not start within 300 ms.',
    });
  });
});

describe('bounded errors and CLI arguments', () => {
  it('strips absolute paths, collapses whitespace, and caps length', () => {
    expect(
      boundedErrorMessage(
        "EACCES: open 'C:\\Users\\someone\\repo\\tokens.json' and\n /home/someone/repo/a.json via file:///srv/x.json",
      ),
    ).toBe("EACCES: open '<path>' and <path> via <path>");
    expect(boundedErrorMessage('packages/tokens/dist/tokens.manifest.json and/or more')).toBe(
      'packages/tokens/dist/tokens.manifest.json and/or more',
    );
    expect(boundedErrorMessage('x'.repeat(5000))).toHaveLength(MAX_ERROR_LENGTH);
  });

  it('redacts quoted Windows and UNC paths with spaces as a whole', () => {
    expect(boundedErrorMessage('open "C:\\Users\\Jane Doe\\repo\\a.json" failed')).toBe(
      'open "<path>" failed',
    );
    expect(boundedErrorMessage("read 'C:/Users/Jane Doe/file.json'")).toBe("read '<path>'");
    expect(boundedErrorMessage('at "\\\\fileserver\\team share\\repo\\a.json"')).toBe(
      'at "<path>"',
    );
    expect(boundedErrorMessage("stat '/home/jane doe/repo/a.json'")).toBe("stat '<path>'");
  });

  it('redacts known roots, in either slash style and any case, before generic matching', () => {
    const roots = ['C:\\Users\\Jane Doe', '/srv/work space/repo'];
    expect(boundedErrorMessage('open C:\\Users\\Jane Doe\\repo\\a.json now', roots)).toBe(
      'open <path> now',
    );
    expect(boundedErrorMessage('open c:/users/jane doe/repo/a.json', roots)).toBe('open <path>');
    expect(boundedErrorMessage('in /srv/work space/repo/packages/a.css:3', roots)).toBe(
      'in <path>',
    );
    // Without the known root, a bare spaced path has no reliable end and its tail leaks.
    expect(boundedErrorMessage('open C:\\Users\\Jane Doe\\repo\\a.json now')).toBe(
      'open <path> Doe\\repo\\a.json now',
    );
    // Filesystem roots are ignored rather than redacting every slash.
    expect(boundedErrorMessage('packages/tokens and/or more', ['/', 'C:\\'])).toBe(
      'packages/tokens and/or more',
    );
  });

  it('keeps web URLs intact and never reads a scheme as a drive letter', () => {
    expect(boundedErrorMessage('See https://boundui.com/docs/ for help.')).toBe(
      'See https://boundui.com/docs/ for help.',
    );
    expect(boundedErrorMessage('fetch http://host/x failed')).toBe('fetch http://host/x failed');
    expect(boundedErrorMessage('load file:///C:/Users/Jane/a.json')).toBe('load <path>');
  });

  it('serves cwd by default and reads --root in both forms', () => {
    expect(parseCliArgs([], '/work')).toEqual({ action: 'serve', workspaceRoot: '/work' });
    expect(parseCliArgs(['--root', '/repo'], '/work')).toEqual({
      action: 'serve',
      workspaceRoot: '/repo',
    });
    expect(parseCliArgs(['--root=/my repo'], '/work')).toEqual({
      action: 'serve',
      workspaceRoot: '/my repo',
    });
  });

  it('recognizes --help, -h, and --version', () => {
    expect(parseCliArgs(['--help'], '/work')).toEqual({ action: 'help' });
    expect(parseCliArgs(['-h'], '/work')).toEqual({ action: 'help' });
    expect(parseCliArgs(['--version'], '/work')).toEqual({ action: 'version' });
  });

  it.each([
    [['--rooot', 'x']],
    [['--root']],
    [['--root', '']],
    [['--root=']],
    [['--root', '  ']],
    [['--root', '--verbose']],
    [['/repo']],
    [['--root', '/repo', 'extra']],
    [['--help=yes']],
  ])('rejects %j as a usage error', (argv) => {
    expect(parseCliArgs(argv, '/work')).toMatchObject({ action: 'usage-error' });
  });

  describe('real binary', () => {
    const bin = fileURLToPath(new URL('../dist/bin.js', import.meta.url));
    const run = (args: string[]) =>
      spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', input: '', timeout: 10000 });

    it('prints usage and exits 0 for --help', () => {
      const result = run(['--help']);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe(`${BOUND_MCP_USAGE}\n`);
    });

    it('prints the package version and exits 0 for --version', () => {
      const pkg = JSON.parse(
        fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
      ) as { version: string };
      const result = run(['--version']);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe(`${pkg.version}\n`);
      expect(BOUND_MCP_VERSION).toBe(pkg.version);
    });

    it.each([[['--root']], [['--rooot', 'x']], [['--root', '']]])(
      'exits 2 with usage on stderr for %j and never serves',
      (args) => {
        const result = run(args);
        expect(result.status).toBe(2);
        expect(result.stdout).toBe('');
        expect(result.stderr).toContain(BOUND_MCP_USAGE);
      },
    );
  });
});

describe('MCP tool handlers', () => {
  let handlers: ReturnType<typeof createMcpHandlers>;
  beforeAll(() => {
    handlers = createMcpHandlers(workspace);
  });

  it('list_components returns compact entries with group, excludedPrimitives, and query filtering', async () => {
    const all = payload(await handlers.list_components({}));
    expect(all).toEqual({
      count: 2,
      components: [
        {
          id: 'button',
          displayName: 'Button',
          group: 'actions',
          baseUiPrimitive: '@base-ui/react/button',
          summary: 'Triggers an action.',
        },
        {
          id: 'dialog',
          displayName: 'Dialog',
          group: 'overlays',
          baseUiPrimitive: '@base-ui/react/dialog',
          summary: 'Modal surface for focused tasks.',
        },
      ],
      excludedPrimitives: excludedFixture,
    });
    const modal = payload(await handlers.list_components({ query: 'MODAL' }));
    expect(modal['count']).toBe(1);
    expect(modal['excludedPrimitives']).toEqual([]);

    const byGroup = payload(await handlers.list_components({ query: 'overlays' }));
    expect((byGroup['components'] as { id: string }[]).map((c) => c.id)).toEqual(['dialog']);

    const excluded = payload(await handlers.list_components({ query: 'otp-field' }));
    expect(excluded['count']).toBe(0);
    expect(excluded['excludedPrimitives']).toEqual([excludedFixture[1]]);

    const byBaseUiImport = payload(
      await handlers.list_components({ query: '@base-ui/react/dialog' }),
    );
    expect((byBaseUiImport['components'] as { id: string }[]).map((c) => c.id)).toEqual(['dialog']);

    const byPrefixedExclusion = payload(
      await handlers.list_components({ query: '@base-ui/react/otp-field' }),
    );
    expect(byPrefixedExclusion['count']).toBe(0);
    expect(byPrefixedExclusion['excludedPrimitives']).toEqual([excludedFixture[1]]);

    const empty = payload(await handlers.list_components({ query: 'nothing' }));
    expect(empty['count']).toBe(0);
    expect(empty['excludedPrimitives']).toEqual([]);
  });

  it('get_component_contract returns the full contract or a clear error', async () => {
    expect(payload(await handlers.get_component_contract({ id: 'button' }))).toEqual(
      buttonContract,
    );
    const missing = await handlers.get_component_contract({ id: 'carousel' });
    expect(missing.isError).toBe(true);
    expect(payload(missing)['error']).toBe('not_found');
    const invalid = await handlers.get_component_contract({});
    expect(invalid.isError).toBe(true);
    expect(payload(invalid)['error']).toBe('invalid_arguments');
  });

  it('search_tokens filters by query, tier, and category and caps the limit at 50', async () => {
    const spacing = payload(await handlers.search_tokens({ category: 'spacing' }));
    expect(spacing['total']).toBe(11);
    const scoped = payload(await handlers.search_tokens({ tier: 'scoped', query: 'tooltip' }));
    expect((scoped['tokens'] as { name: string }[]).map((t) => t.name)).toEqual([
      '--bound-comp-tooltip-bg',
      '--bound-comp-tooltip-fg',
      '--bound-comp-tooltip-max-width',
    ]);
    const capped = payload(await handlers.search_tokens({ limit: 500 }));
    expect(capped['total']).toBe(tokensManifest.tokens.length);
    expect(capped['returned']).toBe(50);
    expect(capped['tokens']).toHaveLength(50);
    expect(payload(await handlers.search_tokens({}))['returned']).toBe(20);
  });

  it('search_tokens accepts only the token categories @boundui/tokens defines', async () => {
    expect(TOKEN_CATEGORIES).toHaveLength(15);
    const typo = await handlers.search_tokens({ category: 'spacings' });
    expect(typo.isError).toBe(true);
    expect(payload(typo)['error']).toBe('invalid_arguments');
    expect(payload(typo)['message']).toMatch(/^category: /);
    expect(payload(await handlers.search_tokens({ category: 'motion' }))['total']).toBe(0);
  });

  it('search_tokens lists available categories only when nothing matches', async () => {
    const empty = payload(await handlers.search_tokens({ query: 'no-such-token' }));
    expect(empty).toEqual({
      total: 0,
      returned: 0,
      tokens: [],
      availableCategories: ['color-semantic', 'spacing', 'component'],
    });
    const found = payload(await handlers.search_tokens({ category: 'spacing' }));
    expect(found).not.toHaveProperty('availableCategories');
  });

  it('search_tokens includes canonical breakpoints when queried about breakpoints or responsive media', async () => {
    for (const query of [
      'breakpoint',
      'breakpoints',
      'MEDIA',
      'responsive',
      'screen',
      'viewport',
      'mobile',
      'tablet',
      'desktop',
      'min-width',
      'max-width',
      'sm',
      'md',
      'lg',
      'xl',
    ]) {
      const result = payload(await handlers.search_tokens({ query }));
      expect(result['breakpoints'], query).toEqual(BREAKPOINTS);
    }
    for (const query of ['spacing', '--bound-text-sm', 'radius-md']) {
      const nonBreakpoint = payload(await handlers.search_tokens({ query }));
      expect(nonBreakpoint, query).not.toHaveProperty('breakpoints');
    }
    expect(BOUND_MCP_INSTRUCTIONS).toContain('sm: 40rem, md: 48rem, lg: 64rem, xl: 75rem');
    expect(BOUND_MCP_INSTRUCTIONS).toContain('--bound-inline-gap');
    expect(BOUND_MCP_INSTRUCTIONS).toContain('--bound-stack-gap');
    expect(BOUND_MCP_INSTRUCTIONS).toContain('--bound-group-gap');
    expect(BOUND_MCP_INSTRUCTIONS).toContain('--bound-section-gap');
  });

  it('validate_snippet returns fixedCode and remaining diagnostics for TSX drift', async () => {
    const code =
      '<div className="bg-white p-[13px]" style={{ color: \'#fff\' }}><button>Go</button></div>;';
    const result = payload(await handlers.validate_snippet({ code, syntax: 'tsx' }));
    expect(result).toMatchObject({
      syntax: 'tsx',
      appliedCount: 2,
      protectedSourceExempt: false,
      fixedCode:
        "import { Button } from '@boundui/ui';\n<div className=\"bg-white p-3\" style={{ color: '#fff' }}><Button>Go</Button></div>;",
    });
    expect(result['diagnostics']).toHaveLength(4);
    expect((result['remaining'] as { ruleId: string }[]).map((d) => d.ruleId)).toEqual([
      'bound/no-hardcoded-color',
      'bound/no-inline-style-drift',
    ]);
  });

  it('validate_snippet fixes CSS drift and leaves hint only findings in remaining', async () => {
    const code = '.a { color: #fff; padding: 13px; margin: 2px; color: var(--bound-text-primay); }';
    const result = payload(await handlers.validate_snippet({ code, syntax: 'css' }));
    expect(result['fixedCode']).toBe(
      '.a { color: #fff; padding: var(--bound-space-3); margin: 2px; color: var(--bound-text-primary); }',
    );
    expect(result['appliedCount']).toBe(2);
    expect(result['diagnostics']).toHaveLength(4);
    expect((result['remaining'] as { message: string }[]).map((d) => d.message)).toEqual([
      'Hardcoded color "#fff" in "color"; use a --bound-* color token such as var(--bound-text-primary).',
      'Off-scale length "2px" in "margin"; use a --bound-space-* token such as var(--bound-space-1).',
    ]);
  });

  it('validate_snippet returns diagnostics, and bounded errors for bad input', async () => {
    const ok = payload(
      await handlers.validate_snippet({ code: '.a { color: #fff; }', syntax: 'css' }),
    );
    expect(ok['diagnostics']).toHaveLength(1);
    expect(ok['syntax']).toBe('css');

    const large = await handlers.validate_snippet({ code: 'a'.repeat(70000), syntax: 'css' });
    expect(large.isError).toBe(true);
    expect(payload(large)['error']).toBe('too_large');

    const wrongSyntax = await handlers.validate_snippet({ code: 'x', syntax: 'scss' });
    expect(payload(wrongSyntax)['error']).toBe('invalid_arguments');
  });

  it('applies protected token path matching from the optional filePath', async () => {
    const code = ':root { --bound-action-primary-bg: red; }';
    const app = payload(
      await handlers.validate_snippet({ code, syntax: 'css', filePath: 'apps/web/a.css' }),
    );
    const source = payload(
      await handlers.validate_snippet({
        code,
        syntax: 'css',
        filePath: 'packages/tokens/src/protected/theme.css',
      }),
    );
    expect(app['diagnostics']).toHaveLength(1);
    expect(app['protectedSourceExempt']).toBe(false);
    expect(app).not.toHaveProperty('note');
    expect(source['diagnostics']).toEqual([]);
    expect(source['protectedSourceExempt']).toBe(true);
    expect(source['note']).toBe(
      'Token drift rules were waived because filePath matched protectedTokenGlobs; pass an app source path to lint application code.',
    );
    const unnamed = payload(await handlers.validate_snippet({ code, syntax: 'css' }));
    expect(unnamed['protectedSourceExempt']).toBe(false);
    expect(unnamed).not.toHaveProperty('note');
  });

  it('applies contract-derived raw control defaults and false opt-outs in validate_snippet', async () => {
    const optedOut = makeWorkspace('opt-out', {
      ...guardConfig,
      componentMap: { details: false },
    });
    const optOutHandlers = createMcpHandlers(optedOut);
    const result = payload(
      await optOutHandlers.validate_snippet({
        code: '<><hr /><details /><a href="/docs/">Docs</a></>',
        syntax: 'tsx',
      }),
    );
    expect((result['diagnostics'] as { message: string }[]).map((d) => d.message)).toEqual([
      expect.stringContaining('<Separator>'),
    ]);
  });

  it('honors enforceTailwindPaletteBan, fixScales, and governedAppGlobs in validate_snippet', async () => {
    const custom = makeWorkspace('parity-config', {
      ...guardConfig,
      enforceTailwindPaletteBan: false,
      fixScales: { space: { '4': 18 } },
      governedAppGlobs: ['apps/web/src/**/*.{tsx,astro}'],
    });
    const customHandlers = createMcpHandlers(custom);

    const tw = payload(
      await customHandlers.validate_snippet({
        code: '<div className="bg-blue-500" />',
        syntax: 'tsx',
        filePath: 'apps/web/src/Card.tsx',
      }),
    );
    expect(tw['diagnostics']).toEqual([]);
    expect(tw['governedAppExempt']).toBeUndefined();

    const scaled = payload(
      await customHandlers.validate_snippet({
        code: '.box { padding: 18px; }',
        syntax: 'css',
      }),
    );
    expect(scaled['fixedCode']).toContain('var(--bound-space-4)');

    const exempt = payload(
      await customHandlers.validate_snippet({
        code: '<button>Click</button>',
        syntax: 'tsx',
        filePath: 'scripts/internal-tool.tsx',
      }),
    );
    expect(exempt['diagnostics']).toEqual([]);
    expect(exempt['governedAppExempt']).toBe(true);
    expect(exempt['note']).toContain('governedAppGlobs');
  });

  it('summarizes a malformed manifest instead of returning the raw schema error', async () => {
    const stale = makeWorkspace('stale');
    writeJson(stale, guardConfig.tokensManifest, {
      ...tokensManifest,
      tokens: tokensManifest.tokens.map((t) => ({ ...t, tier: 'legacy', category: 42 })),
    });
    const result = await createMcpHandlers(stale).search_tokens({});
    expect(result.isError).toBe(true);
    const body = payload(result);
    expect(body['error']).toBe('internal');
    expect(body['message']).toMatch(
      /^Tokens manifest failed schema validation \(\d+ issues\); rebuild the workspace packages\.$/,
    );
  });
});

describe('createBoundMcpServer', () => {
  it('serves the four tools over an MCP transport', async () => {
    const server = createBoundMcpServer(workspace);
    const client = new Client({ name: 'bound-mcp-test', version: '0.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    try {
      expect(client.getInstructions()).toBe(BOUND_MCP_INSTRUCTIONS);
      expect(client.getServerVersion()?.version).toBe(BOUND_MCP_VERSION);
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual([...MCP_TOOL_NAMES].sort());
      for (const tool of tools) expect(tool.outputSchema?.type).toBe('object');
      const search = tools.find((t) => t.name === 'search_tokens');
      expect(search?.inputSchema.properties?.['category']).toMatchObject({
        enum: [...TOKEN_CATEGORIES],
      });
      expect(search?.inputSchema.properties?.['limit']).toMatchObject({
        description: expect.stringContaining(String(SEARCH_TOKENS_MAX_LIMIT)),
      });
      const searchOutputProps = search?.outputSchema?.properties as
        | Record<
            string,
            {
              items?: { properties?: Record<string, { properties?: Record<string, unknown> }> };
              properties?: Record<string, unknown>;
            }
          >
        | undefined;
      expect(
        Object.keys(searchOutputProps?.['tokens']?.items?.properties?.['values']?.properties ?? {}),
      ).toEqual([...THEME_MODES]);
      expect(Object.keys(searchOutputProps?.['breakpoints']?.properties ?? {})).toEqual([
        ...BREAKPOINT_NAMES,
      ]);
      const validate = tools.find((t) => t.name === 'validate_snippet');
      expect(validate?.inputSchema.properties?.['code']).toMatchObject({
        description: expect.stringContaining(String(DEFAULT_MCP_VALIDATION_LIMITS.maxBytes)),
      });

      const result = (await client.callTool({
        name: 'validate_snippet',
        arguments: { code: '<button>x</button>', syntax: 'tsx' },
      })) as CallToolResult;
      expect(result.isError).toBeUndefined();
      expect(result.structuredContent).toEqual(payload(result));
      expect(payload(result)['fixedCode']).toBe(
        "import { Button } from '@boundui/ui';\n<Button>x</Button>",
      );

      const listed = (await client.callTool({
        name: 'list_components',
        arguments: {},
      })) as CallToolResult;
      expect(listed.isError).toBeUndefined();
      expect(listed.structuredContent).toEqual(payload(listed));
      expect(payload(listed)['excludedPrimitives']).toEqual(excludedFixture);

      const contract = (await client.callTool({
        name: 'get_component_contract',
        arguments: { id: 'button' },
      })) as CallToolResult;
      expect(contract.structuredContent).toEqual(buttonContract);

      const bp = (await client.callTool({
        name: 'search_tokens',
        arguments: { query: 'breakpoint' },
      })) as CallToolResult;
      expect(bp.isError).toBeUndefined();
      expect(bp.structuredContent).toEqual(payload(bp));
      expect(payload(bp)['breakpoints']).toEqual(BREAKPOINTS);

      const missing = (await client.callTool({
        name: 'get_component_contract',
        arguments: { id: 'carousel' },
      })) as CallToolResult;
      expect(missing.isError).toBe(true);
    } finally {
      await client.close();
      await server.close();
    }
  });
});

describe('motion governance in MCP', () => {
  const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));

  it('returns motion metadata and motionSummary whenever returned tokens include motion category, surviving MCP outputSchema validation', async () => {
    const server = createBoundMcpServer(repoRoot);
    const client = new Client({ name: 'bound-mcp-motion-test', version: '0.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    try {
      expect(BOUND_MCP_INSTRUCTIONS).toContain('--bound-duration-*');
      expect(BOUND_MCP_INSTRUCTIONS).toContain('--bound-ease-*');
      expect(BOUND_MCP_INSTRUCTIONS).toContain('--bound-motion-*');
      expect(BOUND_MCP_INSTRUCTIONS).toContain('layout properties');
      expect(BOUND_MCP_INSTRUCTIONS).toContain('reduced motion');

      const byCategory = (await client.callTool({
        name: 'search_tokens',
        arguments: { category: 'motion' },
      })) as CallToolResult;
      expect(byCategory.isError).toBeUndefined();
      expect(byCategory.structuredContent).toEqual(payload(byCategory));
      const body = payload(byCategory);
      expect(body['total']).toBe(19);
      expect(body['returned']).toBe(19);
      expect(body['motionSummary']).toEqual({
        bounds: DEFAULT_MOTION_BOUNDS,
        reducedMotionPolicy: expect.stringContaining(
          `${BOUND_MOTION_DURATIONS.spinner.reducedMs}ms`,
        ),
      });
      expect(
        (body['motionSummary'] as { reducedMotionPolicy: string }).reducedMotionPolicy,
      ).toContain(`${BOUND_MOTION_DURATIONS.crossfade.reducedMs}ms`);
      const tokens = body['tokens'] as {
        name: string;
        category: string;
        motion?: {
          kind: string;
          reducedValue: string;
          noneValue: string;
          cssLinear?: string;
          spring?: { stiffness: number; settlingMs: number };
        };
      }[];
      const spring = tokens.find((t) => t.name === '--bound-ease-spring');
      expect(spring?.motion?.kind).toBe('spring');
      expect(spring?.motion?.cssLinear).toMatch(/^linear\(/);
      expect(spring?.motion?.spring?.settlingMs).toBe(330);
      // Verify response size stays comfortably within limits.
      const serializedBytes = Buffer.byteLength(JSON.stringify(body), 'utf8');
      expect(serializedBytes).toBeLessThan(DEFAULT_MCP_VALIDATION_LIMITS.maxBytes);

      const byQuery = (await client.callTool({
        name: 'search_tokens',
        arguments: { query: 'stagger' },
      })) as CallToolResult;
      expect(byQuery.isError).toBeUndefined();
      expect(payload(byQuery)['motionSummary']).toBeDefined();

      const nonMotion = (await client.callTool({
        name: 'search_tokens',
        arguments: { category: 'spacing' },
      })) as CallToolResult;
      expect(nonMotion.isError).toBeUndefined();
      expect(payload(nonMotion)).not.toHaveProperty('motionSummary');

      const cssValidation = (await client.callTool({
        name: 'validate_snippet',
        arguments: {
          syntax: 'css',
          code: [
            '.panel {',
            '  transition: opacity 200ms var(--bound-ease-standard);',
            '  transition-property: height;',
            '  animation: spin 700ms linear infinite;',
            '}',
          ].join('\n'),
        },
      })) as CallToolResult;
      expect(cssValidation.isError).toBeUndefined();
      const cssBody = payload(cssValidation);
      expect(cssBody['appliedCount']).toBe(1);
      expect(cssBody['fixedCode']).toContain('opacity var(--bound-duration-base)');
      expect((cssBody['remaining'] as { ruleId: string }[]).map((d) => d.ruleId).sort()).toEqual([
        'bound/no-arbitrary-motion',
        'bound/no-layout-animation',
        'bound/require-reduced-motion',
      ]);

      const tsxValidation = (await client.callTool({
        name: 'validate_snippet',
        arguments: {
          syntax: 'tsx',
          code: '<div className="duration-120 ease-out transition-[width] animate-spin" />',
        },
      })) as CallToolResult;
      expect(tsxValidation.isError).toBeUndefined();
      const tsxBody = payload(tsxValidation);
      expect(tsxBody['appliedCount']).toBe(1);
      expect(tsxBody['fixedCode']).toContain('duration-[var(--bound-duration-fast)]');
      expect((tsxBody['remaining'] as { ruleId: string }[]).map((d) => d.ruleId).sort()).toEqual([
        'bound/no-arbitrary-motion',
        'bound/no-layout-animation',
        'bound/require-reduced-motion',
      ]);
    } finally {
      await client.close();
      await server.close();
    }
  });
});
