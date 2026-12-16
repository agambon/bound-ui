import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const paginationContract: ComponentContract = {
  id: 'pagination',
  displayName: 'Pagination',
  group: 'navigation',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (semantic nav with page links or buttons)',
  backing: { kind: 'native', element: 'nav' },
  requiresLabel: false,
  summary:
    'Moves across multi-page datasets with compact ellipsis ranges, boundary-aware controls, and button or link modes.',
  whenToUse:
    'Use for paged tables, search results, and directories where users jump to specific pages or step forward and backward.',
  whenNotToUse:
    'Do not use for switching between unrelated sections of the same record; use Tabs. For a handful of items that fit on one screen, show all items without paging.',
  compileTimeGuards: [
    'page and totalPages are required numbers and clamp cleanly to valid 1-based bounds.',
    'PaginationProps is a discriminated union requiring exactly one of onPageChange (button mode) or hrefForPage (link mode), so dead or ambiguous pagination does not compile.',
    'onPageChange receives the target page number directly instead of a DOM event.',
    'hrefForPage switches every active page control to a semantic anchor that respects ThemeProvider linkComponent for relative routes and bypasses it for scheme-qualified URLs.',
    'There is no className or style prop, so tabular digits and touch targets stay governed by tokens.',
  ],
  props: [
    req(
      'page',
      'number',
      'Current 1-based page number. Values outside 1 to totalPages are clamped automatically.',
    ),
    req('totalPages', 'number', 'Total number of available pages. Values below 1 clamp to 1.'),
    opt(
      'onPageChange',
      '(page: number) => void',
      'Called with the selected page number in button mode. Required unless hrefForPage is provided; mutually exclusive with hrefForPage.',
    ),
    opt(
      'hrefForPage',
      '(page: number) => string',
      'Returns the destination URL for a page to render semantic anchor links instead of buttons. Required unless onPageChange is provided; mutually exclusive with onPageChange.',
    ),
    opt('label', 'string', 'Accessible name of the navigation landmark.', `'Pagination'`),
    opt(
      'siblingCount',
      'number',
      'Number of page numbers shown on each side of the current page before ellipsis.',
      '1',
    ),
  ],
  keyboardMap: [
    key('Tab', 'Moves focus through enabled Previous, page number, and Next controls.'),
    key('Enter', 'Activates the focused page button or follows the focused page link.'),
    key('Space', 'Activates the focused page button in button mode.'),
  ],
  guidance: [
    {
      doText:
        'Pass hrefForPage for server-rendered or URL-backed lists so users can open pages in new tabs and share links.',
      dontText: 'Use button mode for public archives when each page has a real URL.',
    },
    {
      doText: 'Keep siblingCount at 1 for compact toolbars so the control count stays predictable.',
      dontText: 'Render dozens of individual page buttons without ellipsis truncation.',
    },
  ],
  usageExample: `import { useState } from 'react';
import { Pagination } from '@boundui/ui';

export function ResultsPager() {
  const [page, setPage] = useState(1);
  return <Pagination page={page} totalPages={20} onPageChange={setPage} />;
}`,
};
