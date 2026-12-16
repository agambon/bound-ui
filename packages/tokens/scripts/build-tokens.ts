import fs from 'node:fs';
import path from 'node:path';
import StyleDictionary from 'style-dictionary';
import type { TransformedToken, TransformedTokens } from 'style-dictionary/types';
import { getReferences, usesReferences } from 'style-dictionary/utils';
import { BRAND_THEME_FILES } from '../src/brand-accent.js';
import {
  ALL_TOKEN_NAMES,
  PROTECTED_TOKEN_NAMES,
  SCOPED_TOKEN_NAMES,
  type DensityMode,
  type MotionMode,
  type ThemeMode,
  type TokenCategory,
  type TokenName,
  type TokenTier,
} from '../src/index.js';
import { proveMotionTokens } from '../src/motion-proof.js';
import { dtcgValueToCss } from './dtcg-css.js';
import { emitTokenCss } from './emit-css.js';
import { buildDtcgExport, isObject, type JsonObject } from './emit-dtcg.js';
import { buildTokenManifest } from './emit-manifest.js';
import { emitMotionRuntime } from './emit-motion-runtime.js';

const PACKAGE_DIR = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(PACKAGE_DIR, 'src');
const DIST_DIR = path.join(PACKAGE_DIR, 'dist');
const THEMES = [
  'light',
  'dark',
  'light-contrast',
  'dark-contrast',
] as const satisfies readonly ThemeMode[];

const PROTECTED_SOURCE_FILES = {
  primitives: 'protected/primitives.tokens.json',
  light: `protected/${BRAND_THEME_FILES.light}`,
  dark: `protected/${BRAND_THEME_FILES.dark}`,
  'light-contrast': `protected/${BRAND_THEME_FILES['light-contrast']}`,
  'dark-contrast': `protected/${BRAND_THEME_FILES['dark-contrast']}`,
  density: 'protected/density.tokens.json',
  motion: 'protected/motion.tokens.json',
} as const;
type ProtectedSourceKey = keyof typeof PROTECTED_SOURCE_FILES;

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

function modeValue(token: TransformedToken, mode: string): unknown {
  const modes: unknown = token.$extensions?.[MODES_EXTENSION];
  return typeof modes === 'object' && modes !== null && mode in modes
    ? (modes as Record<string, unknown>)[mode]
    : undefined;
}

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

// Style Dictionary resolves source paths as globs, which require forward slashes on Windows.
const sourceGlob = (relFile: string): string => path.join(SRC_DIR, relFile).replace(/\\/g, '/');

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

// One Style Dictionary instance per pass so semantic keys shared across modes never overwrite
// each other. Included files resolve aliases but are filtered out of the pass output.
async function runSourcePass(
  sourceFile: string,
  source: ProtectedSourceKey | 'scoped',
  include: readonly ProtectedSourceKey[],
  options: {
    density?: DensityMode;
    motion?: MotionMode;
    keepReferences?: boolean;
    categoryOverride?: TokenCategory;
  } = {},
): Promise<EmittedToken[]> {
  const sd = new StyleDictionary({
    source: [sourceGlob(sourceFile)],
    include: include.map((key) => sourceGlob(PROTECTED_SOURCE_FILES[key])),
    usesDtcg: true,
    log: { verbosity: 'silent', warnings: 'error', errors: { brokenReferences: 'throw' } },
    platforms: {
      css: {
        transforms: [NAME_TRANSFORM, VALUE_TRANSFORM],
        density: options.density ?? 'comfortable',
        motion: options.motion ?? 'full',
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
        options.keepReferences ?? false,
        options.categoryOverride,
      ),
    );
}

const runProtectedPass = (
  source: ProtectedSourceKey,
  include: readonly ProtectedSourceKey[],
  options: { density?: DensityMode; motion?: MotionMode } = {},
): Promise<EmittedToken[]> =>
  runSourcePass(PROTECTED_SOURCE_FILES[source], source, include, options);

async function runScopedPasses(theme: ThemeMode): Promise<EmittedToken[]> {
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
}

function readSourceFile(relFile: string): JsonObject {
  const parsed: unknown = JSON.parse(fs.readFileSync(path.join(SRC_DIR, relFile), 'utf8'));
  if (!isObject(parsed)) throw new Error(`${relFile} must contain a JSON object.`);
  return parsed;
}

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

// The emitted set must equal the token registry exactly, with no tier overlap.
const namesOf = (tokens: readonly EmittedToken[]) => tokens.map((token) => token.name);
const lightNames = namesOf(semantic.light).join();
for (const theme of THEMES) {
  if (namesOf(semantic[theme]).join() !== lightNames) {
    throw new Error(`semantic.${theme} does not define the same tokens as semantic.light.`);
  }
}
function assertCoverage(emitted: readonly string[], expected: readonly string[], label: string) {
  const sorted = (names: readonly string[]) => [...names].sort().join();
  if (sorted(emitted) !== sorted(expected)) {
    const missing = expected.filter((name) => !emitted.includes(name));
    throw new Error(`${label} token coverage mismatch. Missing: ${missing.join(', ') || 'none'}.`);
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

function lookup(theme: ThemeMode, name: TokenName): EmittedToken {
  const token = byTheme[theme].get(name);
  if (token === undefined) throw new Error(`${name} is not defined for theme ${theme}.`);
  return token;
}

const { layeredCss, unlayeredCss } = emitTokenCss({
  primitives,
  semantic,
  comfortable,
  compact,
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

const { motionJs, motionDts } = emitMotionRuntime({
  motionFull,
  motionReducedByName,
  motionNoneByName,
  springs: motionProofResult.springs,
});

fs.mkdirSync(DIST_DIR, { recursive: true });
const writeDist = (file: string, content: string) =>
  fs.writeFileSync(path.join(DIST_DIR, file), content, 'utf8');
writeDist('tokens.css', layeredCss);
writeDist('tokens.unlayered.css', unlayeredCss);
writeDist('tokens.manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
writeDist('tokens.dtcg.json', `${JSON.stringify(dtcg, null, 2)}\n`);
writeDist(
  'motion.source.json',
  fs.readFileSync(path.join(SRC_DIR, PROTECTED_SOURCE_FILES.motion), 'utf8'),
);
writeDist('motion.js', motionJs);
writeDist('motion.d.ts', motionDts);

console.log(
  `Built @boundui/tokens: ${manifest.tokens.length} tokens, ${manifest.contrastPairs.length} contrast pairs across ${THEMES.length} themes, ${motionProofResult.proofs.length} motion proofs, all passing.`,
);
