#!/usr/bin/env node
import path from 'node:path';
import process from 'node:process';

interface ParsedArgs {
  readonly packageBuild: boolean;
  readonly outDir?: string | undefined;
  readonly sourcesDir?: string | undefined;
  readonly overridesFile?: string | undefined;
  readonly themeFile?: string | undefined;
  readonly motionFile?: string | undefined;
  readonly configFile?: string | undefined;
  readonly updateConfig: boolean;
}

function readFlagValue(argv: readonly string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`Missing value after ${flag}.`);
  }
  return value;
}

function parseArgs(argv: readonly string[]): ParsedArgs {
  let packageBuild = false;
  let outDir: string | undefined;
  let sourcesDir: string | undefined;
  let overridesFile: string | undefined;
  let themeFile: string | undefined;
  let motionFile: string | undefined;
  let configFile: string | undefined;
  let updateConfig = true;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === '--package-build') {
      packageBuild = true;
    } else if (arg === '--out') {
      outDir = readFlagValue(argv, i, arg);
      i += 1;
    } else if (arg === '--sources') {
      sourcesDir = readFlagValue(argv, i, arg);
      i += 1;
    } else if (arg === '--overrides') {
      overridesFile = readFlagValue(argv, i, arg);
      i += 1;
    } else if (arg === '--theme') {
      themeFile = readFlagValue(argv, i, arg);
      i += 1;
    } else if (arg === '--motion') {
      motionFile = readFlagValue(argv, i, arg);
      i += 1;
    } else if (arg === '--config') {
      configFile = readFlagValue(argv, i, arg);
      i += 1;
    } else if (arg === '--no-config-update') {
      updateConfig = false;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        [
          'Usage: bound-tokens [options]',
          '',
          'Options:',
          '  --theme <file>        Path to bound.theme.json exported from /create/ (6-axis theme recipe)',
          '  --motion <file>       Path to motion.tokens.json exported from /motion/ (layers over --theme)',
          '  --out <dir>           Output directory for tokens.css, tokens.tailwind.css, and manifests',
          '  --sources <dir>       Custom DTCG source directory (defaults to @boundui/tokens bundled sources)',
          '  --overrides <file>    JSON file with per-source DTCG override trees',
          '  --config <file>       Path to bound-guard.config.json to update protectedTokenGlobs and tokensManifest',
          '  --no-config-update    Do not update bound-guard.config.json',
          '  --package-build       Internal build mode for @boundui/tokens dist/',
        ].join('\n'),
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return {
    packageBuild,
    outDir,
    sourcesDir,
    overridesFile,
    themeFile,
    motionFile,
    configFile,
    updateConfig,
  };
}

async function loadBuildModule(): Promise<typeof import('./build/index.js')> {
  try {
    return await import('./build/index.js');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ERR_MODULE_NOT_FOUND') {
      throw new Error(
        'bound-tokens requires optional build peers "style-dictionary" and "colorjs.io". Install them as devDependencies, or run "npx @boundui/cli tokens build".',
        { cause: error },
      );
    }
    throw error;
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const { buildTokens, runConsumerTokensBuild } = await loadBuildModule();

  if (args.packageBuild) {
    const pkgDir = path.resolve(import.meta.dirname, '..');
    const result = await buildTokens({
      sourcesDir: path.join(pkgDir, 'src'),
      outDir: path.join(pkgDir, 'dist'),
      emitMotionRuntimeFiles: true,
      copyBaseSources: true,
    });
    console.log(
      `Built @boundui/tokens: ${result.manifest.tokens.length} tokens, ${result.manifest.contrastPairs.length} contrast pairs across 4 themes, ${result.motionProofResult.proofs.length} motion proofs, all passing.`,
    );
    return;
  }

  const cwd = process.cwd();
  const result = await runConsumerTokensBuild({
    cwd,
    outDir: args.outDir,
    sourcesDir: args.sourcesDir,
    overridesFile: args.overridesFile,
    themeFile: args.themeFile,
    motionFile: args.motionFile,
    configFile: args.configFile,
    updateConfig: args.updateConfig,
  });

  const densityNote =
    result.defaultDensity === 'compact'
      ? ' Default density set to compact (override with data-density="comfortable").'
      : '';
  console.log(
    `Built tokens in ${path.relative(cwd, result.outDir) || '.'}: ${result.manifest.tokens.length} tokens, ${result.manifest.contrastPairs.length} contrast pairs, ${result.motionProofResult.proofs.length} motion proofs, all passing.${densityNote}${result.updatedConfig ? ' Updated bound-guard.config.json (protectedTokenGlobs and tokensManifest).' : ''}`,
  );
  if (result.configNote) console.warn(result.configNote);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
});
