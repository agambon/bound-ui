#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { runPostEditHook } from '@boundui/lint/hook';
import { initViteProject } from './init.js';
import { scaffoldLocalComponent } from './scaffold.js';
import { runTokensBuild } from './tokens-cmd.js';

function readPackageVersion(): string {
  const pkgPath = path.resolve(import.meta.dirname, '../package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
  return pkg.version ?? '0.0.0';
}

function printHelp(): void {
  console.log(
    [
      'Usage: boundui <command> [options]',
      '',
      'Commands:',
      '  init [--write] [--force] [--local-dir <dir>]',
      '      Initialize a Vite project for Bound UI (previews planned changes by default; --write applies).',
      '  tokens build [--theme <bound.theme.json>] [--motion <motion.tokens.json>] [--out <dir>] [--sources <dir>] [--overrides <file>] [--config <file>] [--no-config-update]',
      '      Compile contrast- and motion-verified tokens.css, tokens.tailwind.css, and manifests.',
      '  scaffold <ComponentName> [--dir <dir>] [--base-ui <entry>] [--force]',
      '      Create a local governed component (.tsx, .module.css, .contract.json, .test.tsx).',
      '  hook',
      '      Run the cross-platform Claude Code PostToolUse lint hook reading JSON from stdin.',
      '',
      'Flags:',
      '  --help, -h       Show this help text',
      '  --version, -v    Show package version',
    ].join('\n'),
  );
}

function readFlagValue(argv: readonly string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`Missing value after ${flag}.`);
  }
  return value;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const [command, ...rest] = argv;

  if (!command || command === '--help' || command === '-h') {
    printHelp();
    return;
  }
  if (command === '--version' || command === '-v') {
    console.log(readPackageVersion());
    return;
  }

  if (command === 'init') {
    let write = false;
    let force = false;
    let localComponentsDir: string | undefined;
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i];
      if (arg === '--write') write = true;
      else if (arg === '--force') force = true;
      else if (arg === '--local-dir') {
        localComponentsDir = readFlagValue(rest, i, arg);
        i += 1;
      } else {
        throw new Error(`Unknown init option: ${arg}`);
      }
    }
    const result = initViteProject({ cwd: process.cwd(), write, force, localComponentsDir });
    console.log(result.summary);
    console.log('\n' + result.eslintSnippet);
    console.log('\n' + result.stylelintSnippet);
    return;
  }

  if (command === 'tokens') {
    const [sub, ...args] = rest;
    if (!sub) {
      throw new Error('Missing tokens subcommand. Expected "boundui tokens build".');
    }
    if (sub !== 'build') {
      throw new Error(`Unknown tokens subcommand "${sub}". Expected "boundui tokens build".`);
    }
    let outDir: string | undefined;
    let sourcesDir: string | undefined;
    let overridesFile: string | undefined;
    let themeFile: string | undefined;
    let motionFile: string | undefined;
    let configFile: string | undefined;
    let updateConfig = true;
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i];
      if (arg === '--out') {
        outDir = readFlagValue(args, i, arg);
        i += 1;
      } else if (arg === '--sources') {
        sourcesDir = readFlagValue(args, i, arg);
        i += 1;
      } else if (arg === '--overrides') {
        overridesFile = readFlagValue(args, i, arg);
        i += 1;
      } else if (arg === '--theme') {
        themeFile = readFlagValue(args, i, arg);
        i += 1;
      } else if (arg === '--motion') {
        motionFile = readFlagValue(args, i, arg);
        i += 1;
      } else if (arg === '--config') {
        configFile = readFlagValue(args, i, arg);
        i += 1;
      } else if (arg === '--no-config-update') {
        updateConfig = false;
      } else {
        throw new Error(`Unknown tokens build option: ${arg}`);
      }
    }
    const result = await runTokensBuild({
      cwd: process.cwd(),
      outDir,
      sourcesDir,
      overridesFile,
      themeFile,
      motionFile,
      configFile,
      updateConfig,
    });
    const densityNote =
      result.defaultDensity === 'compact'
        ? ' Default density set to compact (override with data-density="comfortable").'
        : '';
    console.log(
      `Built tokens in ${path.relative(process.cwd(), result.outDir) || '.'}: ${result.manifest.tokens.length} tokens, ${result.manifest.contrastPairs.length} contrast pairs, ${result.motionProofResult.proofs.length} motion proofs, all passing.${densityNote}${result.updatedConfig ? ' Updated bound-guard.config.json (protectedTokenGlobs and tokensManifest).' : ''}`,
    );
    if (result.configNote) console.warn(result.configNote);
    return;
  }

  if (command === 'scaffold') {
    const [name, ...args] = rest;
    if (!name || name.startsWith('-')) {
      throw new Error('Missing PascalCase component name: boundui scaffold <ComponentName>');
    }
    let localComponentsDir: string | undefined;
    let baseUiPrimitive: string | undefined;
    let force = false;
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i];
      if (arg === '--dir') {
        localComponentsDir = readFlagValue(args, i, arg);
        i += 1;
      } else if (arg === '--base-ui') {
        baseUiPrimitive = readFlagValue(args, i, arg);
        i += 1;
      } else if (arg === '--force') {
        force = true;
      } else {
        throw new Error(`Unknown scaffold option: ${arg}`);
      }
    }
    const result = scaffoldLocalComponent({
      cwd: process.cwd(),
      name,
      localComponentsDir,
      baseUiPrimitive,
      force,
    });
    console.log(
      `Scaffolded local governed component ${result.displayName} in ${result.directory}:`,
    );
    for (const file of result.files) console.log(`  - ${file}`);
    return;
  }

  if (command === 'hook') {
    const payload = fs.readFileSync(0, 'utf8');
    const result = runPostEditHook(payload, { cwd: process.cwd() });
    if (result.stderr.length > 0) process.stderr.write(result.stderr);
    process.exit(result.exitCode);
  }

  throw new Error(`Unknown command "${command}". Run "boundui --help" for usage.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
});
