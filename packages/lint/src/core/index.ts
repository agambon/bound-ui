import type {
  ComponentReplacement,
  LintDiagnostic,
  LintRuleId,
  LintRuleLevel,
} from '@boundui/contracts/literals';
import type { TokenTier } from '@boundui/tokens';
import { parseNonNegativeDurationMs } from './css-motion-governance.js';
import { parseOklchToOklab, type OklabColor } from './fix-tokens.js';
import type { FixScales } from './types.js';
import { PLAIN_NUMBER_RE, tokenLengthPx } from './values.js';

export type { ComponentReplacement, LintDiagnostic, LintRuleId, LintRuleLevel };

export interface MinimalTokenManifest {
  readonly prefix: string;
  readonly tokens: readonly {
    readonly name: string;
    readonly tier: TokenTier;
    /** Optional token category from the full manifest (for example `'motion'`). */
    readonly category?: string | undefined;
    /** Resolved values from the full manifest; when present they steer fix suggestions. */
    readonly values?: { readonly light?: string | undefined } | undefined;
    /** Optional motion mode values from the full manifest. */
    readonly motion?:
      | {
          readonly reducedValue?: string | undefined;
          readonly noneValue?: string | undefined;
        }
      | undefined;
  }[];
}

export interface LintRuleContext {
  readonly tokenPrefix: string;
  readonly knownTokens: ReadonlySet<string>;
  readonly protectedTokens: ReadonlySet<string>;
  readonly protectedTokenGlobs: readonly string[];
  readonly componentMap: Readonly<Record<string, ComponentReplacement>>;
  readonly enforceTailwindPaletteBan?: boolean | undefined;
  /** Optional custom pixel scales steering nearest-token autofixes across ESLint, Stylelint, and MCP. */
  readonly fixScales?: FixScales | undefined;
  /** Optional per-rule severity overrides (`off`, `warn`, `error`). */
  readonly ruleLevels?: Partial<Record<LintRuleId, LintRuleLevel>> | undefined;
  /** Pixel size of each token whose manifest value is a plain px or rem length. */
  readonly tokenPx?: ReadonlyMap<string, number> | undefined;
  /** OKLab coordinates of each opaque color token in the light theme, used for nearest-token hints. */
  readonly tokenOklab?: ReadonlyMap<string, OklabColor> | undefined;
  /** Numeric font weight of each `<prefix>weight-*` token in the light theme, when loaded. */
  readonly tokenWeight?: ReadonlyMap<string, number> | undefined;
  /** Duration in milliseconds of each `<prefix>duration-*` token in the light theme, when loaded. */
  readonly tokenDurationMs?: ReadonlyMap<string, number> | undefined;
  /** Registered `<prefix>duration-*` tokens that collapse to 0ms or 0s in both `reduced` and `none` modes. */
  readonly zeroInReducedDurationTokens: ReadonlySet<string>;
}

export interface LintSourceOptions {
  readonly filePath?: string | undefined;
  readonly syntax?: 'tsx' | 'css' | 'astro' | undefined;
}

function isZeroCssDuration(value: string | undefined): boolean {
  if (value === undefined) return false;
  const lower = value.trim().toLowerCase();
  return lower === '0ms' || lower === '0s';
}

