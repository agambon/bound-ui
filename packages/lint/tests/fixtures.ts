import { PROTECTED_TOKEN_NAMES, SCOPED_TOKEN_NAMES } from '@boundui/tokens';
import {
  createLintContext,
  type MinimalTokenManifest,
  type BoundLintRuleOptions,
} from '../src/core/index.js';

/** The canonical token registry, so tests break if rules drift from actual token names. */
export const manifest: MinimalTokenManifest = {
  prefix: '--bound-',
  tokens: [
    ...PROTECTED_TOKEN_NAMES.map((name) => ({ name, tier: 'protected' as const })),
    ...SCOPED_TOKEN_NAMES.map((name) => ({ name, tier: 'scoped' as const })),
  ],
};

export const componentMap = {
  button: { component: 'Button', importPath: '@boundui/ui' },
  input: { component: 'Input', importPath: '@boundui/ui' },
  textarea: { component: 'Textarea', importPath: '@boundui/ui' },
  select: { component: 'Select', importPath: '@boundui/ui' },
  dialog: { component: 'Dialog', importPath: '@boundui/ui' },
} as const;

export const protectedTokenGlobs = ['packages/tokens/src/protected/**'];

export const context = createLintContext(manifest, componentMap, { protectedTokenGlobs });

export const ruleOptions: BoundLintRuleOptions = {
  tokensManifest: manifest,
  componentMap,
  protectedTokenGlobs,
};
