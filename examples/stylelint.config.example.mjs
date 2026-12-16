// stylelint.config.mjs: adds the 13 Bound UI stylesheet rules to an existing Stylelint config.
import { loadBoundGuardConfig } from '@boundui/lint/config';
import { createBoundStylelintPlugins, recommendedStylelintRules } from '@boundui/lint/stylelint';

// Reads bound-guard.config.json and the token manifest it names, and throws if either is missing.
const { config, stylelintOptions } = loadBoundGuardConfig(import.meta.dirname);

export default {
  plugins: createBoundStylelintPlugins(),
  overrides: [
    // postcss-html exposes the style blocks inside Astro and HTML files.
    { files: ['**/*.astro'], customSyntax: 'postcss-html' },
  ],
  // Applies all 13 CSS rules at their default error level and honors config.rules overrides.
  rules: recommendedStylelintRules(stylelintOptions, config.rules),
};
