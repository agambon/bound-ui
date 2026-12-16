import { loadBoundGuardConfig } from '@boundui/lint/config';
import { createBoundStylelintPlugins, recommendedStylelintRules } from '@boundui/lint/stylelint';

// Throws when the token manifest is missing, so run npm run build:packages before linting.
const { config: boundGuardConfig, stylelintOptions: boundRuleOptions } = loadBoundGuardConfig(
  import.meta.dirname,
);
const recommendedRules = recommendedStylelintRules(boundRuleOptions, boundGuardConfig.rules);
const uiPhysicalDirectionRule = recommendedRules['bound/no-physical-direction'];

export default {
  ignoreFiles: ['**/dist/**', '**/.astro/**', '**/node_modules/**'],
  plugins: createBoundStylelintPlugins(),
  overrides: [
    {
      files: ['**/*.astro'],
      customSyntax: 'postcss-html',
    },
    ...(uiPhysicalDirectionRule
      ? [
          {
            files: ['packages/ui/src/**/*.css'],
            rules: {
              'bound/no-physical-direction': uiPhysicalDirectionRule,
            },
          },
        ]
      : []),
    {
      files: ['apps/web/src/**/*.{css,astro}', 'examples/patterns/**/*.css'],
      rules: recommendedRules,
    },
  ],
  rules: {
    'color-no-invalid-hex': true,
    'declaration-block-no-duplicate-properties': true,
    'no-duplicate-selectors': true,
    'no-empty-source': null,
  },
};
