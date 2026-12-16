import fs from 'node:fs';
import process from 'node:process';
import type { ESLint, Linter, Rule } from 'eslint';
import {
  GOVERNED_PACKAGES,
  type LintRuleId,
  type LintRuleLevel,
} from '@boundui/contracts/literals';
import { auditBoundSuppressionComment } from '../baseline/suppressions.js';
import {
  BOUND_LINT_RULE_OPTIONS_SCHEMA,
  DEFAULT_RULE_LEVELS,
  contextFromRuleOptions,
  evaluateTsxAst,
  isBoundLintRuleOptions,
  type AstNode,
  type LintFinding,
  type BoundLintRuleOptions,
} from '../core/index.js';
import { resolveRepoRelative } from '../repo-path.js';

export const BOUND_ESLINT_PLUGIN_NAME = GOVERNED_PACKAGES.lint;

/** Namespace used by `configs.recommended` and the key it reads under `settings`. */
export const BOUND_ESLINT_NAMESPACE = 'bound' as const;

/** ESLint rule names (without the plugin prefix) mapped to the shared core rule IDs. */
export const BOUND_ESLINT_RULE_IDS = {
  'no-hardcoded-color': 'bound/no-hardcoded-color',
  'no-off-scale-spacing': 'bound/no-off-scale-spacing',
  'no-unknown-token': 'bound/no-unknown-token',
  'no-raw-html-controls': 'bound/no-raw-html-controls',
  'no-primitive-duplication': 'bound/no-primitive-duplication',
  'no-inline-style-drift': 'bound/no-inline-style-drift',
  'no-protected-token-override': 'bound/no-protected-token-override',
  'no-arbitrary-z-index': 'bound/no-arbitrary-z-index',
  'no-raw-vh': 'bound/no-raw-vh',
  'no-transition-all': 'bound/no-transition-all',
  'no-off-scale-font-weight': 'bound/no-off-scale-font-weight',
  'no-physical-direction': 'bound/no-physical-direction',
  'no-arbitrary-breakpoint': 'bound/no-arbitrary-breakpoint',
  'no-arbitrary-motion': 'bound/no-arbitrary-motion',
  'no-layout-animation': 'bound/no-layout-animation',
  'require-reduced-motion': 'bound/require-reduced-motion',
} as const satisfies Record<string, LintRuleId>;

export type BoundEslintRuleName = keyof typeof BOUND_ESLINT_RULE_IDS;

const DESCRIPTIONS: Record<BoundEslintRuleName, string> = {
  'no-hardcoded-color':
    'Disallow literal colors and Tailwind palette colors outside token sources.',
  'no-off-scale-spacing': 'Disallow raw spacing and radius lengths that bypass the spacing scale.',
  'no-unknown-token': 'Disallow var() references to tokens missing from the registry.',
  'no-raw-html-controls': 'Require governed components instead of raw form and dialog elements.',
  'no-primitive-duplication':
    'Warn when raw HTML wrappers duplicate governed widgets via ARIA roles or pill status spans.',
  'no-inline-style-drift': 'Disallow raw colors and lengths in style objects and style strings.',
  'no-protected-token-override':
    'Disallow declaring protected tokens in inline styles outside protected token sources.',
  'no-arbitrary-z-index':
    'Disallow arbitrary z-index values outside local stacking levels and semantic --bound-z-* tokens.',
  'no-raw-vh':
    'Disallow raw vh height units that shift under mobile browser chrome; use dvh or svh.',
  'no-transition-all':
    'Disallow transitioning all properties; list explicit compositor or paint properties.',
  'no-off-scale-font-weight':
    'Disallow raw or off-scale font weights; use semantic --bound-weight-* tokens.',
  'no-physical-direction':
    'Disallow physical left/right CSS and Tailwind directions; use logical start/end equivalents.',
  'no-arbitrary-breakpoint':
    'Disallow arbitrary responsive width breakpoints outside the canonical rem scale.',
  'no-arbitrary-motion':
    'Disallow raw motion durations, timing functions, and arbitrary animation utilities outside governed motion tokens.',
  'no-layout-animation':
    'Disallow animating or transitioning layout-reflow properties; animate compositor or paint properties instead.',
  'require-reduced-motion':
    'Require animations to use governed duration tokens or explicit reduced-motion guards.',
};

