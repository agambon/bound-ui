import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import StyleDictionary from 'style-dictionary';
import type { TransformedToken, TransformedTokens } from 'style-dictionary/types';
import { getReferences, usesReferences } from 'style-dictionary/utils';
import { BRAND_THEME_FILES } from '../brand-accent.js';
import {
  ALL_TOKEN_NAMES,
  PROTECTED_TOKEN_NAMES,
  SCOPED_TOKEN_NAMES,
  type DensityMode,
  type MotionMode,
  type ThemeMode,
  type TokenCategory,
  type TokenManifest,
  type TokenName,
  type TokenTier,
} from '../index.js';
import { proveMotionTokens, type MotionProofResult } from '../motion-proof.js';
import { dtcgValueToCss } from './dtcg-css.js';
import { emitTokenCss } from './emit-css.js';
import { buildDtcgExport, isObject, type JsonObject } from './emit-dtcg.js';
import { buildTokenManifest } from './emit-manifest.js';
import { emitMotionRuntime } from './emit-motion-runtime.js';
import { emitTailwindThemeCss } from './emit-tailwind.js';

const THEMES = [
  'light',
  'dark',
  'light-contrast',
  'dark-contrast',
] as const satisfies readonly ThemeMode[];

export const PROTECTED_SOURCE_FILES = {
  primitives: 'protected/primitives.tokens.json',
  light: `protected/${BRAND_THEME_FILES.light}`,
  dark: `protected/${BRAND_THEME_FILES.dark}`,
  'light-contrast': `protected/${BRAND_THEME_FILES['light-contrast']}`,
  'dark-contrast': `protected/${BRAND_THEME_FILES['dark-contrast']}`,
  density: 'protected/density.tokens.json',
  motion: 'protected/motion.tokens.json',
} as const;
export type ProtectedSourceKey = keyof typeof PROTECTED_SOURCE_FILES;

interface ScopedSourceSpec {
  readonly file: string;
  readonly category: TokenCategory;
}

const SCOPED_SOURCES: readonly ScopedSourceSpec[] = [
  { file: 'scoped/components.tokens.json', category: 'component' },
  { file: 'scoped/spacing-roles.tokens.json', category: 'spacing' },
  { file: 'scoped/typography.tokens.json', category: 'typography' },
];

const MODES_EXTENSION = 'bound.modes';
const TIER_EXTENSION = 'bound.tier';
const NAME_TRANSFORM = 'bound/name';
const VALUE_TRANSFORM = 'bound/dtcg-css';

const TOKEN_NAMES = new Set<string>(ALL_TOKEN_NAMES);
const isTokenName = (name: string): name is TokenName => TOKEN_NAMES.has(name);

let transformsRegistered = false;

interface EmittedToken {
  readonly name: TokenName;
  readonly path: string;
  readonly type: string;
  readonly description: string;
  readonly tier: TokenTier;
  readonly source: ProtectedSourceKey | 'scoped';
  readonly categoryOverride?: TokenCategory;
  /** Declaration value written to tokens.css. Scoped aliases stay as var() references. */
  readonly css: string;
  /** Fully resolved value used for color math. */
  readonly resolved: string;
}

/** Per-file deep partial DTCG override trees applied on top of the base token sources. */
export interface TokenSourceOverrides {
  readonly primitives?: JsonObject | undefined;
  readonly light?: JsonObject | undefined;
  readonly dark?: JsonObject | undefined;
  readonly 'light-contrast'?: JsonObject | undefined;
  readonly 'dark-contrast'?: JsonObject | undefined;
  readonly density?: JsonObject | undefined;
  readonly motion?: JsonObject | undefined;
  readonly 'scoped/components.tokens.json'?: JsonObject | undefined;
  readonly 'scoped/spacing-roles.tokens.json'?: JsonObject | undefined;
  readonly 'scoped/typography.tokens.json'?: JsonObject | undefined;
}

