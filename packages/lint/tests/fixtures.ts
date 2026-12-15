import { PROTECTED_TOKEN_NAMES, SCOPED_TOKEN_NAMES } from '@bound/tokens';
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
  button: { component: 'Button', importPath: '@bound/ui' },
  input: { component: 'Input', importPath: '@bound/ui' },
  textarea: { component: 'Textarea', importPath: '@bound/ui' },
  select: { component: 'Select', importPath: '@bound/ui' },
  dialog: { component: 'Dialog', importPath: '@bound/ui' },
} as const;

export const protectedTokenGlobs = ['packages/tokens/src/protected/**'];

export const context = createLintContext(manifest, componentMap, { protectedTokenGlobs });

export const ruleOptions: BoundLintRuleOptions = {
  tokensManifest: manifest,
  componentMap,
  protectedTokenGlobs,
};
