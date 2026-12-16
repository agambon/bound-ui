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
  readonly motionFile?: string | undefined;
  readonly configFile?: string | undefined;
  readonly updateConfig?: boolean | undefined;
}

export interface RunConsumerTokensBuildResult extends BuildTokensResult {
  readonly updatedConfig: boolean;
  readonly configNote?: string | undefined;
  readonly defaultDensity: DensityMode;
}

/**
 * Updates `protectedTokenGlobs` and `tokensManifest` in `bound-guard.config.json` when
 * `outDir` sits inside the config directory. Returns whether the config changed plus an
 * optional skip note.
 */
export function registerProtectedOutputGlob(
  cwd: string,
  outDir: string,
  configPath: string,
): { readonly updated: boolean; readonly note?: string | undefined } {
  if (!fs.existsSync(configPath)) return { updated: false };
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
    tokensManifest?: string;
    protectedTokenGlobs?: string[];
  };
  if (!Array.isArray(raw.protectedTokenGlobs)) return { updated: false };
  const configDir = path.dirname(path.resolve(cwd, configPath));
  const relDir = path.relative(configDir, outDir).replace(/\\/g, '/').replace(/\/+$/, '');
  if (relDir.startsWith('..') || path.isAbsolute(relDir)) {
    return {
      updated: false,
      note: `Skipped updating bound-guard.config.json because output directory "${outDir}" is outside "${configDir}".`,
    };
  }
  const glob = relDir.length > 0 ? `${relDir}/tokens*.css` : 'tokens*.css';
  const manifestRel =
    relDir.length > 0 ? `./${relDir}/tokens.manifest.json` : './tokens.manifest.json';
  let updated = false;
  if (!raw.protectedTokenGlobs.includes(glob)) {
    raw.protectedTokenGlobs = [...raw.protectedTokenGlobs, glob];
    updated = true;
  }
  if (typeof raw.tokensManifest === 'string' && raw.tokensManifest !== manifestRel) {
    raw.tokensManifest = manifestRel;
    updated = true;
  }
  if (!updated) return { updated: false };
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

  if (options.themeFile && options.overridesFile) {
    throw new Error(
      'Cannot combine --theme and --overrides in one build; use --theme with --motion, or pass a single --overrides file.',
    );
  }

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

  if (options.motionFile) {
    const rawMotion = JSON.parse(
      fs.readFileSync(path.resolve(cwd, options.motionFile), 'utf8'),
    ) as unknown;
    if (
      typeof rawMotion !== 'object' ||
      rawMotion === null ||
      Array.isArray(rawMotion) ||
      (!('duration' in rawMotion) && !('ease' in rawMotion) && !('motion' in rawMotion))
    ) {
      throw new Error(
        `Invalid --motion file "${options.motionFile}": expected a W3C DTCG motion.tokens.json object containing duration, ease, or motion groups.`,
      );
    }
    overrides = {
      ...(overrides ?? {}),
      motion: rawMotion as NonNullable<TokenSourceOverrides['motion']>,
    };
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