/**
 * Rules whose edits replace one value with a token in place. Raw control renames need
 * an import, protected overrides need a human to pick a scoped token, and z-index, vh,
 * transition-all, physical direction, breakpoints, layout animations, and reduced-motion
 * guards are always suggestion-only.
 */
const FIXABLE_RULES: ReadonlySet<BoundEslintRuleName> = new Set([
  'no-hardcoded-color',
  'no-off-scale-spacing',
  'no-unknown-token',
  'no-inline-style-drift',
  'no-off-scale-font-weight',
  'no-arbitrary-motion',
]);

/** Read once from package.json so `meta.version` never drifts from the published version. */
const PLUGIN_VERSION = readPackageVersion();

function readPackageVersion(): string {
  // Resolves to packages/lint/package.json from both src/eslint and dist/eslint.
  const text = fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8');
  const data: unknown = JSON.parse(text);
  const version =
    typeof data === 'object' && data !== null && 'version' in data ? data.version : undefined;
  if (typeof version !== 'string') throw new Error('@boundui/lint package.json has no version.');
  return version;
}

/**
 * Findings per Program node, keyed by file path and serialized rule options. Every rule
 * of this plugin runs the same evaluator over the same AST, so the first rule to reach a
 * file walks it once with all rules enabled and the others filter that result. The
 * WeakMap lets ESLint drop each AST, and its cache entry, after the file is linted.
 */
const findingsByProgram = new WeakMap<object, Map<string, readonly LintFinding[]>>();
const optionKeys = new WeakMap<BoundLintRuleOptions, string>();

function findingsFor(
  program: object,
  options: BoundLintRuleOptions,
  filePath: string,
  sourceText: string,
): readonly LintFinding[] {
  let optionsKey = optionKeys.get(options);
  if (optionsKey === undefined) {
    optionsKey = JSON.stringify(options);
    optionKeys.set(options, optionsKey);
  }
  const key = `${filePath}\u0000${optionsKey}`;
  let byKey = findingsByProgram.get(program);
  if (!byKey) {
    byKey = new Map();
    findingsByProgram.set(program, byKey);
  }
  let findings = byKey.get(key);
  if (!findings) {
    findings = evaluateTsxAst(program as AstNode, contextFromRuleOptions(options), {
      filePath,
      sourceText,
    });
    byKey.set(key, findings);
  }
  return findings;
}

function createRule(name: BoundEslintRuleName): Rule.RuleModule {
  const ruleId = BOUND_ESLINT_RULE_IDS[name];
  const fixable = FIXABLE_RULES.has(name);
  return {
    meta: {
      type: 'problem',
      docs: { description: DESCRIPTIONS[name] },
      // The shared schema is a readonly literal; ESLint only reads it, so the cast is sound.
      schema: [BOUND_LINT_RULE_OPTIONS_SCHEMA] as unknown as Rule.RuleMetaData['schema'],
      ...(fixable ? { fixable: 'code' as const } : {}),
    },
    create(context) {
      // Per rule options win; `settings.bound` lets one shared object configure all rules.
      // Settings bypass ESLint's schema check, so both sources go through the same guard.
      const options: unknown = context.options[0] ?? context.settings[BOUND_ESLINT_NAMESPACE];
      if (!isBoundLintRuleOptions(options)) {
        throw new Error(
          `${BOUND_ESLINT_PLUGIN_NAME}/${name} requires an options object with a tokensManifest, ` +
            `passed as rule options or as settings.${BOUND_ESLINT_NAMESPACE}.`,
        );
      }
      const filePath = resolveRepoRelative(
        context.filename,
        options.rootDir,
        context.cwd || process.cwd(),
      );
      return {
        Program(node) {
          for (const finding of findingsFor(node, options, filePath, context.sourceCode.text)) {
            if (finding.ruleId !== ruleId) continue;
            const edits = finding.edits;
            context.report({
              loc: {
                start: { line: finding.line, column: finding.column - 1 },
                end: { line: finding.endLine, column: finding.endColumn - 1 },
              },
              message: finding.message,
              ...(fixable && edits && !finding.requiredImport
                ? {
                    fix: (fixer: Rule.RuleFixer) =>
                      edits.map((edit) =>
                        fixer.replaceTextRange([edit.start, edit.end], edit.text),
                      ),
                  }
                : {}),
            });
          }
        },
      };
    },
  };
}

