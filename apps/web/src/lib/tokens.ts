import manifestJson from '@boundui/tokens/manifest';
import usageJson from '@boundui/tokens/token-usage';
import { COMPONENT_IDS, type ComponentId } from '@boundui/contracts/literals';
import type {
  ContrastPairMeasurement,
  ThemeMode,
  TokenManifest,
  TokenManifestEntry,
  TokenUsageMap,
} from '@boundui/tokens';

// JSON imports widen literal unions to string; the build pipeline validates these files with Zod.
export const MANIFEST = manifestJson as unknown as TokenManifest;
const USAGE = usageJson as TokenUsageMap;

export const TOKENS: readonly TokenManifestEntry[] = MANIFEST.tokens;
const TOKEN_BY_NAME = new Map(TOKENS.map((token) => [token.name as string, token]));

export const DEFAULT_TOKEN = '--bound-action-primary-bg';

export function findToken(name: string | null | undefined): TokenManifestEntry | undefined {
  return name ? TOKEN_BY_NAME.get(name) : undefined;
}

export function isColorToken(token: TokenManifestEntry): boolean {
  return token.hexPreview !== undefined;
}

const VAR_REF_RE = /^var\((--bound-[a-z0-9-]+)\)$/;

/** Follows single or chained `var(--bound-*)` aliases with a cycle guard. */
export function resolveTokenValue(
  token: TokenManifestEntry,
  theme: ThemeMode,
): { readonly raw: string; readonly resolved: string; readonly caption: string } {
  const raw = token.values[theme].trim();
  const seen = new Set<string>([token.name]);
  let current = raw;
  while (true) {
    const match = VAR_REF_RE.exec(current);
    const targetName = match?.[1];
    if (!targetName || seen.has(targetName)) break;
    const target = findToken(targetName);
    if (!target) break;
    seen.add(targetName);
    current = target.values[theme].trim();
  }
  return current !== raw
    ? { raw, resolved: current, caption: `${raw} (${current})` }
    : { raw, resolved: raw, caption: raw };
}

/** Fills and surfaces are judged by the ink placed on them; inks by the surface under them. */
function prefersBackgroundRole(name: string): boolean {
  return /-bg$|^--bound-surface-|-hover$|-active$/.test(name);
}

export function pairsFor(name: string, theme: ThemeMode): ContrastPairMeasurement[] {
  return MANIFEST.contrastPairs.filter(
    (pair) =>
      pair.theme === theme && (pair.foregroundToken === name || pair.backgroundToken === name),
  );
}

/** The single measurement that best represents a token in a theme, or undefined for layout tokens. */
export function primaryPair(name: string, theme: ThemeMode): ContrastPairMeasurement | undefined {
  const pairs = pairsFor(name, theme);
  const asBackground = pairs.filter((pair) => pair.backgroundToken === name);
  const asForeground = pairs.filter((pair) => pair.foregroundToken === name);
  const ordered = prefersBackgroundRole(name)
    ? [...asBackground, ...asForeground]
    : [...asForeground, ...asBackground];
  return ordered[0];
}

export type ContrastGrade = 'AAA' | 'AA' | 'UI 3:1' | 'Below 3:1';

export function gradeFor(pair: ContrastPairMeasurement): ContrastGrade {
  if (pair.wcagRatio >= 7) return 'AAA';
  if (pair.wcagRatio >= 4.5) return 'AA';
  if (pair.wcagRatio >= 3) return 'UI 3:1';
  return 'Below 3:1';
}

export function formatRatio(ratio: number): string {
  return `${ratio.toFixed(2)}:1`;
}

export function formatLc(lc: number): string {
  return `Lc ${lc.toFixed(1)}`;
}

export interface OklchCoordinates {
  readonly l: number;
  readonly c: number;
  readonly h: number;
  readonly alpha: number | undefined;
}

export function parseOklch(value: string): OklchCoordinates | undefined {
  const match = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+))?\s*\)$/.exec(
    value.trim(),
  );
  if (!match) return undefined;
  return {
    l: Number(match[1]),
    c: Number(match[2]),
    h: Number(match[3]),
    alpha: match[4] === undefined ? undefined : Number(match[4]),
  };
}

export function shortName(name: string): string {
  return name.replace(/^--bound-/, '');
}

// Insertion order is the ledger's default row order: semantic roles first, primitives after.
export const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  'color-semantic': 'Semantic color',
  'color-syntax': 'Syntax and diff',
  'color-neutral': 'Neutral ramp',
  typography: 'Typography',
  spacing: 'Spacing',
  border: 'Border width',
  radius: 'Radius',
  elevation: 'Elevation',
  'z-index': 'Layering',
  opacity: 'Opacity',
  icon: 'Icon size',
  focus: 'Focus',
  motion: 'Motion',
  density: 'Density',
  component: 'Component alias',
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

