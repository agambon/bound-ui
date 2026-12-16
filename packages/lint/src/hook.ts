import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';

export interface HookRunOptions {
  /** Working directory used to resolve project ESLint, Stylelint, and config files. */
  readonly cwd?: string | undefined;
  /** Optional explicit ESLint config file path relative to `cwd`. */
  readonly eslintConfig?: string | undefined;
  /** Optional binary resolver override (primarily for tests). */
  readonly resolveBin?: ((packageName: string, binKey: string, cwd: string) => string) | undefined;
}

export interface HookRunResult {
  /** 0 when clean or inapplicable; 2 when lint errors remain or the linter cannot run. */
  readonly exitCode: 0 | 2;
  /** Diagnostic text intended for stderr so Claude Code PostToolUse feeds it back to the agent. */
  readonly stderr: string;
}

const SCRIPT_EXTENSIONS = new Set(['.ts', '.tsx', '.astro', '.mts', '.cts', '.js', '.mjs', '.jsx']);
const CSS_EXTENSIONS = new Set(['.css']);
const AGENT_ESLINT_CONFIG = 'eslint.agent.config.mjs';
const ESLINT_CONFIG_CANDIDATES = [
  AGENT_ESLINT_CONFIG,
  'eslint.config.mjs',
  'eslint.config.js',
  'eslint.config.cjs',
  'eslint.config.ts',
];
const STYLELINT_CONFIG_CANDIDATES = [
  'stylelint.config.mjs',
  'stylelint.config.js',
  'stylelint.config.cjs',
  '.stylelintrc.json',
];
const GUARD_CONFIG_NAME = 'bound-guard.config.json';

function resolvePackageBin(packageName: string, binKey: string, cwd: string): string {
  const anchors = [path.join(cwd, 'package.json'), import.meta.url];
  for (const anchor of anchors) {
    try {
      const req = createRequire(anchor);
      const pkgJsonPath = req.resolve(`${packageName}/package.json`);
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8')) as {
        readonly bin?: string | Readonly<Record<string, string>>;
      };
      const rel = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.[binKey];
      if (rel) return path.resolve(path.dirname(pkgJsonPath), rel);
    } catch {
      // Try next resolution anchor.
    }
  }
  throw new Error(
    `Could not resolve local "${packageName}" binary from ${cwd}. Install ${packageName} in the project first.`,
  );
}

function extractFilePath(rawPayload: string): string | undefined {
  const trimmed = rawPayload.trim();
  if (trimmed.length === 0) return undefined;
  const parsed = JSON.parse(trimmed) as {
    readonly tool_input?: { readonly file_path?: unknown } | undefined;
    readonly file_path?: unknown;
  };
  const candidate = parsed.tool_input?.file_path ?? parsed.file_path;
  return typeof candidate === 'string' && candidate.trim().length > 0 ? candidate : undefined;
}

/**
 * Runs local ESLint or Stylelint with `--fix` on a file edited by an AI coding agent.
 * Uses `process.execPath` with resolved JS binaries instead of `npx` so Windows and Linux behave
 * identically without cmd-shim ENOENT failures, and returns exit code 2 with stderr output when
 * unfixed errors remain (the Claude Code PostToolUse feedback contract).
 */
export function runPostEditHook(rawPayload: string, options: HookRunOptions = {}): HookRunResult {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  let filePath: string | undefined;
  try {
    filePath = extractFilePath(rawPayload);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { exitCode: 2, stderr: `bound-hook could not parse stdin JSON: ${message}\n` };
  }
  if (!filePath) return { exitCode: 0, stderr: '' };

  const resolvedFile = path.isAbsolute(filePath) ? filePath : path.resolve(cwd, filePath);
  if (!fs.existsSync(resolvedFile)) return { exitCode: 0, stderr: '' };

  if (path.basename(resolvedFile) === GUARD_CONFIG_NAME) {
    return {
      exitCode: 2,
      stderr:
        'bound-guard.config.json was modified; human review is required before changing governance rules, protectedTokenGlobs, or localComponentsDir.\n',
    };
  }

  const ext = path.extname(resolvedFile).toLowerCase();
  const resolveBin = options.resolveBin ?? resolvePackageBin;
  let binPath: string;
  let args: string[];
  try {
    if (SCRIPT_EXTENSIONS.has(ext)) {
      const explicitConfig = options.eslintConfig;
      const hasEslintConfig =
        Boolean(explicitConfig) ||
        ESLINT_CONFIG_CANDIDATES.some((name) => fs.existsSync(path.join(cwd, name)));
      try {
        binPath = resolveBin('eslint', 'eslint', cwd);
      } catch (error) {
        if (!hasEslintConfig) {
          return {
            exitCode: 0,
            stderr:
              'bound-hook: eslint not installed and no eslint.config.* found; skipping script lint.\n',
          };
        }
        throw error;
      }
      const defaultAgentConfig = path.join(cwd, AGENT_ESLINT_CONFIG);
      const configArgs = explicitConfig
        ? ['--config', explicitConfig]
        : fs.existsSync(defaultAgentConfig)
          ? ['--config', defaultAgentConfig]
          : [];
      args = [...configArgs, '--fix', resolvedFile];
    } else if (CSS_EXTENSIONS.has(ext)) {
      const foundConfig = STYLELINT_CONFIG_CANDIDATES.map((name) => path.join(cwd, name)).find(
        (candidate) => fs.existsSync(candidate),
      );
      try {
        binPath = resolveBin('stylelint', 'stylelint', cwd);
      } catch (error) {
        if (!foundConfig) {
          return {
            exitCode: 0,
            stderr:
              'bound-hook: stylelint not installed and no stylelint config found; skipping CSS lint.\n',
          };
        }
        throw error;
      }
      // Stylelint treats CLI file arguments as globs, which require forward slashes on Windows.
      const stylelintTarget = resolvedFile.replace(/\\/g, '/');
      args = foundConfig
        ? ['--config', foundConfig, '--fix', stylelintTarget]
        : ['--fix', stylelintTarget];
    } else {
      return { exitCode: 0, stderr: '' };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { exitCode: 2, stderr: `${message}\n` };
  }

  const run = spawnSync(process.execPath, [binPath, ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (run.error || run.status === null) {
    const reason = run.error ? run.error.message : `terminated by signal ${String(run.signal)}`;
    return { exitCode: 2, stderr: `bound-hook failed to execute ${binPath}: ${reason}\n` };
  }
  if (run.status === 0) return { exitCode: 0, stderr: '' };

  const combined = [run.stdout, run.stderr].filter((part) => part.trim().length > 0).join('\n');
  const message =
    combined.length > 0
      ? `${combined.trimEnd()}\n`
      : `Lint check failed with exit code ${run.status} on ${filePath}.\n`;
  return { exitCode: 2, stderr: message };
}
