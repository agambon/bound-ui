import { BUTTON_VARIANTS, SIZES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req, union } from './_helpers.js';

export const linkButtonContract: ComponentContract = {
  id: 'link-button',
  displayName: 'LinkButton',
  group: 'actions',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (semantic anchor styled as Button)',
  backing: { kind: 'native', element: 'a' },
  requiresLabel: false,
  summary:
    'Navigates to another URL while sharing Button chrome, sizes, and emphasis tokens for primary calls to action.',
  whenToUse:
    'Use for prominent navigation calls to action such as hero links, toolbar links, or "View all" actions that lead to another URL.',
  whenNotToUse:
    'Do not use for in-place actions, form submissions, or dialogs; use Button. For inline prose links, use Link.',
  compileTimeGuards: [
    'href is required, so a button-styled link always carries a real destination URL.',
    `variant accepts only ${union(BUTTON_VARIANTS)} from @boundui/contracts/literals, matching Button.`,
    `size accepts only ${union(SIZES)}, keeping height locked to the density tokens.`,
    `ariaCurrent accepts only 'page', preventing misspelled ARIA tokens.`,
    'children is required, so an unlabeled link button does not compile.',
    'There is no className or style prop, so styling always matches Button tokens.',
  ],
  props: [
    req('href', 'string', 'Destination URL or route path.'),
    opt('variant', union(BUTTON_VARIANTS), 'Visual emphasis shared with Button.', `'secondary'`),
    opt('size', union(SIZES), 'Control height from the density tokens.', `'md'`),
    opt('fullWidth', 'boolean', 'Stretches the link button to fill its container width.', 'false'),
    opt(
      'external',
      'boolean',
      'Opens in a new tab with noopener noreferrer, a decorative arrow cue, and a visually hidden new-tab notice. Always renders a native anchor.',
      'false',
    ),
    opt('ariaCurrent', `'page'`, 'Marks the current page link in navigation.'),
    req('children', 'ReactNode', 'Visible label.'),
  ],
  keyboardMap: [
    key('Tab', 'Moves keyboard focus to and from the link button.'),
    key('Enter', 'Follows the destination URL. Links do not activate on Space.'),
  ],
  guidance: [
    {
      doText: 'Use LinkButton when a navigation link needs visual parity beside a Button.',
      dontText: 'Use a Button with window.location or router.push when an anchor URL exists.',
    },
    {
      doText: 'Reserve variant="primary" for the single main call to action in a section.',
      dontText: 'Style inline body links as LinkButton inside running prose.',
    },
    {
      doText:
        'Provide a router adapter via ThemeProvider linkComponent so relative LinkButton routes use client-side navigation while scheme-qualified and external URLs stay native anchors.',
      dontText: 'Drop className in a custom linkComponent adapter, which strips Button styling.',
    },
  ],
  usageExample: `import { LinkButton } from '@boundui/ui';

export function HeroActions() {
  return (
    <div>
      <LinkButton href="/components/" variant="primary" size="lg">
        Browse components
      </LinkButton>
      <LinkButton href="https://example.com/docs" variant="secondary" external>
        Read the docs
      </LinkButton>
    </div>
  );
}`,
};