const BASE_UI_IMPORT_RESTRICTION_MESSAGE = `Import governed components from "${GOVERNED_PACKAGES.ui}" instead of "@base-ui/react". Call the ${GOVERNED_PACKAGES.mcp} list_components tool to inspect wrapped components and documented excluded primitives.`;

/** Composable `no-restricted-imports` path entries banning direct `@base-ui/react` root imports. */
export const BASE_UI_IMPORT_RESTRICTION_PATHS = [
  {
    name: '@base-ui/react',
    message: BASE_UI_IMPORT_RESTRICTION_MESSAGE,
  },
] as const;

/** Composable `no-restricted-imports` pattern entries banning direct `@base-ui/react/*` imports. */
export const BASE_UI_IMPORT_RESTRICTION_PATTERNS = [
  {
    group: ['@base-ui/react/*'],
    message: BASE_UI_IMPORT_RESTRICTION_MESSAGE,
  },
] as const;

/**
 * Composable `no-restricted-imports` options for consumers that define their own
 * `no-restricted-imports` rule after `recommendedConfig` and want to preserve the Base UI ban.
 */
export const BASE_UI_RESTRICTED_IMPORTS = {
  paths: BASE_UI_IMPORT_RESTRICTION_PATHS,
  patterns: BASE_UI_IMPORT_RESTRICTION_PATTERNS,
} as const;

const RECOMMENDED_RESTRICTED_IMPORTS: Linter.RuleEntry = [
  'error',
  {
    paths: [...BASE_UI_RESTRICTED_IMPORTS.paths],
    patterns: [...BASE_UI_RESTRICTED_IMPORTS.patterns],
  },
];

export interface BoundEslintPlugin extends ESLint.Plugin {
  readonly configs: {
    /**
     * Registers the plugin as `bound` and enables all rules at their default levels.
     * The rules read their options from `settings.bound`, so pair it with those settings,
     * or call `recommendedConfig(options, rules?)`, which does both.
     */
    readonly recommended: Linter.Config;
  };
}

function buildRecommendedRules(
  overrides?: Partial<Record<LintRuleId, LintRuleLevel>> | undefined,
): Linter.RulesRecord {
  const enabled: Linter.RulesRecord = {
    'no-restricted-imports': RECOMMENDED_RESTRICTED_IMPORTS,
  };
  for (const name of Object.keys(BOUND_ESLINT_RULE_IDS) as BoundEslintRuleName[]) {
    const ruleId = BOUND_ESLINT_RULE_IDS[name];
    enabled[`${BOUND_ESLINT_NAMESPACE}/${name}`] =
      overrides?.[ruleId] ?? DEFAULT_RULE_LEVELS[ruleId];
  }
  return enabled;
}

export function createBoundEslintPlugin(): BoundEslintPlugin {
  const rules: Record<string, Rule.RuleModule> = {};
  for (const name of Object.keys(BOUND_ESLINT_RULE_IDS) as BoundEslintRuleName[]) {
    rules[name] = createRule(name);
  }
  const recommended: Linter.Config = {
    name: `${BOUND_ESLINT_NAMESPACE}/recommended`,
    rules: buildRecommendedRules(),
  };
  const plugin: BoundEslintPlugin = {
    meta: { name: BOUND_ESLINT_PLUGIN_NAME, version: PLUGIN_VERSION },
    rules,
    configs: { recommended },
  };
  // ESLint's documented pattern for a config that registers its own plugin.
  recommended.plugins = { [BOUND_ESLINT_NAMESPACE]: plugin };
  return plugin;
}

const boundEslintPlugin: BoundEslintPlugin = createBoundEslintPlugin();

/**
 * A ready to spread flat config: the plugin, all rules at their recommended levels
 * (honoring optional per-rule overrides), and `options` in `settings.bound`. Add `files`:
 *
 *     { ...recommendedConfig(eslintOptions, boundGuardConfig.rules), files: [...] }
 *
 * This lives beside the plugin rather than as `configs.recommended(options)` because
 * ESLint types every entry of `plugin.configs` as a config object, never a function.
 */
