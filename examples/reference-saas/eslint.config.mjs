import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import { loadBoundGuardConfig } from '@boundui/lint/config';
import {
  agentStrictConfig,
  localComponentsConfig,
  requireBoundSuppressionReasonConfig,
} from '@boundui/lint/eslint';

const loaded = loadBoundGuardConfig(import.meta.dirname);

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    ...agentStrictConfig(loaded.eslintOptions, loaded.rules),
    files: [...loaded.config.governedAppGlobs],
    ignores: [...loaded.localComponentsGlobs],
  },
  ...(loaded.localComponentsGlobs.length > 0
    ? [localComponentsConfig(loaded.eslintOptions, loaded.localComponentsGlobs, loaded.rules)]
    : []),
  requireBoundSuppressionReasonConfig([
    ...loaded.config.governedAppGlobs,
    ...loaded.localComponentsGlobs,
  ]),
);
