import fs from 'node:fs';
import path from 'node:path';
import { GOVERNED_PACKAGES } from '@boundui/contracts/literals';

export interface InitViteOptions {
  readonly cwd: string;
  /** When false (default), computes and returns planned diffs without modifying disk. */
  readonly write?: boolean | undefined;
  /** Allow overwriting an existing `bound-guard.config.json`. */
  readonly force?: boolean | undefined;
  /** Optional local governed components directory to include in `bound-guard.config.json`. */
  readonly localComponentsDir?: string | undefined;
}

export interface PlannedFileChange {
  readonly path: string;
  readonly action: 'create' | 'merge' | 'unchanged' | 'skip';
  readonly reason: string;
  readonly content?: string | undefined;
}

export interface InitViteResult {
  readonly dryRun: boolean;
  readonly changes: readonly PlannedFileChange[];
  readonly eslintSnippet: string;
  readonly stylelintSnippet: string;
  readonly summary: string;
}

const FENCE_START = '<!-- boundui:start -->';
const FENCE_END = '<!-- boundui:end -->';

function buildBoundAgentsSection(): string {
  return [
    FENCE_START,
    '## Bound UI governance',
    '',
    `- Import UI controls from \`${GOVERNED_PACKAGES.ui}\` (never raw \`<button>\`, \`<input>\`, \`<select>\`, \`<dialog>\`, or direct \`@base-ui/react\` imports in app code).`,
    `- Query the local \`bound\` MCP server (\`list_components\`, \`get_component_contract\`, \`search_tokens\`, \`validate_snippet\`) before creating or styling UI.`,
    `- Style custom layouts with \`--bound-*\` tokens only. Never override protected tokens outside configured token source paths.`,
    `- Custom app-specific primitives belong inside \`src/components/governed/\` with a matching \`.contract.json\` file (\`npx boundui scaffold <ComponentName>\`).`,
    FENCE_END,
  ].join('\n');
}

function mergeAgentsMarkdown(existing: string | undefined): {
  readonly content: string;
  readonly action: 'create' | 'merge' | 'unchanged';
} {
  const section = buildBoundAgentsSection();
  if (existing === undefined) {
    return { content: `# AGENTS.md\n\n${section}\n`, action: 'create' };
  }
  const startIdx = existing.indexOf(FENCE_START);
  const endIdx = existing.indexOf(FENCE_END);
  let next: string;
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    next = existing.slice(0, startIdx) + section + existing.slice(endIdx + FENCE_END.length);
  } else {
    const sep = existing.endsWith('\n\n') ? '' : existing.endsWith('\n') ? '\n' : '\n\n';
    next = `${existing}${sep}${section}\n`;
  }
  return { content: next, action: next === existing ? 'unchanged' : 'merge' };
}

function mergeJsonKey(
  existingRaw: string | undefined,
  mutate: (obj: Record<string, unknown>) => boolean,
): { readonly content: string; readonly action: 'create' | 'merge' | 'unchanged' } {
  const obj: Record<string, unknown> = existingRaw
    ? (JSON.parse(existingRaw) as Record<string, unknown>)
    : {};
  const changed = mutate(obj);
  const content = `${JSON.stringify(obj, null, 2)}\n`;
  if (existingRaw === undefined) return { content, action: 'create' };
  return { content, action: changed && content !== existingRaw ? 'merge' : 'unchanged' };
}

function buildEslintSnippet(localComponentsDir: string): string {
  return [
    `// Add to your eslint.config.mjs (never overwritten automatically):`,
    `import { loadBoundGuardConfig } from '${GOVERNED_PACKAGES.lint}/config';`,
    `import { localComponentsConfig, recommendedConfig, requireBoundSuppressionReasonConfig } from '${GOVERNED_PACKAGES.lint}/eslint';`,
    ``,
    `const loaded = loadBoundGuardConfig(import.meta.dirname);`,
    `export default [`,
    `  { ...recommendedConfig(loaded.eslintOptions, loaded.rules), files: loaded.config.governedAppGlobs },`,
    `  ...(loaded.localComponentsGlobs.length > 0`,
    `    ? [localComponentsConfig(loaded.eslintOptions, loaded.localComponentsGlobs, loaded.rules)]`,
    `    : []),`,
    `  requireBoundSuppressionReasonConfig([...loaded.config.governedAppGlobs, '${localComponentsDir}/**/*.{ts,tsx}']),`,
    `];`,
  ].join('\n');
}

