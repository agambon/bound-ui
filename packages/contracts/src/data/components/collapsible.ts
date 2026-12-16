import type { ComponentContract } from '../../schemas/index.js';
import { key, openStateProps, opt, req, triggerProp } from './_helpers.js';

export const collapsibleContract: ComponentContract = {
  id: 'collapsible',
  displayName: 'Collapsible',
  group: 'navigation',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/collapsible',
  backing: { kind: 'base-ui', entries: ['collapsible'] },
  replaces: { element: 'details' },
  requiresLabel: false,
  summary:
    'A single disclosure button that expands and collapses an inline panel of extra details.',
  whenToUse:
    'Use for one optional block of secondary information, such as advanced settings or build logs, that stays tucked away until needed.',
  whenNotToUse:
    'Do not use for multiple stacked sections that coordinate open state; use Accordion. Do not use for floating panels; use Popover.',
  compileTimeGuards: [
    'trigger and children are required, so every disclosure has both a button label and panel content.',
    'The component renders its own button element, preventing invalid nested interactive buttons.',
    'There is no className or style prop, so trigger spacing, borders, and animation follow the design tokens.',
  ],
  props: [
    triggerProp('collapsible', true),
    ...openStateProps('collapsible'),
    opt('disabled', 'boolean', 'Disables the disclosure button so the panel cannot toggle.'),
    opt(
      'keepMounted',
      'boolean',
      'Keep hidden panel content mounted in the DOM for search indexing, crawling, or state preservation.',
      'false',
    ),
    req('children', 'ReactNode', 'Panel content revealed when the collapsible is open.'),
  ],
  keyboardMap: [
    key('Enter', 'Toggles the collapsible panel.'),
    key('Space', 'Toggles the collapsible panel.'),
  ],
  guidance: [
    {
      doText:
        'Write a trigger label that names what the panel reveals, such as "Show build details".',
      dontText:
        'Pass a Button element inside trigger, because Collapsible already renders its own button.',
    },
  ],
  usageExample: `import { Collapsible } from '@boundui/ui';

export function BuildLogsDisclosure() {
  return (
    <Collapsible trigger="Show build details">
      All packages passed typecheck, lint, and unit verification.
    </Collapsible>
  );
}`,
};
