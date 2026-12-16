// eslint.agent.config.mjs: brownfield strict config for AI agents and CI on changed files.
// Escalates 'warn' rules from bound-guard.config.json to 'error' while keeping explicit 'off'
// opt-outs, and blocks unexplained eslint-disable comments targeting bound/* rules.
import tseslint from 'typescript-eslint';
import { loadBoundGuardConfig } from '@boundui/lint/config';
import { agentStrictConfig, requireBoundSuppressionReasonConfig } from '@boundui/lint/eslint';

const { config, eslintOptions } = loadBoundGuardConfig(import.meta.dirname);

export default tseslint.config(
  ...tseslint.configs.recommended,
  {
    ...agentStrictConfig(eslintOptions, config.rules),
    files: config.governedAppGlobs,
  },
  requireBoundSuppressionReasonConfig(config.governedAppGlobs),
);
