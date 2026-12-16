import { loadBoundGuardConfig } from '@boundui/lint/config';
import { createBoundStylelintPlugins, recommendedStylelintRules } from '@boundui/lint/stylelint';

const { config, stylelintOptions } = loadBoundGuardConfig(import.meta.dirname);

export default {
  plugins: createBoundStylelintPlugins(),
  rules: recommendedStylelintRules(stylelintOptions, config.rules),
};
