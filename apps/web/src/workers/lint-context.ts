import {
  createLintContext,
  resolveComponentMap,
  type ComponentMapOverride,
  type LintRuleContext,
  type LintRuleId,
  type LintRuleLevel,
} from '@boundui/lint/core';
import manifestJson from '@boundui/tokens/manifest';
import type { TokenTier } from '@boundui/tokens';
import guardConfig from '../../../../bound-guard.config.json';

let cachedContext: LintRuleContext | undefined;

/**
 * Builds the shared web lint context from the built token manifest and `bound-guard.config.json`,
 * merging contract-derived defaults with any repo overrides so `/checker/` and build-time previews
 * match ESLint and `@boundui/mcp` identically.
 */
export function getWebLintContext(): LintRuleContext {
  if (cachedContext) return cachedContext;
  cachedContext = createLintContext(
    {
      prefix: manifestJson.prefix,
      tokens: manifestJson.tokens.map((token) => ({
        name: token.name,
        tier: token.tier as TokenTier,
        category: token.category,
        values: { light: token.values.light },
        ...(token.motion
          ? {
              motion: {
                reducedValue: token.motion.reducedValue,
                noneValue: token.motion.noneValue,
              },
            }
          : {}),
      })),
    },
    resolveComponentMap(guardConfig.componentMap as Readonly<Record<string, ComponentMapOverride>>),
    {
      tokenPrefix: guardConfig.tokenPrefix,
      protectedTokenGlobs: guardConfig.protectedTokenGlobs,
      ruleLevels: (guardConfig as { rules?: Partial<Record<LintRuleId, LintRuleLevel>> }).rules,
    },
  );
  return cachedContext;
}
