import {
  LINT_RULE_IDS,
  LINT_RULE_LEVELS,
  type LintRuleId,
  type LintRuleLevel,
} from '@boundui/contracts/literals';
import {
  DEFAULT_COMPONENT_MAP,
  createLintContext,
  type ComponentReplacement,
  type FixScales,
  type LintRuleContext,
  type MinimalTokenManifest,
} from './index.js';

const VALID_RULE_IDS: ReadonlySet<string> = new Set(LINT_RULE_IDS);
const VALID_RULE_LEVELS: ReadonlySet<string> = new Set(LINT_RULE_LEVELS);

/**
 * Options accepted by every ESLint and Stylelint rule. The manifest travels inside the
 * rule options (not as a file path) so lint caches key on its contents and invalidate
 * when tokens change.
 */
export interface BoundLintRuleOptions {
  readonly tokensManifest: MinimalTokenManifest;
  readonly componentMap?: Readonly<Record<string, ComponentReplacement>> | undefined;
  readonly protectedTokenGlobs?: readonly string[] | undefined;
  readonly enforceTailwindPaletteBan?: boolean | undefined;
  readonly fixScales?: FixScales | undefined;
  readonly tokenPrefix?: string | undefined;
  /** Optional per-rule severity overrides (`off`, `warn`, `error`). */
  readonly ruleLevels?: Partial<Record<LintRuleId, LintRuleLevel>> | undefined;
  /** Repository root anchoring `protectedTokenGlobs`, independent of process.cwd(). */
  readonly rootDir?: string | undefined;
}

const RULE_LEVEL_SCHEMA_PROPERTIES: Record<string, { readonly enum: readonly string[] }> =
  Object.fromEntries(LINT_RULE_IDS.map((id) => [id, { enum: [...LINT_RULE_LEVELS] }]));

/** JSON Schema for BoundLintRuleOptions, used by ESLint option validation. */
export const BOUND_LINT_RULE_OPTIONS_SCHEMA = {
  type: 'object',
  properties: {
    tokensManifest: {
      type: 'object',
      properties: {
        prefix: { type: 'string' },
        tokens: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              tier: { enum: ['protected', 'scoped'] },
              category: { type: 'string' },
              values: {
                type: 'object',
                properties: {
                  light: { type: 'string' },
                  dark: { type: 'string' },
                  'light-contrast': { type: 'string' },
                  'dark-contrast': { type: 'string' },
                },
              },
              motion: {
                type: 'object',
                properties: {
                  reducedValue: { type: 'string' },
                  noneValue: { type: 'string' },
                },
              },
            },
            required: ['name', 'tier'],
          },
        },
      },
      required: ['prefix', 'tokens'],
    },
    componentMap: {
      type: 'object',
      additionalProperties: {
        type: 'object',
        properties: {
          component: { type: 'string' },
          importPath: { type: 'string' },
        },
        required: ['component', 'importPath'],
      },
    },
    protectedTokenGlobs: { type: 'array', items: { type: 'string' } },
    enforceTailwindPaletteBan: { type: 'boolean' },
    fixScales: {
      type: 'object',
      properties: {
        space: { type: 'object', additionalProperties: { type: 'number', minimum: 0 } },
        radius: { type: 'object', additionalProperties: { type: 'number', minimum: 0 } },
        text: { type: 'object', additionalProperties: { type: 'number', minimum: 0 } },
      },
      additionalProperties: false,
    },
    tokenPrefix: { type: 'string' },
    ruleLevels: {
      type: 'object',
      properties: RULE_LEVEL_SCHEMA_PROPERTIES,
      additionalProperties: false,
    },
    rootDir: { type: 'string' },
  },
  required: ['tokensManifest'],
  additionalProperties: false,
} as const;

/** Structural check for hosts (Stylelint) that do not validate options against a schema. */
export function isBoundLintRuleOptions(value: unknown): value is BoundLintRuleOptions {
  if (typeof value !== 'object' || value === null) return false;
  const options = value as Record<string, unknown>;
  const manifest = options['tokensManifest'] as Record<string, unknown> | undefined;
  if (typeof manifest !== 'object' || manifest === null) return false;
  if (typeof manifest['prefix'] !== 'string' || !Array.isArray(manifest['tokens'])) return false;
  const tokensValid = manifest['tokens'].every(
    (token: unknown) =>
      typeof token === 'object' &&
      token !== null &&
      typeof (token as Record<string, unknown>)['name'] === 'string' &&
      ['protected', 'scoped'].includes((token as Record<string, unknown>)['tier'] as string),
  );
  const globs = options['protectedTokenGlobs'];
  const map = options['componentMap'];
  const ruleLevels = options['ruleLevels'];
  const ruleLevelsValid =
    ruleLevels === undefined ||
    (typeof ruleLevels === 'object' &&
      ruleLevels !== null &&
      !Array.isArray(ruleLevels) &&
      Object.entries(ruleLevels as Record<string, unknown>).every(
        ([key, level]) =>
          VALID_RULE_IDS.has(key) && typeof level === 'string' && VALID_RULE_LEVELS.has(level),
      ));
  const fixScales = options['fixScales'];
  const isScaleMap = (entry: unknown): boolean =>
    typeof entry === 'object' &&
    entry !== null &&
    !Array.isArray(entry) &&
    Object.values(entry as Record<string, unknown>).every(
      (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0,
    );
  const fixScalesValid =
    fixScales === undefined ||
    (typeof fixScales === 'object' &&
      fixScales !== null &&
      !Array.isArray(fixScales) &&
      Object.entries(fixScales as Record<string, unknown>).every(
        ([k, v]) => (k === 'space' || k === 'radius' || k === 'text') && isScaleMap(v),
      ));
  return (
    tokensValid &&
    (globs === undefined || (Array.isArray(globs) && globs.every((g) => typeof g === 'string'))) &&
    (map === undefined || (typeof map === 'object' && map !== null)) &&
    (options['enforceTailwindPaletteBan'] === undefined ||
      typeof options['enforceTailwindPaletteBan'] === 'boolean') &&
    fixScalesValid &&
    (options['tokenPrefix'] === undefined || typeof options['tokenPrefix'] === 'string') &&
    ruleLevelsValid &&
    (options['rootDir'] === undefined || typeof options['rootDir'] === 'string')
  );
}

const contextCache = new WeakMap<BoundLintRuleOptions, LintRuleContext>();

/** Builds (and memoizes per options object) the rule context for plugin hosts. */
export function contextFromRuleOptions(options: BoundLintRuleOptions): LintRuleContext {
  const cached = contextCache.get(options);
  if (cached) return cached;
  const context = createLintContext(
    options.tokensManifest,
    options.componentMap ?? DEFAULT_COMPONENT_MAP,
    {
      tokenPrefix: options.tokenPrefix,
      protectedTokenGlobs: options.protectedTokenGlobs,
      enforceTailwindPaletteBan: options.enforceTailwindPaletteBan,
      fixScales: options.fixScales,
      ruleLevels: options.ruleLevels,
    },
  );
  contextCache.set(options, context);
  return context;
}