function buildStylelintSnippet(): string {
  return [
    `// Add to your stylelint.config.mjs (never overwritten automatically):`,
    `import { loadBoundGuardConfig } from '${GOVERNED_PACKAGES.lint}/config';`,
    `import { createBoundStylelintPlugins, recommendedStylelintRules } from '${GOVERNED_PACKAGES.lint}/stylelint';`,
    ``,
    `const { stylelintOptions, rules } = loadBoundGuardConfig(import.meta.dirname);`,
    `export default {`,
    `  plugins: createBoundStylelintPlugins(),`,
    `  rules: recommendedStylelintRules(stylelintOptions, rules),`,
    `};`,
  ].join('\n');
}

/**
 * Initializes a full-mode Vite app for Bound UI safely.
 * Defaults to a dry run (`write: false`) that reports every planned file change without modifying
 * disk. Merges `.mcp.json` and `.claude/settings.json` by key, appends a fenced section to
 * `AGENTS.md`, prints ESLint/Stylelint snippets instead of editing existing linter configs, and
 * refuses to overwrite `bound-guard.config.json` without `force: true`.
 */
export function initViteProject(options: InitViteOptions): InitViteResult {
  const cwd = path.resolve(options.cwd);
  const dryRun = options.write !== true;
  const force = options.force === true;
  const localComponentsDir = (options.localComponentsDir ?? 'src/components/governed')
    .replace(/\\/g, '/')
    .replace(/\/+$/, '');

  const changes: PlannedFileChange[] = [];

  // 1. bound-guard.config.json
  const guardRel = 'bound-guard.config.json';
  const guardPath = path.join(cwd, guardRel);
  const guardJson = `${JSON.stringify(
    {
      schemaVersion: 1,
      tokenPrefix: '--bound-',
      tokensManifest: `${GOVERNED_PACKAGES.tokens}/manifest`,
      contractsManifest: `${GOVERNED_PACKAGES.contracts}/contracts.json`,
      protectedTokenGlobs: ['src/styles/bound-tokens/tokens*.css'],
      governedAppGlobs: ['src/**/*.{ts,tsx}'],
      localComponentsDir,
      componentMap: {},
    },
    null,
    2,
  )}\n`;
  if (fs.existsSync(guardPath)) {
    const current = fs.readFileSync(guardPath, 'utf8');
    if (current === guardJson) {
      changes.push({
        path: guardRel,
        action: 'unchanged',
        reason: 'Already matches default config.',
      });
    } else if (force) {
      changes.push({
        path: guardRel,
        action: 'merge',
        reason: 'Overwrite existing bound-guard.config.json (--force).',
        content: guardJson,
      });
    } else {
      changes.push({
        path: guardRel,
        action: 'skip',
        reason: 'Exists already; pass --force to overwrite.',
      });
    }
  } else {
    changes.push({
      path: guardRel,
      action: 'create',
      reason: 'Create workspace governance config pointing at @boundui/* package manifests.',
      content: guardJson,
    });
  }

  // 2. .mcp.json (key-merged)
  const mcpRel = '.mcp.json';
  const mcpPath = path.join(cwd, mcpRel);
  const mcpRaw = fs.existsSync(mcpPath) ? fs.readFileSync(mcpPath, 'utf8') : undefined;
  const mcpMerged = mergeJsonKey(mcpRaw, (obj) => {
    const servers =
      typeof obj['mcpServers'] === 'object' && obj['mcpServers'] !== null
        ? { ...(obj['mcpServers'] as Record<string, unknown>) }
        : {};
    const entry = {
      command: 'node',
      args: [`./node_modules/${GOVERNED_PACKAGES.mcp}/dist/bin.js`, '--root', '.'],
    };
    const prev = JSON.stringify(servers['bound']);
    servers['bound'] = entry;
    obj['mcpServers'] = servers;
    return prev !== JSON.stringify(entry);
  });
  changes.push({
    path: mcpRel,
    action: mcpMerged.action,
    reason:
      mcpMerged.action === 'unchanged'
        ? 'Bound MCP server entry already configured.'
        : 'Add cross-platform node MCP server entry under mcpServers.bound.',
    ...(mcpMerged.action === 'unchanged' ? {} : { content: mcpMerged.content }),
  });

  // 3. .claude/settings.json (key-merged PostToolUse hook)
  const claudeRel = '.claude/settings.json';
  const claudePath = path.join(cwd, claudeRel);
  const claudeRaw = fs.existsSync(claudePath) ? fs.readFileSync(claudePath, 'utf8') : undefined;
  const hookCommand = `node ./node_modules/${GOVERNED_PACKAGES.lint}/dist/hook-bin.js`;
  const claudeMerged = mergeJsonKey(claudeRaw, (obj) => {
    const hooks =
      typeof obj['hooks'] === 'object' && obj['hooks'] !== null
        ? { ...(obj['hooks'] as Record<string, unknown>) }
        : {};
    const existingPost = Array.isArray(hooks['PostToolUse'])
      ? [...(hooks['PostToolUse'] as unknown[])]
      : [];
    const alreadyPresent = existingPost.some(
      (entry) =>
        typeof entry === 'object' && entry !== null && JSON.stringify(entry).includes(hookCommand),
    );
    if (alreadyPresent) return false;
    existingPost.push({
      matcher: 'Edit|Write',
      hooks: [{ type: 'command', command: hookCommand }],
    });
    hooks['PostToolUse'] = existingPost;
    obj['hooks'] = hooks;
    return true;
  });
  changes.push({
    path: claudeRel,
    action: claudeMerged.action,
    reason:
      claudeMerged.action === 'unchanged'
        ? 'Claude Code PostToolUse hook already registered.'
        : 'Merge cross-platform PostToolUse lint hook into .claude/settings.json.',
    ...(claudeMerged.action === 'unchanged' ? {} : { content: claudeMerged.content }),
  });

  // 4. AGENTS.md (fenced append/update)
  const agentsRel = 'AGENTS.md';
  const agentsPath = path.join(cwd, agentsRel);
  const agentsRaw = fs.existsSync(agentsPath) ? fs.readFileSync(agentsPath, 'utf8') : undefined;
  const agentsMerged = mergeAgentsMarkdown(agentsRaw);
  changes.push({
    path: agentsRel,
    action: agentsMerged.action,
    reason:
      agentsMerged.action === 'unchanged'
        ? 'Fenced Bound UI instructions already up to date.'
        : 'Append or update fenced Bound UI governance instructions in AGENTS.md.',
    ...(agentsMerged.action === 'unchanged' ? {} : { content: agentsMerged.content }),
  });

  if (!dryRun) {
    for (const change of changes) {
      if (
        (change.action === 'create' || change.action === 'merge') &&
        change.content !== undefined
      ) {
        const abs = path.join(cwd, change.path);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, change.content, 'utf8');
      }
    }
  }

  const eslintSnippet = buildEslintSnippet(localComponentsDir);
  const stylelintSnippet = buildStylelintSnippet();
  const lines = [
    dryRun ? 'Bound UI init (dry run; pass --write to apply):' : 'Bound UI init applied:',
    ...changes.map((c) => `  [${c.action}] ${c.path} (${c.reason})`),
    '',
    'Next steps:',
    `  1. Import '${GOVERNED_PACKAGES.tokens}/tokens.css', '${GOVERNED_PACKAGES.ui}/base.css', and '${GOVERNED_PACKAGES.ui}/styles.css' in your app entry.`,
    `  2. Wire the ESLint and Stylelint snippets below into your existing linter configs.`,
  ];

  return {
    dryRun,
    changes,
    eslintSnippet,
    stylelintSnippet,
    summary: lines.join('\n'),
  };
}
