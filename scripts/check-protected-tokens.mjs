import { execFileSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

// Fails when the branch changes protected token sources without governance approval. Compares
// HEAD against an explicit base, or against its merge base with main, using --no-renames so a
// rename cannot move a protected file out of the check. Any git error fails closed.

const USAGE = 'Usage: node scripts/check-protected-tokens.mjs [--base <ref>]';
const DEFAULT_BRANCH = 'main';
const PROTECTED_PREFIX = 'packages/tokens/src/protected/';
const ROOT = path.resolve(import.meta.dirname, '..');

function fail(message, showUsage = false) {
  console.error(`Protected-token check failed: ${message}`);
  if (showUsage) console.error(USAGE);
  process.exit(1);
}

function git(args) {
  return execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function parseBase(argv) {
  if (argv.length === 0) return null;
  if (argv.length === 2 && argv[0] === '--base' && argv[1] && !argv[1].startsWith('-')) {
    return argv[1];
  }
  return fail(`unexpected arguments: ${argv.join(' ')}`, true);
}

function resolveBase(explicit) {
  if (explicit) {
    try {
      return git(['rev-parse', '--verify', '--quiet', `${explicit}^{commit}`]);
    } catch {
      return fail(`${explicit} is not a known commit, branch, or tag.`, true);
    }
  }
  try {
    return git(['merge-base', DEFAULT_BRANCH, 'HEAD']);
  } catch {
    return fail(`no merge base between ${DEFAULT_BRANCH} and HEAD. Pass --base <ref>.`, true);
  }
}

const base = resolveBase(parseBase(process.argv.slice(2)));
let output;
try {
  output = git(['diff', '--no-renames', '--name-status', `${base}...HEAD`]);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

const hits = [];
for (const line of output ? output.split(/\r?\n/) : []) {
  const [, ...pathParts] = line.split('\t');
  for (const rawPath of pathParts) {
    if (rawPath.replace(/\\/g, '/').toLowerCase().startsWith(PROTECTED_PREFIX)) hits.push(rawPath);
  }
}

if (hits.length > 0 && process.env.ALLOW_PROTECTED_TOKEN_EDIT !== '1') {
  console.error(
    'Protected token files were modified without explicit governance approval (ALLOW_PROTECTED_TOKEN_EDIT=1):',
  );
  for (const hit of hits) console.error(`  - ${hit}`);
  process.exit(1);
}

console.log(
  `Protected-token check passed against ${base.slice(0, 7)} (${hits.length} protected file(s) changed).`,
);
