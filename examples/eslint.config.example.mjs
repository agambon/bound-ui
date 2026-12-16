// eslint.config.mjs: adds all 15 Bound UI rules to an existing flat config. TSX files also need
// a TypeScript parser such as typescript-eslint, and Astro files need eslint-plugin-astro.
import { loadBoundGuardConfig } from '@boundui/lint/config';
import { recommendedConfig } from '@boundui/lint/eslint';

// Reads bound-guard.config.json and the token manifest it names, and throws if either is missing,
// so run the token build before linting. Pass config.rules to honor per-rule severity overrides.
const { config, eslintOptions } = loadBoundGuardConfig(import.meta.dirname);

export default [
  // Your existing configs go here.
  {
    ...recommendedConfig(eslintOptions, config.rules),
    files: config.governedAppGlobs,
  },
  // If a later config block defines `no-restricted-imports`, import `BASE_UI_RESTRICTED_IMPORTS`
  // from `@boundui/lint/eslint` and spread its `.paths` and `.patterns` to keep the Base UI ban.
];