/** The CSS property a consumer would most often bind this token to, for the copy snippet. */
export function cssPropertyFor(token: TokenManifestEntry): string {
  const name = shortName(token.name);
  if (/^text-/.test(name) && token.hexPreview) return 'color';
  if (
    token.hexPreview &&
    (/^(surface|action-.*-(bg|hover|active)|selected-bg|disabled-bg|selection-bg|status-.*-bg|diff-.*-bg)/.test(
      name,
    ) ||
      /-(bg|hover|active)$/.test(name))
  ) {
    return 'background-color';
  }
  if (/border-width/.test(name)) return 'border-width';
  if (/border|selected-border/.test(name)) return 'border-color';
  if (name === 'focus-ring') return 'outline-color';
  if (/^focus-ring-width/.test(name)) return 'outline-width';
  if (/^focus-ring-offset/.test(name)) return 'outline-offset';
  if (token.hexPreview) return 'color';
  if (/-gap$/.test(name)) return 'gap';
  if (name === 'cell-pad-x') return 'padding-inline';
  if (name === 'cell-pad-y') return 'padding-block';
  if (/^space-|cell-pad|-pad$/.test(name)) return 'padding';
  if (/^measure-/.test(name)) return 'max-inline-size';
  if (/radius/.test(name)) return 'border-radius';
  if (/^font-/.test(name)) return 'font-family';
  if (/^(?:text-|type-.*-size$)/.test(name)) return 'font-size';
  if (/^leading-/.test(name)) return 'line-height';
  if (/^weight-/.test(name)) return 'font-weight';
  if (/^tracking-/.test(name)) return 'letter-spacing';
  if (/^shadow-/.test(name)) return 'box-shadow';
  if (/^z-/.test(name)) return 'z-index';
  if (/^opacity-/.test(name)) return 'opacity';
  if (name === 'duration-stagger') return 'transition-delay';
  if (/^duration-/.test(name)) return 'transition-duration';
  if (/^ease-/.test(name)) return 'transition-timing-function';
  if (/^motion-distance-/.test(name)) return 'translate';
  if (/^motion-scale-/.test(name)) return 'scale';
  if (name === 'motion-enabled') return 'opacity';
  if (/height/.test(name)) return 'min-block-size';
  if (/drawer-width$/.test(name)) return 'inline-size';
  if (/width/.test(name)) return 'max-inline-size';
  if (/^icon-/.test(name)) return 'inline-size';
  return 'inline-size';
}

/** Lint-clean CSS usage snippet for the token inspector and copy button. */
export function cssSnippetFor(token: TokenManifestEntry): string {
  const name = shortName(token.name);
  if (/^icon-/.test(name)) {
    return `.example {\n  inline-size: var(${token.name});\n  block-size: var(${token.name});\n}`;
  }
  const property = cssPropertyFor(token);
  if (property === 'transition-duration') {
    return `.example {\n  transition-property: color, background-color;\n  transition-duration: var(${token.name});\n}`;
  }
  if (property === 'transition-delay') {
    return `.example {\n  transition-property: opacity, translate;\n  transition-delay: var(${token.name});\n}`;
  }
  if (property === 'translate') {
    return `.example {\n  translate: 0 var(${token.name});\n}`;
  }
  return `.example {\n  ${property}: var(${token.name});\n}`;
}

const COMPONENT_ID_SET: ReadonlySet<string> = new Set(COMPONENT_IDS);

function toKebab(pascal: string): string {
  return pascal.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

export interface TokenConsumer {
  readonly label: string;
  /** Present when the consumer is a governed component with its own workbench page. */
  readonly componentId: ComponentId | undefined;
}

const SHARED_MODULE_LABELS: Readonly<Record<string, string>> = {
  base: 'Base stylesheet (@boundui/ui/base.css)',
};

export function consumersOf(name: string): TokenConsumer[] {
  return (USAGE[name] ?? []).map((entry) => {
    const id = toKebab(entry);
    return {
      label: SHARED_MODULE_LABELS[entry] ?? entry,
      componentId: COMPONENT_ID_SET.has(id) ? (id as ComponentId) : undefined,
    };
  });
}

/** Tokens a component reads directly or through composed @boundui/ui stylesheets. */
export function tokensConsumedBy(displayName: string): string[] {
  return Object.entries(USAGE)
    .filter(([, consumers]) => consumers.includes(displayName))
    .map(([token]) => token)
    .sort();
}

const DENSITY_TOKEN_NAMES: ReadonlySet<string> = new Set([
  ...TOKENS.filter((token) => token.category === 'density').map((token) => token.name),
  '--bound-comp-table-row-height',
]);

/** True when a component reads at least one token that changes under data-density="compact". */
export function supportsDensity(displayName: string): boolean {
  return tokensConsumedBy(displayName).some((token) => DENSITY_TOKEN_NAMES.has(token));
}

const MOTION_TOKEN_NAMES: ReadonlySet<string> = new Set(
  TOKENS.filter((token) => token.category === 'motion').map((token) => token.name),
);

/** Components whose only motion tokens are hover color transitions or unused composed chrome. */
const STATIC_MOTION_COMPONENTS: ReadonlySet<string> = new Set([
  'Slider',
  'IconButton',
  'LinkButton',
]);

/** True when a component has visible motion choreography governed by data-motion. */
export function supportsMotion(displayName: string): boolean {
  if (STATIC_MOTION_COMPONENTS.has(displayName)) return false;
  return tokensConsumedBy(displayName).some((token) => MOTION_TOKEN_NAMES.has(token));
}

export const PROTECTED_COUNT = TOKENS.filter((token) => token.tier === 'protected').length;
export const SCOPED_COUNT = TOKENS.length - PROTECTED_COUNT;
/** Tokens defined by an OKLCH literal. Component color aliases point at these and are not counted. */
export const COLOR_TOKEN_COUNT = TOKENS.filter((token) =>
  token.category.startsWith('color-'),
).length;
export const PASSING_PAIRS = MANIFEST.contrastPairs.filter(
  (pair) => pair.passesWcag && pair.passesApca,
).length;
export const MOTION_PROOF_COUNT = MANIFEST.motionProofs.length;
export const PASSING_MOTION_PROOFS = MANIFEST.motionProofs.filter((proof) => proof.passed).length;
