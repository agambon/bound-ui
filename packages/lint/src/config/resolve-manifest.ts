import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { GOVERNED_PACKAGE_SCOPE } from '@boundui/contracts/literals';
import {
  LocalComponentContractSchema,
  type BoundGuardConfig,
  type LocalComponentContract,
} from '@boundui/contracts/schemas';

const ALLOWLISTED_PACKAGE_SPECIFIER_RE = new RegExp(
  `^${GOVERNED_PACKAGE_SCOPE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/(?:tokens|contracts)(?:/[a-z0-9._-]+)*$`,
);

export interface ResolvedManifestLocation {
  readonly absolutePath: string;
  readonly label: string;
  readonly isPackageSpecifier: boolean;
}

/** True when `specifier` targets an allowlisted `@boundui/tokens` or `@boundui/contracts` export. */
export function isAllowlistedManifestSpecifier(specifier: string): boolean {
  return ALLOWLISTED_PACKAGE_SPECIFIER_RE.test(specifier);
}

function outsideError(label: string): Error {
  return new Error(`Path "${label}" resolves outside the workspace root.`);
}

function assertInside(root: string, candidate: string, label: string): void {
  const relative = path.relative(root, candidate);
  const escapes =
    relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
  if (escapes) throw outsideError(label);
}

/**
 * Real path of `target`, resolving the nearest ancestor that exists and appending the missing tail.
 * `lstat` detects dangling links even when `existsSync` is false, returning undefined instead of
 * treating a broken link as a missing directory inside the root.
 */
function realpathOfNearestExisting(target: string): string | undefined {
  const missing: string[] = [];
  let current = target;
  for (;;) {
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat) {
      if (stat.isSymbolicLink() && !fs.existsSync(current)) return undefined;
      return path.join(fs.realpathSync(current), ...missing);
    }
    const parent = path.dirname(current);
    if (parent === current) return target;
    missing.unshift(path.basename(current));
    current = parent;
  }
}

/** Resolves and realpath-normalizes a workspace root directory. */
export function resolveWorkspaceRoot(workspaceRoot: string): string {
  const root = realpathOfNearestExisting(path.resolve(workspaceRoot));
  if (root === undefined) throw new Error('The workspace root is a link whose target is missing.');
  return root;
}

/**
 * Resolves `targetPath` inside `workspaceRoot`, rejecting `..` traversal, other drives,
 * and symlinks or junctions whose real location escapes the workspace root.
 */
export function resolveConfinedPath(workspaceRoot: string, targetPath: string): string {
  const root = resolveWorkspaceRoot(workspaceRoot);
  const resolved = path.resolve(root, targetPath);
  assertInside(root, resolved, targetPath);
  const real = realpathOfNearestExisting(resolved);
  if (real === undefined) throw outsideError(targetPath);
  assertInside(root, real, targetPath);
  return real;
}

/**
 * Resolves a manifest path from `bound-guard.config.json`.
 * Allowlisted `@boundui/*` package specifiers resolve through Node's `createRequire` anchored at the
 * workspace root (working cleanly under pnpm symlinks and hoisted npm workspaces). All other values
 * are treated as workspace-confined relative paths.
 */
export function resolveManifestPath(
  workspaceRoot: string,
  targetOrSpecifier: string,
): ResolvedManifestLocation {
  const root = resolveWorkspaceRoot(workspaceRoot);
  if (isAllowlistedManifestSpecifier(targetOrSpecifier)) {
    const anchors = [path.join(root, 'package.json'), import.meta.url];
    for (const anchor of anchors) {
      try {
        const req = createRequire(anchor);
        const absolutePath = req.resolve(targetOrSpecifier);
        return { absolutePath, label: targetOrSpecifier, isPackageSpecifier: true };
      } catch {
        // Try next resolution anchor.
      }
    }
    throw new Error(
      `Could not resolve package manifest "${targetOrSpecifier}" from ${root}. Install the package first.`,
    );
  }
  const absolutePath = resolveConfinedPath(root, targetOrSpecifier);
  const relative = path.relative(root, absolutePath).replace(/\\/g, '/');
  return { absolutePath, label: relative || targetOrSpecifier, isPackageSpecifier: false };
}

function walkContractFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkContractFiles(full, out);
    else if (entry.isFile() && entry.name.endsWith('.contract.json')) out.push(full);
  }
  return out;
}

/**
 * Discovers and validates consumer-authored `*.contract.json` files inside `localContractsDir`
 * (or `localComponentsDir` when `localContractsDir` is omitted), confined strictly to the workspace.
 */
export function loadLocalComponentContracts(
  workspaceRoot: string,
  config: Pick<BoundGuardConfig, 'localComponentsDir' | 'localContractsDir'>,
): readonly LocalComponentContract[] {
  const relDir = config.localContractsDir ?? config.localComponentsDir;
  if (!relDir) return [];
  const root = resolveWorkspaceRoot(workspaceRoot);
  const contractsDir = resolveConfinedPath(root, relDir);
  if (!fs.existsSync(contractsDir)) return [];

  const contracts: LocalComponentContract[] = [];
  const seenIds = new Set<string>();
  for (const file of walkContractFiles(contractsDir)) {
    const confined = resolveConfinedPath(root, file);
    const label = path.relative(root, confined).replace(/\\/g, '/');
    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(confined, 'utf8').replace(/^\uFEFF/, ''));
    } catch (error) {
      throw new Error(`Invalid JSON in local contract ${label}.`, { cause: error });
    }
    const parsed = LocalComponentContractSchema.safeParse(raw);
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
        .join('; ');
      throw new Error(`Invalid local contract ${label}: ${issues}`);
    }
    if (seenIds.has(parsed.data.id)) {
      throw new Error(`Duplicate local component contract id "${parsed.data.id}" in ${label}.`);
    }
    seenIds.add(parsed.data.id);
    contracts.push(parsed.data);
  }
  return contracts;
}

/** Builds componentMap override entries from local contracts that declare a `replaces` target. */
export function componentMapOverridesFromContracts(
  contracts: readonly LocalComponentContract[],
): Record<string, { readonly component: string; readonly importPath: string }> {
  const overrides: Record<string, { readonly component: string; readonly importPath: string }> = {};
  for (const contract of contracts) {
    if (!contract.replaces) continue;
    const replacement = { component: contract.displayName, importPath: contract.importPath };
    if (contract.replaces.inputTypes && contract.replaces.element === 'input') {
      for (const inputType of contract.replaces.inputTypes) {
        overrides[`input[type="${inputType.toLowerCase()}"]`] = replacement;
      }
    } else {
      overrides[contract.replaces.element] = replacement;
    }
  }
  return overrides;
}
