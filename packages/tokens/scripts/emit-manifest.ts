import {
  ALL_TOKEN_NAMES,
  type ContrastPairMeasurement,
  type MotionTokenMetadata,
  type ThemeMode,
  type TokenCategory,
  type TokenManifest,
  type TokenManifestEntry,
  type TokenName,
  type TokenTier,
} from '../src/index.js';
import { motionTokenKindOf, type MotionProofResult } from '../src/motion-proof.js';
import { CONTRAST_PAIRS, inSrgb, measurePair, parseColor, toHex } from './contrast-proof.js';

export interface ManifestSourceToken {
  readonly name: TokenName;
  readonly path: string;
  readonly type: string;
  readonly description: string;
  readonly tier: TokenTier;
  readonly source: string;
  readonly categoryOverride?: TokenCategory;
  readonly css: string;
  readonly resolved: string;
}

export interface BuildManifestInput {
  readonly themes: readonly ThemeMode[];
  readonly lookup: (theme: ThemeMode, name: TokenName) => ManifestSourceToken;
  readonly motionReducedByName: ReadonlyMap<TokenName, ManifestSourceToken>;
  readonly motionNoneByName: ReadonlyMap<TokenName, ManifestSourceToken>;
  readonly motionProofResult: MotionProofResult;
}

const GROUP_CATEGORY: Readonly<Record<string, TokenCategory>> = {
  font: 'typography',
  text: 'typography',
  leading: 'typography',
  weight: 'typography',
  tracking: 'typography',
  measure: 'typography',
  space: 'spacing',
  border: 'border',
  radius: 'radius',
  shadow: 'elevation',
  z: 'z-index',
  opacity: 'opacity',
  icon: 'icon',
  focus: 'focus',
  duration: 'motion',
  ease: 'motion',
  motion: 'motion',
};

function categoryOf(token: ManifestSourceToken): TokenCategory {
  if (token.categoryOverride !== undefined) return token.categoryOverride;
  if (token.source === 'density') return 'density';
  if (token.source === 'motion') return 'motion';
  const group = token.path.split('.')[0] ?? '';
  if (group === 'neutral') return 'color-neutral';
  if (group === 'syntax' || group === 'diff') return 'color-syntax';
  if (token.type === 'color') return 'color-semantic';
  const category = GROUP_CATEGORY[group];
  if (category === undefined) throw new Error(`No category mapping for token group "${group}".`);
  return category;
}

/** Honors SOURCE_DATE_EPOCH (reproducible-builds.org) so identical sources emit identical files. */
function buildTimestamp(): string {
  const epoch = process.env.SOURCE_DATE_EPOCH;
  if (epoch === undefined || epoch === '') return new Date().toISOString();
  if (!/^\d+$/.test(epoch)) {
    throw new Error(`SOURCE_DATE_EPOCH must be whole seconds since 1970, got "${epoch}".`);
  }
  return new Date(Number(epoch) * 1000).toISOString();
}

/** Builds and validates the contrast- and motion-verified token manifest. */
export function buildTokenManifest(input: BuildManifestInput): TokenManifest {
  const { themes, lookup, motionReducedByName, motionNoneByName, motionProofResult } = input;
  const failures: string[] = [];

  const tokenEntries: TokenManifestEntry[] = ALL_TOKEN_NAMES.map((name) => {
    const perTheme = {
      light: lookup('light', name),
      dark: lookup('dark', name),
      'light-contrast': lookup('light-contrast', name),
      'dark-contrast': lookup('dark-contrast', name),
    };
    const base = perTheme.light;
    const entry: TokenManifestEntry = {
      name,
      path: base.path,
      tier: base.tier,
      category: categoryOf(base),
      dtcgType: base.type,
      description: base.description,
      values: {
        light: perTheme.light.css,
        dark: perTheme.dark.css,
        'light-contrast': perTheme['light-contrast'].css,
        'dark-contrast': perTheme['dark-contrast'].css,
      },
    };
    if (base.source === 'motion') {
      const reduced = motionReducedByName.get(name);
      const none = motionNoneByName.get(name);
      if (reduced === undefined || none === undefined) {
        throw new Error(`Missing reduced or none mode for motion token ${name}.`);
      }
      const solvedSpring = motionProofResult.springs.get(name);
      const motionMeta: MotionTokenMetadata = {
        kind: motionTokenKindOf(base.path, solvedSpring !== undefined),
        reducedValue: reduced.css,
        noneValue: none.css,
        ...(solvedSpring === undefined
          ? {}
          : {
              cssLinear: solvedSpring.solution.cssLinear,
              spring: {
                stiffness: solvedSpring.params.stiffness,
                damping: solvedSpring.params.damping,
                mass: solvedSpring.params.mass,
                dampingRatio: Number(solvedSpring.solution.dampingRatio.toFixed(4)),
                overshootPercent: Number(solvedSpring.solution.overshootPercent.toFixed(2)),
                t90Ms: solvedSpring.solution.t90Ms,
                settlingMs: solvedSpring.solution.settlingMs,
                stopCount: solvedSpring.solution.stopCount,
              },
            }),
      };
      return { ...entry, motion: motionMeta };
    }

    if (base.type !== 'color') return entry;

    const colors = {
      light: parseColor(perTheme.light.resolved),
      dark: parseColor(perTheme.dark.resolved),
      'light-contrast': parseColor(perTheme['light-contrast'].resolved),
      'dark-contrast': parseColor(perTheme['dark-contrast'].resolved),
    };
    const gamut = {
      light: inSrgb(colors.light),
      dark: inSrgb(colors.dark),
      'light-contrast': inSrgb(colors['light-contrast']),
      'dark-contrast': inSrgb(colors['dark-contrast']),
    };
    for (const theme of themes) {
      if (!gamut[theme]) failures.push(`${name} (${theme}) is outside the sRGB gamut.`);
    }
    return {
      ...entry,
      hexPreview: {
        light: toHex(colors.light),
        dark: toHex(colors.dark),
        'light-contrast': toHex(colors['light-contrast']),
        'dark-contrast': toHex(colors['dark-contrast']),
      },
      inSrgbGamut: gamut,
    };
  });

  const contrastPairs: ContrastPairMeasurement[] = themes.flatMap((theme) =>
    CONTRAST_PAIRS.map((spec) => measurePair(theme, spec, (name) => lookup(theme, name).resolved)),
  );
  for (const pair of contrastPairs) {
    if (!pair.passesWcag || !pair.passesApca || !pair.inSrgbGamut) {
      failures.push(
        `${pair.id}: WCAG ${pair.wcagRatio} (min ${pair.minWcagRequired}), APCA Lc ${pair.apcaLc}, gamut ${pair.inSrgbGamut}.`,
      );
    }
  }
  if (failures.length > 0) {
    throw new Error(`Token contrast or gamut proof failed:\n${failures.join('\n')}`);
  }

  return {
    schemaVersion: 1,
    prefix: '--bound-',
    generatedAt: buildTimestamp(),
    tokens: tokenEntries,
    contrastPairs,
    motionProofs: motionProofResult.proofs,
  };
}
