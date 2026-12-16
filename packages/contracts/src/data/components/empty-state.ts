import type { ComponentContract } from '../../schemas/index.js';
import { opt, req } from './_helpers.js';

export const emptyStateContract: ComponentContract = {
  id: 'empty-state',
  displayName: 'EmptyState',
  group: 'feedback',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (native <div>)',
  backing: { kind: 'native', element: 'div' },
  requiresLabel: false,
  summary:
    'A structured empty-view placeholder with an icon, title, explanation, and clear next-step actions.',
  whenToUse:
    'Use when a table, list, search filter, or workspace panel has zero items and needs an obvious recovery or creation step.',
  whenNotToUse:
    'Do not use for error banners or active warnings; use Alert. Do not use while data is still loading; use Skeleton or Spinner.',
  compileTimeGuards: [
    'title: string is required so an empty view never renders as an unexplained blank box.',
    'headingLevel accepts only 2 | 3 | 4 so document outline hierarchy stays valid inside cards and pages.',
  ],
  props: [
    opt('icon', 'ReactNode', 'Optional decorative icon shown above the title.'),
    req('title', 'string', 'Short heading stating what is empty.'),
    opt(
      'description',
      'string',
      'One sentence explaining why the view is empty or what to do next.',
    ),
    opt('action', 'ReactNode', 'Primary recovery or creation action (typically a Button).'),
    opt('secondaryAction', 'ReactNode', 'Optional secondary action placed beside action.'),
    opt(
      'compact',
      'boolean',
      'Reduces vertical padding for inline tables and narrow sidebars.',
      'false',
    ),
    opt(
      'headingLevel',
      '2 | 3 | 4',
      'Heading tag level matching surrounding section hierarchy.',
      '3',
    ),
  ],
  keyboardMap: [],
  guidance: [
    {
      doText: 'Pair zero-results empty states with a single-click Reset filters action.',
      dontText: 'Leave users staring at a dead-end "No data" string without a next action.',
    },
  ],
  usageExample: `import { Button, EmptyState } from '@boundui/ui';

export function NoInvoices({ onReset }: { onReset: () => void }) {
  return (
    <EmptyState
      title="No invoices match your filters"
      description="Clear the status or date filter to see all workspace invoices."
      action={<Button variant="secondary" onClick={onReset}>Reset filters</Button>}
    />
  );
}`,
};