export interface BuildTokensOptions {
  /** Directory containing `protected/` and `scoped/` DTCG JSON sources. Defaults to the package sources. */
  readonly sourcesDir?: string | undefined;
  /** Output directory receiving generated CSS, manifest, DTCG, and optional runtime artifacts. */
  readonly outDir: string;
  /** Optional partial DTCG override trees merged onto base sources before running all proofs. */
  readonly overrides?: TokenSourceOverrides | undefined;
  /** Default density emitted on `:root` (defaults to `comfortable`). */
  readonly defaultDensity?: DensityMode | undefined;
  /** Emit `motion.js`, `motion.d.ts`, and `motion.source.json` alongside CSS and manifests. */
  readonly emitMotionRuntimeFiles?: boolean | undefined;
  /** Copy `protected/` and `scoped/` base DTCG JSON templates into `<outDir>/sources/` for consumers. */
  readonly copyBaseSources?: boolean | undefined;
}

export interface BuildTokensResult {
  readonly manifest: TokenManifest;
  readonly motionProofResult: MotionProofResult;
  readonly outDir: string;
  readonly files: readonly string[];
}

function modeValue(token: TransformedToken, mode: string): unknown {
  const modes: unknown = token.$extensions?.[MODES_EXTENSION];
  return typeof modes === 'object' && modes !== null && mode in modes
    ? (modes as Record<string, unknown>)[mode]
    : undefined;
}

function ensureTransformsRegistered(): void {
  if (transformsRegistered) return;
  transformsRegistered = true;

  StyleDictionary.registerTransform({
    name: NAME_TRANSFORM,
    type: 'name',
    transform: (token) => `bound-${token.path.join('-')}`,
  });

  StyleDictionary.registerTransform({
    name: VALUE_TRANSFORM,
    type: 'value',
    transform: (token, platform) => {
      let override: unknown;
      if (platform.density === 'compact') {
        override = modeValue(token, 'compact');
      } else if (platform.motion === 'reduced' || platform.motion === 'none') {
        override = modeValue(token, platform.motion);
        if (override === undefined) {
          throw new Error(
            `Motion token "${token.path.join('.')}" is missing $extensions["${MODES_EXTENSION}"].${String(platform.motion)}.`,
          );
        }
      }
      return dtcgValueToCss(String(token.$type), override ?? token.$value);
    },
  });
}