export function createLintContext(
  manifest: MinimalTokenManifest,
  componentMap: Readonly<Record<string, ComponentReplacement>>,
  options?: {
    tokenPrefix?: string | undefined;
    protectedTokenGlobs?: readonly string[] | undefined;
    enforceTailwindPaletteBan?: boolean | undefined;
    fixScales?: FixScales | undefined;
    ruleLevels?: Partial<Record<LintRuleId, LintRuleLevel>> | undefined;
  },
): LintRuleContext {
  const tokenPrefix = options?.tokenPrefix ?? manifest.prefix;
  const weightPrefix = `${tokenPrefix}weight-`;
  const durationPrefix = `${tokenPrefix}duration-`;
  const easePrefix = `${tokenPrefix}ease-`;
  const motionPrefix = `${tokenPrefix}motion-`;
  const privateFullPrefix = tokenPrefix.startsWith('--')
    ? `--_${tokenPrefix.slice(2)}full-`
    : '--_full-';
  const knownTokens = new Set<string>();
  const protectedTokens = new Set<string>();
  const tokenPx = new Map<string, number>();
  const tokenOklab = new Map<string, OklabColor>();
  const tokenWeight = new Map<string, number>();
  const tokenDurationMs = new Map<string, number>();
  const zeroInReducedDurationTokens = new Set<string>();
  for (const token of manifest.tokens) {
    knownTokens.add(token.name);
    if (token.tier === 'protected') {
      protectedTokens.add(token.name);
      const isMotionToken =
        token.category === 'motion' ||
        (token.category === undefined &&
          (token.name.startsWith(durationPrefix) ||
            token.name.startsWith(easePrefix) ||
            token.name.startsWith(motionPrefix)));
      if (isMotionToken && token.name.startsWith(tokenPrefix)) {
        protectedTokens.add(`${privateFullPrefix}${token.name.slice(tokenPrefix.length)}`);
      }
    }
    if (token.name.startsWith(durationPrefix)) {
      if (token.motion !== undefined) {
        if (
          isZeroCssDuration(token.motion.reducedValue) &&
          isZeroCssDuration(token.motion.noneValue)
        ) {
          zeroInReducedDurationTokens.add(token.name);
        }
      } else if (
        token.name !== `${durationPrefix}spinner` &&
        token.name !== `${durationPrefix}crossfade`
      ) {
        zeroInReducedDurationTokens.add(token.name);
      }
    }
    const light = token.values?.light;
    if (light !== undefined) {
      const px = tokenLengthPx(light);
      if (px !== undefined) tokenPx.set(token.name, px);
      const oklab = parseOklchToOklab(light);
      if (oklab !== undefined) tokenOklab.set(token.name, oklab);
      if (token.name.startsWith(weightPrefix)) {
        const trimmed = light.trim();
        if (PLAIN_NUMBER_RE.test(trimmed)) {
          const weight = Number(trimmed);
          if (Number.isFinite(weight) && weight >= 1 && weight <= 1000) {
            tokenWeight.set(token.name, weight);
          }
        }
      }
      if (token.name.startsWith(durationPrefix)) {
        const ms = parseNonNegativeDurationMs(light);
        if (ms !== undefined) tokenDurationMs.set(token.name, ms);
      }
    }
  }
  return {
    tokenPrefix,
    knownTokens,
    protectedTokens,
    protectedTokenGlobs: options?.protectedTokenGlobs ?? ['packages/tokens/src/protected/**'],
    componentMap,
    enforceTailwindPaletteBan: options?.enforceTailwindPaletteBan,
    fixScales: options?.fixScales,
    ruleLevels: options?.ruleLevels,
    tokenPx,
    tokenOklab,
    tokenWeight,
    tokenDurationMs,
    zeroInReducedDurationTokens,
  };
}

export type TsxLinterFn = (
  source: string,
  context: LintRuleContext,
  options?: LintSourceOptions | undefined,
) => readonly LintDiagnostic[];

export type CssLinterFn = (
  source: string,
  context: LintRuleContext,
  options?: LintSourceOptions | undefined,
) => readonly LintDiagnostic[];

export type { EvaluateOptions, FixScales, LintFinding, SourcePosition, TextEdit } from './types.js';
export { evaluateCssRoot } from './css-rules.js';
export { evaluateTsxAst, type AstNode } from './tsx-rules.js';
export {
  DEFAULT_COMPONENT_MAP,
  LABELED_COMPONENTS,
  UNGOVERNED_INPUT_TYPES,
  resolveComponentMap,
  type ComponentMapOverride,
} from './tsx-controls.js';
export { DEFAULT_RULE_LEVELS, compareDiagnostics, toDiagnostic } from './findings.js';
export { DEFAULT_DURATION_SUGGESTION_MS } from './css-motion-math.js';
export { DEFAULT_FIX_SCALES, MAX_COLOR_AUTOFIX_OKLAB_DISTANCE } from './fix-tokens.js';
export {
  LintParseError,
  lintCss,
  lintSource,
  lintTsx,
  parseCssRoot,
  parseTsx,
  resolveSyntax,
  type LintSyntax,
} from './lint-source.js';
export { suggestFix, type SuggestFixOptions, type SuggestedFix } from './suggest-fix.js';
export {
  BOUND_LINT_RULE_OPTIONS_SCHEMA,
  contextFromRuleOptions,
  isBoundLintRuleOptions,
  type BoundLintRuleOptions,
} from './rule-options.js';
export { matchesAnyGlob } from './positions.js';
