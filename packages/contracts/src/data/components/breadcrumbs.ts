import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const breadcrumbsContract: ComponentContract = {
  id: 'breadcrumbs',
  displayName: 'Breadcrumbs',
  group: 'navigation',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (semantic nav and ordered list)',
  backing: { kind: 'native', element: 'nav' },
  requiresLabel: false,
  summary:
    'Shows the current page inside a hierarchy using a semantic nav landmark, ancestor links, and a current-page item.',
  whenToUse:
    'Use above multi-level detail pages, documentation sections, or settings hierarchies so users can orient themselves and step up levels.',
  whenNotToUse:
    'Do not use as primary site navigation or for multi-step wizards where steps are sequential rather than hierarchical.',
  compileTimeGuards: [
    'items requires an ordered array of BreadcrumbItem records with string labels.',
    'The final item always renders as a non-interactive current-page span with aria-current="page".',
    'There is no className or style prop, so typography, separators, and touch targets follow tokens.',
  ],
  props: [
    req(
      'items',
      'readonly BreadcrumbItem[]',
      'Ordered trail from root to current page. BreadcrumbItem is { label: string; href?: string }.',
    ),
    opt('label', 'string', 'Accessible name of the navigation landmark.', `'Breadcrumb'`),
  ],
  keyboardMap: [
    key(
      'Tab',
      'Moves keyboard focus across linked ancestor items in order, skipping separators and the current page.',
    ),
    key('Enter', 'Follows the focused ancestor link.'),
  ],
  guidance: [
    {
      doText: 'Start from the top-level section and end with the current page title.',
      dontText: 'Make the current page a clickable link to itself.',
    },
    {
      doText:
        'Keep each breadcrumb label short so the trail wraps cleanly on narrow screens, and wire ThemeProvider linkComponent if ancestor links should use client-side routing.',
      dontText: 'Repeat the full site tagline inside the first breadcrumb item.',
    },
  ],
  usageExample: `import { Breadcrumbs } from '@boundui/ui';

export function ComponentTrail() {
  return (
    <Breadcrumbs
      items={[
        { label: 'Home', href: '/' },
        { label: 'Components', href: '/components/' },
        { label: 'Breadcrumbs' },
      ]}
    />
  );
}`,
};
