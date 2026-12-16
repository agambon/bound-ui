import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadBoundGuardConfig } from '@boundui/lint/config';
import { initViteProject } from '../src/init.js';
import { scaffoldLocalComponent } from '../src/scaffold.js';
import { runTokensBuild } from '../src/tokens-cmd.js';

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

describe('initViteProject', () => {
  it('defaults to dry-run without touching disk and applies cleanly with --write', () => {
    const dir = makeTempDir('boundui-init-');
    fs.writeFileSync(
      path.join(dir, '.mcp.json'),
      JSON.stringify({ mcpServers: { existing: { command: 'echo' } } }),
      'utf8',
    );
    fs.writeFileSync(path.join(dir, 'AGENTS.md'), '# Project Rules\n\nKeep code simple.\n', 'utf8');

    const dry = initViteProject({ cwd: dir });
    expect(dry.dryRun).toBe(true);
    expect(fs.existsSync(path.join(dir, 'bound-guard.config.json'))).toBe(false);

    const applied = initViteProject({ cwd: dir, write: true });
    expect(applied.dryRun).toBe(false);
    expect(fs.existsSync(path.join(dir, 'bound-guard.config.json'))).toBe(true);

    const mcp = JSON.parse(fs.readFileSync(path.join(dir, '.mcp.json'), 'utf8')) as {
      mcpServers: Record<string, unknown>;
    };
    expect(mcp.mcpServers['existing']).toEqual({ command: 'echo' });
    expect(mcp.mcpServers['bound']).toEqual({
      command: 'node',
      args: ['./node_modules/@boundui/mcp/dist/bin.js', '--root', '.'],
    });

    const agents = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
    expect(agents).toContain('# Project Rules');
    expect(agents).toContain('<!-- boundui:start -->');

    // Re-running is idempotent and skips overwriting custom bound-guard.config.json without --force.
    const second = initViteProject({ cwd: dir, write: true });
    expect(second.changes.every((c) => c.action === 'unchanged')).toBe(true);
  });
});

describe('scaffoldLocalComponent and runTokensBuild', () => {
  it('scaffolds a valid local governed component that loads through loadBoundGuardConfig', async () => {
    const dir = makeTempDir('boundui-scaffold-');
    initViteProject({ cwd: dir, write: true });
    const built = await runTokensBuild({ cwd: dir, outDir: 'src/styles/bound-tokens' });
    expect(built.manifest.tokens.length).toBeGreaterThan(150);
    expect(fs.existsSync(path.join(dir, 'src/styles/bound-tokens/tokens.tailwind.css'))).toBe(true);

    const scaffolded = scaffoldLocalComponent({
      cwd: dir,
      name: 'StatusBanner',
      localComponentsDir: 'src/components/governed',
    });
    expect(scaffolded.files).toHaveLength(4);

    // Point tokensManifest at the locally built manifest and load through @boundui/lint/config.
    const cfgPath = path.join(dir, 'bound-guard.config.json');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Record<string, unknown>;
    cfg['tokensManifest'] = 'src/styles/bound-tokens/tokens.manifest.json';
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2), 'utf8');

    const loaded = loadBoundGuardConfig(dir);
    expect(loaded.localContracts).toHaveLength(1);
    expect(loaded.localContracts[0]?.id).toBe('status-banner');
    expect(loaded.localComponentsGlobs).toEqual([
      'src/components/governed/**/*.{ts,tsx,js,jsx,mts,cts,mjs}',
    ]);
  });
});
