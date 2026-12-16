import fs from 'node:fs';
import path from 'node:path';
import { BoundGuardConfigSchema, type BoundGuardConfig } from '@boundui/contracts/schemas';
import { DEFAULT_CONFIG_FILE } from './limits.js';

export interface WorkspaceConfig {
  /** Absolute, symlink resolved workspace root. */
  readonly workspaceRoot: string;
  readonly config: BoundGuardConfig;
}

/**
 * Resolves `targetPath` against the workspace root and rejects anything that lands
 * outside it, including `..` traversal, absolute paths elsewhere, other drives, and
 * symlinks or junctions whose real location escapes the root. The nearest existing
 * ancestor is realpath resolved, so a linked directory is caught even before the
 * target file exists. A dangling link counts as outside: its target is unknown, and
 * it could start pointing anywhere once that target is created.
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

function resolveWorkspaceRoot(workspaceRoot: string): string {
  const root = realpathOfNearestExisting(path.resolve(workspaceRoot));
  if (root === undefined) throw new Error('The workspace root is a link whose target is missing.');
  return root;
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
 * Real path of `target`, resolving the nearest ancestor that exists and appending the
 * missing tail. `lstat` sees a link even when its target is gone (where `existsSync`
 * reports false), so a dangling link on the path returns undefined instead of being
 * mistaken for a missing directory inside the root.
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

/**
 * Loads `bound-guard.config.json` as data only. Config files are never imported or
 * executed, so a workspace cannot run code inside the server by shipping a config.
 */
export function loadWorkspaceConfig(
  workspaceRoot: string,
  configRelPath = DEFAULT_CONFIG_FILE,
): WorkspaceConfig {
  const root = resolveWorkspaceRoot(workspaceRoot);
  const configPath = resolveConfinedPath(root, configRelPath);
  if (path.extname(configPath).toLowerCase() !== '.json') {
    throw new Error('The workspace config must be a .json file.');
  }
  const data = readJsonFile(configPath, configRelPath);
  const parsed = BoundGuardConfigSchema.safeParse(data);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid ${configRelPath}: ${issues}`);
  }
  // Fail fast at startup if either manifest path points outside the workspace.
  resolveConfinedPath(root, parsed.data.tokensManifest);
  resolveConfinedPath(root, parsed.data.contractsManifest);
  return { workspaceRoot: root, config: parsed.data };
}

/** Reads a workspace file through the confinement check on every call. */
export function readWorkspaceJson(workspace: WorkspaceConfig, relPath: string): unknown {
  return readJsonFile(resolveConfinedPath(workspace.workspaceRoot, relPath), relPath);
}

function readJsonFile(absolutePath: string, label: string): unknown {
  let text: string;
  try {
    text = fs.readFileSync(absolutePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`${label} was not found; build the workspace packages first.`, {
        cause: error,
      });
    }
    throw error;
  }
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`${label} is not valid JSON.`, { cause: error });
  }
}