export function recommendedConfig(
  options: BoundLintRuleOptions,
  rules?: Partial<Record<LintRuleId, LintRuleLevel>> | undefined,
): Linter.Config {
  const mergedLevels =
    options.ruleLevels || rules ? { ...options.ruleLevels, ...rules } : undefined;
  // Merge only if ruleLevels exists so stale 'off' cannot mask overrides; keep options intact.
  const effectiveOptions: BoundLintRuleOptions =
    rules && options.ruleLevels
      ? { ...options, ruleLevels: { ...options.ruleLevels, ...rules } }
      : options;
  return {
    ...boundEslintPlugin.configs.recommended,
    rules: buildRecommendedRules(mergedLevels),
    settings: { [BOUND_ESLINT_NAMESPACE]: effectiveOptions },
  };
}

/**
 * ESLint flat config for consumer-owned `localComponentsDir` primitives.
 * Lifts the `@base-ui/react` import restriction inside that directory while keeping every
 * `bound/*` token, motion, and accessibility rule active.
 */
export function localComponentsConfig(
  options: BoundLintRuleOptions,
  files: readonly string[],
  rules?: Partial<Record<LintRuleId, LintRuleLevel>> | undefined,
): Linter.Config {
  const base = recommendedConfig(options, rules);
  return {
    ...base,
    name: `${BOUND_ESLINT_NAMESPACE}/local-components`,
    files: [...files],
    rules: {
      ...base.rules,
      'no-restricted-imports': 'off',
    },
  };
}

/**
 * Brownfield strict config for AI coding agents and staged checks: escalates any 'warn' rule
 * override in `bound-guard.config.json` to 'error' while keeping intentional 'off' opt-outs.
 */
export function agentStrictConfig(
  options: BoundLintRuleOptions,
  rules?: Partial<Record<LintRuleId, LintRuleLevel>> | undefined,
): Linter.Config {
  const merged: Partial<Record<LintRuleId, LintRuleLevel>> = {
    ...DEFAULT_RULE_LEVELS,
    ...options.ruleLevels,
    ...rules,
  };
  const escalated: Partial<Record<LintRuleId, LintRuleLevel>> = {};
  for (const [ruleId, level] of Object.entries(merged) as [
    LintRuleId,
    LintRuleLevel | undefined,
  ][]) {
    if (level === undefined) continue;
    escalated[ruleId] = level === 'warn' ? 'error' : level;
  }
  return recommendedConfig(options, escalated);
}

const SUPPRESSION_META_PLUGIN_NAME = 'bound-meta' as const;

const requireSuppressionReasonRule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow blanket eslint-disable comments and unexplained suppressions of bound/* governance rules.',
    },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!comment.loc) continue;
          const { finding } = auditBoundSuppressionComment(
            {
              value: comment.value,
              line: comment.loc.start.line,
              column: comment.loc.start.column + 1,
            },
            context.filename,
          );
          if (!finding) continue;
          context.report({
            loc: comment.loc,
            message: finding.message,
          });
        }
      },
    };
  },
};

const boundMetaPlugin: ESLint.Plugin = {
  meta: { name: `${BOUND_ESLINT_PLUGIN_NAME}-meta`, version: PLUGIN_VERSION },
  rules: {
    'require-suppression-reason': requireSuppressionReasonRule,
  },
};

/**
 * Standalone ESLint flat config that blocks blanket eslint-disable comments and requires an
 * explicit `-- <reason>` description on any suppression targeting a `bound/*` rule.
 */
export function requireBoundSuppressionReasonConfig(
  files?: readonly string[] | undefined,
): Linter.Config {
  return {
    name: `${SUPPRESSION_META_PLUGIN_NAME}/require-suppression-reason`,
    ...(files ? { files: [...files] } : {}),
    plugins: { [SUPPRESSION_META_PLUGIN_NAME]: boundMetaPlugin },
    rules: {
      [`${SUPPRESSION_META_PLUGIN_NAME}/require-suppression-reason`]: 'error',
    },
  };
}

export default boundEslintPlugin;
