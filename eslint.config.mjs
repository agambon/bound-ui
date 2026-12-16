import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import boundaries from 'eslint-plugin-boundaries';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import reactHooks from 'eslint-plugin-react-hooks';
import astro from 'eslint-plugin-astro';
import { loadBoundGuardConfig } from '@boundui/lint/config';
import {
  BASE_UI_RESTRICTED_IMPORTS,
  recommendedConfig,
  requireBoundSuppressionReasonConfig,
} from '@boundui/lint/eslint';

// Throws when the token manifest is missing, so run npm run build:packages before linting.
const { config: boundGuardConfig, eslintOptions } = loadBoundGuardConfig(import.meta.dirname);

// Workspace import boundaries: dependencies flow one way, from tokens to contracts, then to ui and
// lint, then to mcp and the web app, so no lower layer can import a higher one. Only the web
// app's checker worker may load lint, and root scripts and tests get their own allow lists below.
// Ordered most-specific first; anchored to repo root via boundaries/root-path so cwd never disables checks.
const BOUNDARY_ELEMENTS = [
  { type: 'tokens', pattern: 'packages/tokens' },
  {
    type: 'contracts-literals',
    pattern: ['packages/contracts/src/literals', 'packages/contracts/dist/literals'],
  },
  {
    type: 'contracts-schemas',
    pattern: ['packages/contracts/src/schemas', 'packages/contracts/dist/schemas'],
  },
  { type: 'contracts-dist', pattern: 'packages/contracts/dist' },
  { type: 'contracts', pattern: 'packages/contracts' },
  { type: 'ui', pattern: 'packages/ui' },
  { type: 'lint', pattern: 'packages/lint' },
  { type: 'mcp', pattern: 'packages/mcp' },
  { type: 'cli', pattern: 'packages/cli' },
  { type: 'web-worker', pattern: 'apps/web/src/workers' },
  { type: 'web', pattern: 'apps/web' },
  { type: 'root-scripts', pattern: 'scripts' },
  { type: 'root-tests', pattern: 'tests/e2e' },
];

const allowTypes = (fromType, allowedTypes) => ({
  from: { element: { type: fromType } },
  allow: allowedTypes.map((type) => ({ to: { element: { type } } })),
});

