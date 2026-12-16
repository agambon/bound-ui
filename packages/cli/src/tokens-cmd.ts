import fs from 'node:fs';
import path from 'node:path';
import { buildTokens, type TokenSourceOverrides } from '@boundui/tokens/build';
import { compileThemeRecipe, parseThemeJsonFile } from '@boundui/tokens/theme-recipe';

export interface RunTokensBuildOptions {
  readonly cwd: string;
  readonly outDir?: string | undefined;
  readonly sourcesDir?: string | undefined;
  readonly overridesFile?: string | undefined;
  readonly themeFile?: string | undefined;
  readonly configFile?: string | undefined;
  readonly updateConfig?: boolean | undefined;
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

/** Runs consumer token builds with full WCAG/APCA contrast and motion proof verification. */
export async function runTokensBuild(options: RunTokensBuildOptions) {
  const cwd = path.resolve(options.cwd);
  const outDir = path.resolve(cwd, options.outDir ?? 'src/styles/bound-tokens');
  let overrides: TokenSourceOverrides | undefined;
  if (options.themeFile) {
    const recipe = parseThemeJsonFile(
      JSON.parse(fs.readFileSync(path.resolve(cwd, options.themeFile), 'utf8')),
    );
    overrides = compileThemeRecipe(recipe).tokenOverrides;
  } else if (options.overridesFile) {
    overrides = JSON.parse(
      fs.readFileSync(path.resolve(cwd, options.overridesFile), 'utf8'),
    ) as TokenSourceOverrides;
  }

  const result = await buildTokens({
    sourcesDir: options.sourcesDir ? path.resolve(cwd, options.sourcesDir) : undefined,
    outDir,
    overrides,
  });

  const configPath = path.resolve(cwd, options.configFile ?? 'bound-guard.config.json');
  const updatedConfig =
    options.updateConfig === false ? false : registerProtectedOutputGlob(cwd, outDir, configPath);

  return { ...result, updatedConfig };
}
