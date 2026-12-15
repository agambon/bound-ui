import { parseArgs } from 'node:util';
import { DEFAULT_CONFIG_FILE } from './limits.js';

export const BOUND_MCP_USAGE = [
  'Usage: bound-mcp [--root <workspace directory>]',
  '',
  'Serves the Bound UI MCP tools over stdio.',
  '',
  'Options:',
  `  --root <dir>   Workspace containing ${DEFAULT_CONFIG_FILE} (default: current directory)`,
  '  -h, --help     Print this help and exit',
  '  --version      Print the version and exit',
].join('\n');

export type CliArgs =
  | { readonly action: 'serve'; readonly workspaceRoot: string }
  | { readonly action: 'help' }
  | { readonly action: 'version' }
  | { readonly action: 'usage-error'; readonly error: string };

/**
 * Parses `bound-mcp` arguments strictly. Unknown flags (a typo such as `--rooot`),
 * positionals, and an empty or missing `--root` value are usage errors rather than a
 * silent fallback to `cwd`, so a broken client config never serves the wrong directory.
 */
export function parseCliArgs(argv: readonly string[], cwd: string): CliArgs {
  let values: ReturnType<typeof parseFlags>;
  try {
    values = parseFlags(argv);
  } catch (error) {
    if (isParseArgsError(error)) return { action: 'usage-error', error: error.message };
    throw error;
  }
  if (values.help) return { action: 'help' };
  if (values.version) return { action: 'version' };
  if (values.root === undefined) return { action: 'serve', workspaceRoot: cwd };
  if (values.root.trim() === '') {
    return { action: 'usage-error', error: '--root needs a workspace directory.' };
  }
  return { action: 'serve', workspaceRoot: values.root };
}

function parseFlags(argv: readonly string[]) {
  return parseArgs({
    args: [...argv],
    strict: true,
    allowPositionals: false,
    options: {
      root: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean' },
    },
  }).values;
}

function isParseArgsError(error: unknown): error is TypeError {
  return (
    error instanceof TypeError &&
    'code' in error &&
    typeof error.code === 'string' &&
    error.code.startsWith('ERR_PARSE_ARGS_')
  );
}
