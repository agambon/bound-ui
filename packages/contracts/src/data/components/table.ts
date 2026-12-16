import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const tableContract: ComponentContract = {
  id: 'table',
  displayName: 'Table',
  group: 'data-display',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (semantic table)',
  backing: { kind: 'native', element: 'table' },
  replaces: { element: 'table' },
  requiresLabel: false,
  summary:
    'A styled data table that stays keyboard scrollable on narrow screens. Supply your own rows or connect @tanstack/react-table.',
  whenToUse: 'Use for tabular data that users scan, sort, and compare across columns.',
  whenNotToUse: 'Do not use for page layout or for a single column list.',
  compileTimeGuards: [
    'caption is a string, so the table name is plain text.',
    'There is no className or style prop, so row height and padding follow the density tokens.',
  ],
  props: [
    opt('caption', 'string', 'Visible caption that names the table for assistive technology.'),
    opt('stickyHeader', 'boolean', 'Keeps the header row visible while the body scrolls.', 'false'),
    req('children', 'ReactNode', 'thead and tbody elements.'),
  ],
  keyboardMap: [
    key(
      'Tab',
      'Focuses the scrollable table region, then moves through interactive cells, such as consumer-supplied sort buttons and row actions, in reading order.',
    ),
    key('Arrow keys', 'Scroll the table region while it has focus.'),
    key(
      'Enter',
      'Activates a focused control inside a header or cell; sorting and aria-sort updates are supplied by the consumer rather than built into Table.',
    ),
  ],
  guidance: [
    {
      doText: 'Use th with scope="col" for headers and put sort controls inside them as buttons.',
      dontText: 'Make whole rows clickable without a focusable control.',
    },
    {
      doText: 'Right align numeric columns so digits line up.',
      dontText: 'Truncate values without a way to see them in full.',
    },
  ],
  usageExample: `import { Table } from '@boundui/ui';

export function ContrastTable({ rows }: { rows: readonly { id: string; pair: string; ratio: number }[] }) {
  return (
    <Table caption="Contrast pairs" stickyHeader>
      <thead>
        <tr>
          <th scope="col">Pair</th>
          <th scope="col">WCAG ratio</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <td>{row.pair}</td>
            <td>{row.ratio.toFixed(2)}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}`,
};