const BOUNDARY_POLICIES = [
  allowTypes('tokens', ['tokens']),
  allowTypes('contracts-literals', ['contracts-literals', 'tokens']),
  allowTypes('contracts-schemas', ['contracts-schemas', 'contracts-literals', 'tokens']),
  allowTypes('contracts-dist', ['contracts-dist', 'contracts-literals', 'tokens']),
  allowTypes('contracts', [
    'contracts',
    'contracts-dist',
    'contracts-schemas',
    'contracts-literals',
    'tokens',
  ]),
  allowTypes('ui', ['ui', 'contracts-literals', 'tokens']),
  allowTypes('lint', [
    'lint',
    'contracts-dist',
    'contracts-schemas',
    'contracts-literals',
    'tokens',
  ]),
  allowTypes('mcp', [
    'mcp',
    'lint',
    'contracts-dist',
    'contracts-schemas',
    'contracts-literals',
    'tokens',
  ]),
  allowTypes('cli', [
    'cli',
    'lint',
    'contracts-dist',
    'contracts-schemas',
    'contracts-literals',
    'tokens',
  ]),
  allowTypes('web-worker', [
    'web-worker',
    'lint',
    'contracts-dist',
    'contracts-literals',
    'tokens',
  ]),
  allowTypes('web', ['web', 'web-worker', 'ui', 'contracts-dist', 'contracts-literals', 'tokens']),
  allowTypes('root-scripts', [
    'root-scripts',
    'tokens',
    'contracts',
    'contracts-dist',
    'contracts-schemas',
    'contracts-literals',
    'ui',
    'lint',
    'mcp',
    'cli',
  ]),
  allowTypes('root-tests', [
    'root-tests',
    'tokens',
    'contracts',
    'contracts-dist',
    'contracts-schemas',
    'contracts-literals',
    'ui',
    'lint',
    'mcp',
    'web',
  ]),
];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.astro/**',
      '**/node_modules/**',
      'playwright-report/**',
      'test-results/**',
      'coverage/**',
      'benchmarks/agent-evals/outputs/**',
      'benchmarks/agent-evals/harness/**',
      // Standalone consumer reference app linted with its own eslint.config.mjs in tarball-consumer-smoke.
      'examples/reference-saas/**',
      // Verbatim SHA-256-synced minified engagement snippet; never rewritten by ESLint.
      'apps/web/src/components/static/EmailEngage.astro',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astro.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mts,cts,mjs,js,astro}'],
    plugins: {
      boundaries,
    },
    settings: {
      'boundaries/root-path': import.meta.dirname,
      'boundaries/elements': BOUNDARY_ELEMENTS,
      'boundaries/include': ['packages/**/*', 'apps/**/*', 'scripts/**/*', 'tests/**/*'],
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
          noWarnOnMultipleProjects: true,
          project: ['./tsconfig.base.json', './packages/*/tsconfig.json', './apps/*/tsconfig.json'],
        },
      },
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: BOUNDARY_POLICIES,
        },
      ],
    },
  },
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    plugins: {
      'jsx-a11y-x': jsxA11y,
      'react-hooks': reactHooks,
    },
    rules: {
      ...jsxA11y.configs.recommended.rules,
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-console': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // Block zod and internal or unstable Base UI entrypoints in @boundui/ui.
    files: ['packages/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'zod',
              message:
                'Do not import zod into @boundui/ui or main web routes; use @boundui/contracts/literals.',
            },
          ],
          patterns: [
            {
              group: ['@base-ui/react/internals/*', '@base-ui/react/unstable-*'],
              message: 'Do not import internal or unstable @base-ui/react entrypoints.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs', '*.mjs', 'apps/web/*.mjs'],
    languageOptions: {
      globals: {
        AbortSignal: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        URL: 'readonly',
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: ['benchmarks/**/*.mjs'],
    languageOptions: {
      globals: {
        AbortSignal: 'readonly',
        Buffer: 'readonly',
        clearTimeout: 'readonly',
        console: 'readonly',
        document: 'readonly',
        fetch: 'readonly',
        getComputedStyle: 'readonly',
        process: 'readonly',
        setTimeout: 'readonly',
        URL: 'readonly',
        window: 'readonly',
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: [
      'scripts/**/*.ts',
      'packages/tokens/src/build-bin.ts',
      'packages/contracts/scripts/**/*.ts',
      'packages/mcp/src/**/*.ts',
      'packages/cli/src/**/*.ts',
    ],
    rules: {
      'no-console': 'off',
    },
  },
  {
    // Enforce @boundui/lint governance rules across the governed web app and CI-verified golden patterns.
    ...recommendedConfig(eslintOptions, boundGuardConfig.rules),
    files: [...boundGuardConfig.governedAppGlobs, 'examples/patterns/**/*.{ts,tsx}'],
    // The Code Checker presets are sample code that must contain the drift the checker finds.
    ignores: ['apps/web/src/data/checker-presets.ts'],
  },
  {
    ...requireBoundSuppressionReasonConfig([
      ...boundGuardConfig.governedAppGlobs,
      'examples/patterns/**/*.{ts,tsx}',
    ]),
    ignores: ['apps/web/src/data/checker-presets.ts'],
  },
  {
    // Combine zod and Base UI bans on main web routes (outside workers/) after recommendedConfig
    // so neither no-restricted-imports entry overrides the other.
    files: ['apps/web/src/**/*.{ts,tsx,astro}'],
    ignores: ['apps/web/src/workers/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'zod',
              message:
                'Do not import zod into @boundui/ui or main web routes; use @boundui/contracts/literals.',
            },
            ...BASE_UI_RESTRICTED_IMPORTS.paths,
          ],
          patterns: [...BASE_UI_RESTRICTED_IMPORTS.patterns],
        },
      ],
    },
  },
  {
    // Keep browser-safe lint core and the /checker/ worker free of zod, schema, and Base UI imports.
    files: ['packages/lint/src/core/**/*.{ts,tsx}', 'apps/web/src/workers/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'zod',
              message: 'Lint core and web workers run in the browser and must not import zod.',
            },
            {
              name: '@boundui/contracts',
              message:
                'Use @boundui/contracts/literals or contracts.json instead of @boundui/contracts in browser-safe code.',
            },
            {
              name: '@boundui/contracts/schemas',
              message:
                'Do not import Zod schemas into browser-safe lint core or web workers; use @boundui/contracts/literals.',
            },
            ...BASE_UI_RESTRICTED_IMPORTS.paths,
          ],
          patterns: [...BASE_UI_RESTRICTED_IMPORTS.patterns],
        },
      ],
    },
  },
  {
    // Keep production source files cohesive and modular.
    files: ['packages/*/src/**/*.{ts,tsx}', 'apps/web/src/**/*.{ts,tsx}'],
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
    },
  },
);
