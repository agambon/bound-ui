import fs from 'node:fs';
import path from 'node:path';
import type { DensityMode } from '../index.js';
import { compileThemeRecipe, parseThemeJsonFile } from '../theme-recipe.js';
import { buildTokens, type BuildTokensResult, type TokenSourceOverrides } from './build-tokens.js';

export interface RunConsumerTokensBuildOptions {
  readonly cwd: string;
  readonly outDir?: string | undefined;
  readonly sourcesDir?: string | undefined;
  readonly overridesFile?: string | undefined;
  readonly themeFile?: string | undefined;
  readonly configFile?: string | undefined;
  readonly updateConfig?: boolean | undefined;
}

export interface RunConsumerTokensBuildResult extends BuildTokensResult {
  readonly updatedConfig: boolean;
  readonly configNote?: string | undefined;
  readonly defaultDensity: DensityMode;
}

/**
 * Registers generated token CSS under `protectedTokenGlobs` in `bound-guard.config.json` when
 * `outDir` sits inside `cwd`. Returns whether the config changed plus an optional skip note.
 */
export function registerProtectedOutputGlob(
  cwd: string,
  outDir: string,
  configPath: string,
): { readonly updated: boolean; readonly note?: string | undefined } {
  if (!fs.existsSync(configPath)) return { updated: false };
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
    protectedTokenGlobs?: string[];
  };
  if (!Array.isArray(raw.protectedTokenGlobs)) return { updated: false };
  const relDir = path.relative(cwd, outDir).replace(/\\/g, '/').replace(/\/+$/, '');
  if (relDir.startsWith('..') || path.isAbsolute(relDir)) {
    return {
      updated: false,
      note: `Skipped registering protectedTokenGlobs because output directory "${outDir}" is outside "${cwd}".`,
    };
  }
  const glob = relDir.length > 0 ? `${relDir}/tokens*.css` : 'tokens*.css';
  if (raw.protectedTokenGlobs.includes(glob)) return { updated: false };
  raw.protectedTokenGlobs = [...raw.protectedTokenGlobs, glob];
  fs.writeFileSync(configPath, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');
  return { updated: true };
}

/** Runs consumer token builds with full WCAG/APCA contrast and motion proof verification. */
export async function runConsumerTokensBuild(
  options: RunConsumerTokensBuildOptions,
): Promise<RunConsumerTokensBuildResult> {
  const cwd = path.resolve(options.cwd);
  const outDir = path.resolve(cwd, options.outDir ?? 'src/styles/bound-tokens');
  let overrides: TokenSourceOverrides | undefined;
  let defaultDensity: DensityMode = 'comfortable';

  if (options.themeFile) {
    const recipe = parseThemeJsonFile(
      JSON.parse(fs.readFileSync(path.resolve(cwd, options.themeFile), 'utf8')),
    );
    overrides = compileThemeRecipe(recipe).tokenOverrides;
    defaultDensity = recipe.density;
  } else if (options.overridesFile) {
    overrides = JSON.parse(
      fs.readFileSync(path.resolve(cwd, options.overridesFile), 'utf8'),
    ) as TokenSourceOverrides;
  }

  const result = await buildTokens({
    sourcesDir: options.sourcesDir ? path.resolve(cwd, options.sourcesDir) : undefined,
    outDir,
    overrides,
    defaultDensity,
  });

  const configPath = path.resolve(cwd, options.configFile ?? 'bound-guard.config.json');
  const registration =
    options.updateConfig === false
      ? { updated: false }
      : registerProtectedOutputGlob(cwd, outDir, configPath);

  return {
    ...result,
    updatedConfig: registration.updated,
    ...(registration.note ? { configNote: registration.note } : {}),
    defaultDensity,
  };
}
