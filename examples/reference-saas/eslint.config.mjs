import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import { loadBoundGuardConfig } from '@boundui/lint/config';
import { agentStrictConfig, localComponentsConfig } from '@boundui/lint/eslint';

const { config, eslintOptions } = loadBoundGuardConfig(import.meta.dirname);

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
    ...agentStrictConfig(eslintOptions, config.rules),
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/components/local/**'],
  },
  localComponentsConfig(eslintOptions, ['src/components/local/**/*.{ts,tsx}'], config.rules),
);
