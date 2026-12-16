import process from 'node:process';
import stylelint from 'stylelint';
import {
  FIXABLE_STYLELINT_RULE_IDS,
  GOVERNED_PACKAGES,
  STYLELINT_RULE_IDS,
  type LintRuleId,
  type LintRuleLevel,
  type StylelintRuleId,
} from '@boundui/contracts/literals';
import {
  DEFAULT_RULE_LEVELS,
  contextFromRuleOptions,
  evaluateCssRoot,
  isBoundLintRuleOptions,
  type BoundLintRuleOptions,
} from '../core/index.js';
import { resolveRepoRelative } from '../repo-path.js';
import { DeclEditTracker, singleDeclRoot } from './decl-fix.js';

export const BOUND_STYLELINT_PLUGIN_NAME = GOVERNED_PACKAGES.lint;

/** Stylelint rule names are the core rule IDs, so CSS diagnostics need no translation. */
export const BOUND_STYLELINT_RULE_IDS = STYLELINT_RULE_IDS;
export type BoundStylelintRuleName = StylelintRuleId;
export { FIXABLE_STYLELINT_RULE_IDS };

const STYLELINT_RULE_DOCS_URL = 'https://boundui.com/docs/#linting' as const;

const FIXABLE_STYLELINT_RULES: ReadonlySet<BoundStylelintRuleName> = new Set(
  FIXABLE_STYLELINT_RULE_IDS,
);

const { createPlugin, utils } = stylelint;

function createRule(ruleName: BoundStylelintRuleName): stylelint.Rule<true, BoundLintRuleOptions> {
  const fixable = FIXABLE_STYLELINT_RULES.has(ruleName);
  const ruleFunction: stylelint.RuleBase<true, BoundLintRuleOptions> =
    (primary, secondaryOptions) => (root, result) => {
      const valid = utils.validateOptions(
        result,
        ruleName,
        { actual: primary, possible: [true] },
        { actual: secondaryOptions, possible: isBoundLintRuleOptions },
      );
      if (!valid) return;
      const context = contextFromRuleOptions(secondaryOptions);
      const file = root.source?.input.file;
      const filePath = file
        ? resolveRepoRelative(file, secondaryOptions.rootDir, process.cwd())
        : undefined;

      if (!fixable) {
        const findings = evaluateCssRoot(root, context, { filePath, rules: [ruleName] });
        for (const finding of findings) {
          utils.report({
            ruleName,
            result,
            node: root,
            message: finding.message,
            start: { line: finding.line, column: finding.column },
            end: { line: finding.endLine, column: finding.endColumn },
          });
        }
        return;
      }

      const editInfoOnly = Boolean(
        result.stylelint.config?.computeEditInfo && !result.stylelint.config?.fix,
      );

      root.walkDecls((decl) => {
        const findings = evaluateCssRoot(singleDeclRoot(decl), context, {
          filePath,
          rules: [ruleName],
        });
        if (findings.length === 0) return;
        const tracker = new DeclEditTracker(decl);
        for (const finding of findings) {
          const fix = tracker.prepareFix(finding.edits);
          const savedValue = editInfoOnly && fix ? decl.value : undefined;
          const savedRaw =
            editInfoOnly && fix && decl.raws.value ? { ...decl.raws.value } : undefined;
          utils.report({
            ruleName,
            result,
            node: decl,
            message: finding.message,
            start: { line: finding.line, column: finding.column },
            end: { line: finding.endLine, column: finding.endColumn },
            ...(fix ? { fix } : {}),
          });
          // Stylelint's computeEditInfo calls fix.apply() in place without reverting the node;
          // restore the declaration so later rules on the same declaration report original positions.
          if (savedValue !== undefined) {
            decl.value = savedValue;
            if (savedRaw) decl.raws.value = savedRaw;
            else delete decl.raws.value;
          }
        }
      });
    };
  return Object.assign(ruleFunction, {
    ruleName,
    messages: utils.ruleMessages(ruleName, {}),
    meta: {
      url: STYLELINT_RULE_DOCS_URL,
      fixable,
    },
  });
}

