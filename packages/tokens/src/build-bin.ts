#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { buildTokens, type TokenSourceOverrides } from './build/build-tokens.js';
import { compileThemeRecipe, parseThemeJsonFile } from './theme-recipe.js';

interface ParsedArgs {
  readonly packageBuild: boolean;
  readonly outDir: string;
  readonly sourcesDir?: string | undefined;
  readonly overridesFile?: string | undefined;
  readonly themeFile?: string | undefined;
  readonly configFile?: string | undefined;
  readonly updateConfig: boolean;
}

function parseArgs(argv: readonly string[]): ParsedArgs {
  let packageBuild = false;
  let outDir = '';
  let sourcesDir: string | undefined;
  let overridesFile: string | undefined;
  let themeFile: string | undefined;
  let configFile: string | undefined;
  let updateConfig = true;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--package-build') {
      packageBuild = true;
    } else if (arg === '--out' && argv[i + 1]) {
      outDir = argv[++i] ?? '';
    } else if (arg === '--sources' && argv[i + 1]) {
      sourcesDir = argv[++i];
    } else if (arg === '--overrides' && argv[i + 1]) {
      overridesFile = argv[++i];
    } else if (arg === '--theme' && argv[i + 1]) {
      themeFile = argv[++i];
    } else if (arg === '--config' && argv[i + 1]) {
      configFile = argv[++i];
    } else if (arg === '--no-config-update') {
      updateConfig = false;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        [
          'Usage: bound-tokens [options]',
          '',
          'Options:',
          '  --out <dir>           Output directory for tokens.css, tokens.tailwind.css, and manifests',
          '  --sources <dir>       Custom DTCG source directory (defaults to @boundui/tokens bundled sources)',
          '  --overrides <file>    JSON file with per-source DTCG override trees',
          '  --config <file>       Path to bound-guard.config.json to register generated CSS in protectedTokenGlobs',
          '  --no-config-update    Do not update bound-guard.config.json protectedTokenGlobs',
          '  --package-build       Internal build mode for @boundui/tokens dist/',
        ].join('\n'),
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }

  return { packageBuild, outDir, sourcesDir, overridesFile, themeFile, configFile, updateConfig };
}

function registerProtectedOutputGlob(cwd: string, outDir: string, configPath: string): boolean {
  if (!fs.existsSync(configPath)) return false;
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
    protectedTokenGlobs?: string[];
  };
  if (!Array.isArray(raw.protectedTokenGlobs)) return false;
  const relDir = path.relative(cwd, outDir).replace(/\\/g, '/').replace(/\/+$/, '');
  if (relDir.startsWith('..') || path.isAbsolute(relDir)) return false;
  const glob = relDir.length > 0 ? `${relDir}/tokens*.css` : 'tokens*.css';
  if (raw.protectedTokenGlobs.includes(glob)) return false;
  raw.protectedTokenGlobs = [...raw.protectedTokenGlobs, glob];
  fs.writeFileSync(configPath, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');
  return true;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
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
  const outDir = path.resolve(cwd, args.outDir || 'src/styles/bound-tokens');
  let overrides: TokenSourceOverrides | undefined;
  if (args.themeFile) {
    const parsedTheme = parseThemeJsonFile(
      JSON.parse(fs.readFileSync(path.resolve(cwd, args.themeFile), 'utf8')),
    );
    overrides = compileThemeRecipe(parsedTheme).tokenOverrides;
  } else if (args.overridesFile) {
    overrides = JSON.parse(
      fs.readFileSync(path.resolve(cwd, args.overridesFile), 'utf8'),
    ) as TokenSourceOverrides;
  }

  const result = await buildTokens({
    sourcesDir: args.sourcesDir ? path.resolve(cwd, args.sourcesDir) : undefined,
    outDir,
    overrides,
  });

  let updatedConfig = false;
  if (args.updateConfig) {
    const configPath = path.resolve(cwd, args.configFile ?? 'bound-guard.config.json');
    updatedConfig = registerProtectedOutputGlob(cwd, outDir, configPath);
  }

  console.log(
    `Built tokens in ${path.relative(cwd, outDir) || '.'}: ${result.manifest.tokens.length} tokens, ${result.manifest.contrastPairs.length} contrast pairs, ${result.motionProofResult.proofs.length} motion proofs, all passing.${updatedConfig ? ' Registered output glob in bound-guard.config.json.' : ''}`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
