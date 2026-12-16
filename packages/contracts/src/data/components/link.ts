import { LINK_VARIANTS } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req, union } from './_helpers.js';

export const linkContract: ComponentContract = {
  id: 'link',
  displayName: 'Link',
  group: 'actions',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (semantic anchor)',
  backing: { kind: 'native', element: 'a' },
  requiresLabel: false,
  summary:
    'Navigates to another route or external URL with token colors, focus rings, and safe new-tab cues.',
  whenToUse:
    'Use for inline prose links, navigation lists, and external references that move the user to another URL.',
  whenNotToUse:
    'Do not use to trigger in-place state changes or submit forms; use Button. For link destinations that need button emphasis, use LinkButton.',
  compileTimeGuards: [
    'href is required, so an anchor without a real destination does not compile.',
    `variant accepts only ${union(LINK_VARIANTS)} from @boundui/contracts/literals.`,
    `ariaCurrent accepts only 'page', preventing misspelled ARIA tokens.`,
    'children is required, so an unlabeled anchor does not compile.',
    'There is no className or style prop, so link colors and underlines stay tied to the design tokens.',
  ],
  props: [
    req('href', 'string', 'Destination URL or route path.'),
    opt('variant', union(LINK_VARIANTS), 'Visual prominence of the link.', `'inline'`),
    opt(
      'external',
      'boolean',
      'Opens in a new tab with noopener noreferrer, a decorative arrow cue, and a visually hidden new-tab notice. Always renders a native anchor.',
      'false',
    ),
    opt('ariaCurrent', `'page'`, 'Marks the link as the active route in a navigation list.'),
    req('children', 'ReactNode', 'Visible link label.'),
  ],
  keyboardMap: [
    key('Tab', 'Moves keyboard focus to and from the link.'),
    key('Enter', 'Follows the link destination.'),
  ],
  guidance: [
    {
      doText:
        'Write link text that explains the destination out of context, such as "Token manifest".',
      dontText: 'Use vague labels such as "Click here" or "Read more".',
    },
    {
      doText:
        'Set external for off-site destinations that open a new tab so rel and screen reader cues stay automatic.',
      dontText: 'Open internal routes in a new tab unless the user would lose unsaved work.',
    },
    {
      doText:
        'Provide a router adapter via ThemeProvider linkComponent (accepting BoundLinkRenderProps: href, className, target, rel, aria-current, aria-label, children) for client-side routing on relative routes; scheme URLs such as mailto:, tel:, and https:// bypass the adapter automatically.',
      dontText: 'Wrap Link inside another anchor or attach onClick handlers to fake navigation.',
    },
  ],
  usageExample: `import { Link } from '@boundui/ui';

export function DocsNote() {
  return (
    <p>
      Review the <Link href="/tokens/">token catalog</Link> or read the{' '}
      <Link href="https://www.w3.org/WAI/WCAG22/quickref/" external>
        WCAG 2.2 quick reference
      </Link>
      .
    </p>
  );
}`,
};