export const noHardcodedColor = createPlugin(
  'bound/no-hardcoded-color',
  createRule('bound/no-hardcoded-color'),
);
export const noOffScaleSpacing = createPlugin(
  'bound/no-off-scale-spacing',
  createRule('bound/no-off-scale-spacing'),
);
export const noUnknownToken = createPlugin(
  'bound/no-unknown-token',
  createRule('bound/no-unknown-token'),
);
export const noProtectedTokenOverride = createPlugin(
  'bound/no-protected-token-override',
  createRule('bound/no-protected-token-override'),
);
export const noArbitraryZIndex = createPlugin(
  'bound/no-arbitrary-z-index',
  createRule('bound/no-arbitrary-z-index'),
);
export const noRawVh = createPlugin('bound/no-raw-vh', createRule('bound/no-raw-vh'));
export const noTransitionAll = createPlugin(
  'bound/no-transition-all',
  createRule('bound/no-transition-all'),
);
export const noOffScaleFontWeight = createPlugin(
  'bound/no-off-scale-font-weight',
  createRule('bound/no-off-scale-font-weight'),
);
export const noPhysicalDirection = createPlugin(
  'bound/no-physical-direction',
  createRule('bound/no-physical-direction'),
);
export const noArbitraryBreakpoint = createPlugin(
  'bound/no-arbitrary-breakpoint',
  createRule('bound/no-arbitrary-breakpoint'),
);
export const noArbitraryMotion = createPlugin(
  'bound/no-arbitrary-motion',
  createRule('bound/no-arbitrary-motion'),
);
export const noLayoutAnimation = createPlugin(
  'bound/no-layout-animation',
  createRule('bound/no-layout-animation'),
);
export const requireReducedMotion = createPlugin(
  'bound/require-reduced-motion',
  createRule('bound/require-reduced-motion'),
);

/** All CSS rules, ready for a Stylelint config's `plugins` array. */
export function createBoundStylelintPlugins(): stylelint.Plugin[] {
  return [
    noHardcodedColor,
    noOffScaleSpacing,
    noUnknownToken,
    noProtectedTokenOverride,
    noArbitraryZIndex,
    noRawVh,
    noTransitionAll,
    noOffScaleFontWeight,
    noPhysicalDirection,
    noArbitraryBreakpoint,
    noArbitraryMotion,
    noLayoutAnimation,
    requireReducedMotion,
  ];
}

export type BoundStylelintRuleOptions = BoundLintRuleOptions & {
  readonly severity?: 'warning' | 'error' | undefined;
};

export type BoundStylelintRuleConfig = [true, BoundStylelintRuleOptions];

/**
 * Builds the recommended Stylelint `rules` map for all CSS rules, honoring optional
 * per-rule overrides (`off` omits the rule, `warn` attaches `{ severity: 'warning' }`
 * in Stylelint's secondary options object).
 */
export function recommendedStylelintRules(
  options: BoundLintRuleOptions,
  rules?: Partial<Record<LintRuleId, LintRuleLevel>> | undefined,
): Record<string, BoundStylelintRuleConfig> {
  // Merge only if ruleLevels exists so stale 'off' cannot mask overrides; keep options intact.
  const effectiveOptions: BoundLintRuleOptions =
    rules && options.ruleLevels
      ? { ...options, ruleLevels: { ...options.ruleLevels, ...rules } }
      : options;
  const result: Record<string, BoundStylelintRuleConfig> = {};
  for (const ruleId of BOUND_STYLELINT_RULE_IDS) {
    const level = rules?.[ruleId] ?? options.ruleLevels?.[ruleId] ?? DEFAULT_RULE_LEVELS[ruleId];
    if (level === 'off') continue;
    result[ruleId] =
      level === 'warn'
        ? [true, { ...effectiveOptions, severity: 'warning' }]
        : [true, effectiveOptions];
  }
  return result;
}
