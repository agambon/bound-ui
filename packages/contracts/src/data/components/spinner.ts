import { SIZES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { opt, req, union } from './_helpers.js';

export const spinnerContract: ComponentContract = {
  id: 'spinner',
  displayName: 'Spinner',
  group: 'feedback',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (semantic status span)',
  backing: { kind: 'native', element: 'span' },
  requiresLabel: true,
  summary:
    'An inline loading indicator with a spinning ring and a required status label inside a role="status" live region.',
  whenToUse:
    'Use when a section, panel, or inline action is waiting for work with an unknown duration.',
  whenNotToUse:
    'Do not use when completion percentage is known; use Progress instead. Do not use when the incoming layout shape is known and reserving space prevents layout shift; use Skeleton. Do not place inside a button when Button loading already covers the pending state.',
  compileTimeGuards: [
    'label: string is required, so a spinner without a status label does not compile.',
    `size accepts only ${union(SIZES)}, mapped to the icon size and text scale tokens.`,
    'There is no className or style prop, so motion speed and reduced-motion fallbacks stay governed.',
  ],
  props: [
    req(
      'label',
      'string',
      'Status text placed inside the role="status" container and shown beside the ring unless hidden.',
    ),
    opt(
      'labelHidden',
      'boolean',
      'Visually hides the label while keeping it available to screen readers.',
      'false',
    ),
    opt('size', union(SIZES), 'Diameter of the spinning ring and size of the label text.', `'md'`),
  ],
  keyboardMap: [],
  guidance: [
    {
      doText:
        'Write a concrete status label such as "Loading invoices" so screen reader users know what is pending.',
      dontText:
        'Hide the label unless surrounding visible copy already states that the region is loading.',
    },
    {
      doText:
        'Mount the spinner inside a persistent polite live region when toggling loading states dynamically, because some screen reader and browser pairs only announce text added to an existing region.',
      dontText:
        'Use an oversized spinner to block an entire page when only one card or table is refreshing.',
    },
  ],
  usageExample: `import { Spinner } from '@boundui/ui';

export function LoadingReport() {
  return <Spinner label="Loading contrast report" size="md" />;
}`,
};