function deepMergeJson(target: JsonObject, patch: JsonObject): JsonObject {
  const out: JsonObject = { ...target };
  for (const [key, value] of Object.entries(patch)) {
    const prev = out[key];
    if (isObject(prev) && isObject(value)) {
      out[key] = deepMergeJson(prev, value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function copyJsonTree(fromDir: string, toDir: string): void {
  for (const sub of ['protected', 'scoped']) {
    const srcSub = path.join(fromDir, sub);
    const dstSub = path.join(toDir, sub);
    fs.mkdirSync(dstSub, { recursive: true });
    for (const ent of fs.readdirSync(srcSub, { withFileTypes: true })) {
      if (!ent.isFile() || !ent.name.endsWith('.json')) continue;
      fs.copyFileSync(path.join(srcSub, ent.name), path.join(dstSub, ent.name));
    }
  }
}

/** Resolves the bundled DTCG base sources shipped with `@boundui/tokens`. */
export function resolveBundledSourcesDir(): string {
  const distSources = path.resolve(import.meta.dirname, '../sources');
  if (fs.existsSync(path.join(distSources, 'protected'))) return distSources;
  const packageSrc = path.resolve(import.meta.dirname, '..');
  if (fs.existsSync(path.join(packageSrc, 'protected'))) return packageSrc;
  const repoSrc = path.resolve(import.meta.dirname, '../../src');
  if (fs.existsSync(path.join(repoSrc, 'protected'))) return repoSrc;
  throw new Error('Could not locate @boundui/tokens DTCG source files (protected/ and scoped/).');
}

function toEmitted(
  token: TransformedToken,
  tokens: TransformedTokens,
  source: ProtectedSourceKey | 'scoped',
  sourceFile: string,
  keepReferences: boolean,
  categoryOverride?: TokenCategory,
): EmittedToken {
  const name = `--${token.name}`;
  const where = `${name} in ${sourceFile}`;
  if (!isTokenName(name)) {
    throw new Error(`${where} is not in the canonical token registry.`);
  }
  const tier: unknown = token.$extensions?.[TIER_EXTENSION];
  const expectedTier: TokenTier = source === 'scoped' ? 'scoped' : 'protected';
  if (tier !== expectedTier) {
    throw new Error(
      `${where} declares ${TIER_EXTENSION} "${String(tier)}"; expected "${expectedTier}".`,
    );
  }
  if (typeof token.$description !== 'string' || token.$description.length === 0) {
    throw new Error(`${where} is missing a $description.`);
  }

  const resolved = String(token.$value);
  let css = resolved;
  const original: unknown = token.original.$value;
  if (keepReferences && usesReferences(original)) {
    // A var() reference only re-evaluates correctly when it is the whole value.
    const [ref, ...rest] = getReferences(String(original), tokens, { usesDtcg: true });
    if (ref === undefined || rest.length > 0 || !/^\{[^}]+\}$/.test(String(original))) {
      throw new Error(`${where} must alias exactly one token, got ${String(original)}.`);
    }
    css = `var(--${ref.name})`;
  }

  return {
    name,
    path: token.path.join('.'),
    type: String(token.$type),
    description: token.$description,
    tier: expectedTier,
    source,
    ...(categoryOverride === undefined ? {} : { categoryOverride }),
    css,
    resolved,
  };
}

function assertCoverage(emitted: readonly string[], expected: readonly string[], label: string) {
  const sorted = (names: readonly string[]) => [...names].sort().join();
  if (sorted(emitted) !== sorted(expected)) {
    const missing = expected.filter((name) => !emitted.includes(name));
    throw new Error(`${label} token coverage mismatch. Missing: ${missing.join(', ') || 'none'}.`);
  }
}

/**
 * Compiles Bound UI DTCG sources (with optional consumer overrides) through Style Dictionary,
 * runs WCAG/APCA contrast checks across 4 themes and all motion proofs, and writes
 * verified CSS, Tailwind bridge, manifest, and DTCG outputs into `outDir`.
 */
export async function buildTokens(options: BuildTokensOptions): Promise<BuildTokensResult> {
  ensureTransformsRegistered();

  const baseSourcesDir = path.resolve(options.sourcesDir ?? resolveBundledSourcesDir());
  const outDir = path.resolve(options.outDir);

  let workingSourcesDir = baseSourcesDir;
  let tempDir: string | undefined;

  try {
    if (options.overrides) {
      const allowedKeys = new Set<string>([
        'primitives',
        'light',
        'dark',
        'light-contrast',
        'dark-contrast',
        'density',
        'motion',
        'scoped/components.tokens.json',
        'scoped/spacing-roles.tokens.json',
        'scoped/typography.tokens.json',
      ]);
      for (const key of Object.keys(options.overrides)) {
        if (!allowedKeys.has(key)) {
          throw new Error(
            `Unknown overrides key "${key}". Expected one of: ${[...allowedKeys].join(', ')}.`,
          );
        }
      }
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'boundui-tokens-build-'));
      copyJsonTree(baseSourcesDir, tempDir);
      const overrideEntries: readonly [string, JsonObject | undefined][] = [
        [PROTECTED_SOURCE_FILES.primitives, options.overrides.primitives],
        [PROTECTED_SOURCE_FILES.light, options.overrides.light],
        [PROTECTED_SOURCE_FILES.dark, options.overrides.dark],
        [PROTECTED_SOURCE_FILES['light-contrast'], options.overrides['light-contrast']],
        [PROTECTED_SOURCE_FILES['dark-contrast'], options.overrides['dark-contrast']],
        [PROTECTED_SOURCE_FILES.density, options.overrides.density],
        [PROTECTED_SOURCE_FILES.motion, options.overrides.motion],
        ['scoped/components.tokens.json', options.overrides['scoped/components.tokens.json']],
        ['scoped/spacing-roles.tokens.json', options.overrides['scoped/spacing-roles.tokens.json']],
        ['scoped/typography.tokens.json', options.overrides['scoped/typography.tokens.json']],
      ];
      for (const [relFile, patch] of overrideEntries) {
        if (!patch) continue;
        const target = path.join(tempDir, relFile);
        const current: unknown = JSON.parse(fs.readFileSync(target, 'utf8'));
        if (!isObject(current)) throw new Error(`${relFile} must contain a JSON object.`);
        const merged = deepMergeJson(current, patch);
        fs.writeFileSync(target, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
      }
      workingSourcesDir = tempDir;
    }

    // Style Dictionary resolves source paths as globs, which require forward slashes on Windows.
    const sourceGlob = (relFile: string): string =>
      path.join(workingSourcesDir, relFile).replace(/\\/g, '/');

    const runSourcePass = async (
      sourceFile: string,
      source: ProtectedSourceKey | 'scoped',
      include: readonly ProtectedSourceKey[],
      passOptions: {
        density?: DensityMode;
        motion?: MotionMode;
        keepReferences?: boolean;
        categoryOverride?: TokenCategory;
      } = {},
    ): Promise<EmittedToken[]> => {
      const sd = new StyleDictionary({
        source: [sourceGlob(sourceFile)],
        include: include.map((key) => sourceGlob(PROTECTED_SOURCE_FILES[key])),
        usesDtcg: true,
        log: { verbosity: 'silent', warnings: 'error', errors: { brokenReferences: 'throw' } },
        platforms: {
          css: {
            transforms: [NAME_TRANSFORM, VALUE_TRANSFORM],
            density: passOptions.density ?? 'comfortable',
            motion: passOptions.motion ?? 'full',
          },
        },
      });
      const dictionary = await sd.getPlatformTokens('css');
      return dictionary.allTokens
        .filter((token) => token.isSource)
        .map((token) =>
          toEmitted(
            token,
            dictionary.tokens,
            source,
            sourceFile,
            passOptions.keepReferences ?? false,
            passOptions.categoryOverride,
          ),
        );
    };

    const runProtectedPass = (
      source: ProtectedSourceKey,
      include: readonly ProtectedSourceKey[],
      passOptions: { density?: DensityMode; motion?: MotionMode } = {},
    ): Promise<EmittedToken[]> =>
      runSourcePass(PROTECTED_SOURCE_FILES[source], source, include, passOptions);

    const runScopedPasses = async (theme: ThemeMode): Promise<EmittedToken[]> => {
      const include: readonly ProtectedSourceKey[] = ['primitives', theme, 'density', 'motion'];
      const emitted: EmittedToken[] = [];
      for (const spec of SCOPED_SOURCES) {
        emitted.push(
          ...(await runSourcePass(spec.file, 'scoped', include, {
            keepReferences: true,
            categoryOverride: spec.category,
          })),
        );
      }
      return emitted;
    };

    const readSourceFile = (relFile: string): JsonObject => {
      const parsed: unknown = JSON.parse(
        fs.readFileSync(path.join(workingSourcesDir, relFile), 'utf8'),
      );
      if (!isObject(parsed)) throw new Error(`${relFile} must contain a JSON object.`);
      return parsed;
    };

    const primitives = await runProtectedPass('primitives', []);
    const semantic: Record<ThemeMode, EmittedToken[]> = {
      light: await runProtectedPass('light', ['primitives']),
      dark: await runProtectedPass('dark', ['primitives']),
      'light-contrast': await runProtectedPass('light-contrast', ['primitives']),
      'dark-contrast': await runProtectedPass('dark-contrast', ['primitives']),
    };
    const comfortable = await runProtectedPass('density', []);
    const compact = await runProtectedPass('density', [], { density: 'compact' });
    const motionFull = await runProtectedPass('motion', []);
    const motionReduced = await runProtectedPass('motion', [], { motion: 'reduced' });
    const motionNone = await runProtectedPass('motion', [], { motion: 'none' });
    const scoped: Record<ThemeMode, EmittedToken[]> = {
      light: await runScopedPasses('light'),
      dark: await runScopedPasses('dark'),
      'light-contrast': await runScopedPasses('light-contrast'),
      'dark-contrast': await runScopedPasses('dark-contrast'),
    };

    const motionProofResult = proveMotionTokens(readSourceFile(PROTECTED_SOURCE_FILES.motion));
    const motionFailures = motionProofResult.proofs
      .filter((proof) => !proof.passed)
      .map((proof) => `${proof.id}: ${proof.detail}`);
    if (motionFailures.length > 0) {
      throw new Error(`Motion proof failed:\n${motionFailures.join('\n')}`);
    }

    const namesOf = (tokens: readonly EmittedToken[]) => tokens.map((token) => token.name);
    const lightNames = namesOf(semantic.light).join();
    for (const theme of THEMES) {
      if (namesOf(semantic[theme]).join() !== lightNames) {
        throw new Error(`semantic.${theme} does not define the same tokens as semantic.light.`);
      }
    }

    assertCoverage(
      namesOf([...primitives, ...semantic.light, ...comfortable, ...motionFull]),
      PROTECTED_TOKEN_NAMES,
      'Protected',
    );
    assertCoverage(namesOf(scoped.light), SCOPED_TOKEN_NAMES, 'Scoped');

    const byTheme = Object.fromEntries(
      THEMES.map((theme) => [
        theme,
        new Map(
          [...primitives, ...semantic[theme], ...comfortable, ...motionFull, ...scoped[theme]].map(
            (token) => [token.name, token],
          ),
        ),
      ]),
    ) as Record<ThemeMode, Map<TokenName, EmittedToken>>;

    const motionReducedByName = new Map(motionReduced.map((token) => [token.name, token]));
    const motionNoneByName = new Map(motionNone.map((token) => [token.name, token]));

    const lookup = (theme: ThemeMode, name: TokenName): EmittedToken => {
      const token = byTheme[theme].get(name);
      if (token === undefined) throw new Error(`${name} is not defined for theme ${theme}.`);
      return token;
    };

    const { layeredCss, unlayeredCss } = emitTokenCss({
      primitives,
      semantic,
      comfortable,
      compact,
      defaultDensity: options.defaultDensity,
      motionFull,
      motionReduced,
      motionNone,
      scoped: scoped.light,
      springs: motionProofResult.springs,
    });

    const manifest = buildTokenManifest({
      themes: THEMES,
      lookup,
      motionReducedByName,
      motionNoneByName,
      motionProofResult,
    });

    const tailwindCss = emitTailwindThemeCss(manifest);

    const dtcg = buildDtcgExport({
      modesExtension: MODES_EXTENSION,
      baseFiles: [
        PROTECTED_SOURCE_FILES.primitives,
        PROTECTED_SOURCE_FILES.light,
        PROTECTED_SOURCE_FILES.density,
        PROTECTED_SOURCE_FILES.motion,
        ...SCOPED_SOURCES.map((spec) => spec.file),
      ],
      themeModeFiles: {
        dark: PROTECTED_SOURCE_FILES.dark,
        'light-contrast': PROTECTED_SOURCE_FILES['light-contrast'],
        'dark-contrast': PROTECTED_SOURCE_FILES['dark-contrast'],
      },
      readSourceFile,
    });

    fs.mkdirSync(outDir, { recursive: true });
    const written: string[] = [];
    const writeOut = (file: string, content: string) => {
      fs.writeFileSync(path.join(outDir, file), content, 'utf8');
      written.push(file);
    };

    writeOut('tokens.css', layeredCss);
    writeOut('tokens.unlayered.css', unlayeredCss);
    writeOut('tokens.tailwind.css', tailwindCss);
    writeOut('tokens.manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
    writeOut('tokens.dtcg.json', `${JSON.stringify(dtcg, null, 2)}\n`);

    if (options.emitMotionRuntimeFiles) {
      const { motionJs, motionDts } = emitMotionRuntime({
        motionFull,
        motionReducedByName,
        motionNoneByName,
        springs: motionProofResult.springs,
      });
      writeOut(
        'motion.source.json',
        fs.readFileSync(path.join(workingSourcesDir, PROTECTED_SOURCE_FILES.motion), 'utf8'),
      );
      writeOut('motion.js', motionJs);
      writeOut('motion.d.ts', motionDts);
    }

    if (options.copyBaseSources) {
      copyJsonTree(workingSourcesDir, path.join(outDir, 'sources'));
    }

    return {
      manifest,
      motionProofResult,
      outDir,
      files: written,
    };
  } finally {
    if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  }
}
