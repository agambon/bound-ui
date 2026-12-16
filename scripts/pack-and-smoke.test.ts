/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLISHABLE_PACKAGES = [
  'packages/tokens',
  'packages/contracts',
  'packages/ui',
  'packages/lint',
  'packages/mcp',
  'packages/cli',
] as const;

interface PackFileEntry {
  readonly path: string;
  readonly size: number;
}

interface PackDryRunEntry {
  readonly name: string;
  readonly version: string;
  readonly files: readonly PackFileEntry[];
}

function packDryRun(pkgRelDir: string): PackDryRunEntry {
  const pkgDir = path.join(ROOT, pkgRelDir);
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const raw = execFileSync(npmCmd, ['pack', '--dry-run', '--json'], {
    cwd: pkgDir,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  const parsed = JSON.parse(raw) as PackDryRunEntry[];
  const entry = parsed[0];
  if (!entry) throw new Error(`npm pack --dry-run returned no output for ${pkgRelDir}`);
  return entry;
}

describe('publishable @boundui/* package tarballs', () => {
  for (const pkgRelDir of PUBLISHABLE_PACKAGES) {
    it(`${pkgRelDir} packs dist/, README.md, LICENSE, and package.json with zero src or test leaks`, () => {
      const pkgJson = JSON.parse(
        fs.readFileSync(path.join(ROOT, pkgRelDir, 'package.json'), 'utf8'),
      ) as {
        readonly name: string;
        readonly private?: boolean;
        readonly publishConfig?: { readonly access?: string; readonly provenance?: boolean };
        readonly dependencies?: Record<string, string>;
      };
      expect(pkgJson.private).not.toBe(true);
      expect(pkgJson.publishConfig).toEqual({ access: 'public', provenance: true });

      // Never ship wildcard "*" inter-package ranges.
      for (const [dep, range] of Object.entries(pkgJson.dependencies ?? {})) {
        expect(range, `${pkgJson.name} dependency ${dep} must not be "*"`).not.toBe('*');
      }

      const packed = packDryRun(pkgRelDir);
      const paths = packed.files.map((f) => f.path);

      expect(paths).toContain('package.json');
      expect(paths).toContain('README.md');
      expect(paths).toContain('LICENSE');
      expect(paths.some((p) => p.startsWith('dist/'))).toBe(true);

      const forbidden = paths.filter(
        (p) =>
          p.startsWith('src/') ||
          p.startsWith('tests/') ||
          p.startsWith('scripts/') ||
          p.endsWith('.test.ts') ||
          p.endsWith('.test.tsx') ||
          p.endsWith('tsconfig.json') ||
          p.endsWith('tsconfig.build.json'),
      );
      expect(forbidden).toEqual([]);
    });
  }

  it('keeps build-time tools out of @boundui/tokens and @boundui/ui runtime dependencies', () => {
    const tokensPkg = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'packages/tokens/package.json'), 'utf8'),
    ) as { readonly dependencies?: Record<string, string> };
    const contractsPkg = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'packages/contracts/package.json'), 'utf8'),
    ) as { readonly dependencies?: Record<string, string> };
    const uiPkg = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'packages/ui/package.json'), 'utf8'),
    ) as {
      readonly dependencies?: Record<string, string>;
      readonly peerDependencies?: Record<string, string>;
    };

    expect(tokensPkg.dependencies ?? {}).toEqual({});
    expect(contractsPkg.dependencies?.['zod']).toBeUndefined();
    expect(uiPkg.dependencies?.['style-dictionary']).toBeUndefined();
    expect(uiPkg.dependencies?.['colorjs.io']).toBeUndefined();
    expect(uiPkg.dependencies?.['zod']).toBeUndefined();
    expect(uiPkg.peerDependencies?.['react']).toBe('^18.3.0 || ^19.0.0');
    expect(uiPkg.peerDependencies?.['react-dom']).toBe('^18.3.0 || ^19.0.0');
  });
});
