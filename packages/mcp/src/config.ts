import fs from 'node:fs';
import path from 'node:path';
import { BoundGuardConfigSchema, type BoundGuardConfig } from '@boundui/contracts/schemas';
import {
  resolveConfinedPath,
  resolveManifestPath,
  resolveWorkspaceRoot,
} from '@boundui/lint/config';
import { DEFAULT_CONFIG_FILE } from './limits.js';

export { resolveConfinedPath, resolveManifestPath, resolveWorkspaceRoot };

export interface WorkspaceConfig {
  /** Absolute, symlink resolved workspace root. */
  readonly workspaceRoot: string;
  readonly config: BoundGuardConfig;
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
  // Fail fast at startup if either manifest target escapes the workspace or cannot resolve.
  resolveManifestPath(root, parsed.data.tokensManifest);
  resolveManifestPath(root, parsed.data.contractsManifest);
  if (parsed.data.localComponentsDir) {
    resolveConfinedPath(root, parsed.data.localComponentsDir);
  }
  if (parsed.data.localContractsDir) {
    resolveConfinedPath(root, parsed.data.localContractsDir);
  }
  return { workspaceRoot: root, config: parsed.data };
}

/** Reads a workspace manifest (package specifier or workspace-confined relative path). */
export function readWorkspaceJson(workspace: WorkspaceConfig, targetOrSpecifier: string): unknown {
  const location = resolveManifestPath(workspace.workspaceRoot, targetOrSpecifier);
  return readJsonFile(location.absolutePath, location.label);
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
