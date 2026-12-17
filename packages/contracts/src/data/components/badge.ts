import { TONES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { opt, req, union } from './_helpers.js';

export const badgeContract: ComponentContract = {
  id: 'badge',
  displayName: 'Badge',
  group: 'data-display',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (semantic span)',
  backing: { kind: 'native', element: 'span' },
  requiresLabel: false,
  summary: 'A short, non-interactive label that shows a status or a count.',
  whenToUse:
    'Use beside a heading, table cell, or list item to mark status such as Beta or Failed.',
  whenNotToUse:
    'Do not use as a button or removable filter chip, because badges cannot receive focus; use TagGroup for removable chips. Keep it to a word or two, not a sentence.',
  compileTimeGuards: [
    `tone accepts only ${union(TONES)}, each mapped to the status color tokens.`,
    'children is required.',
  ],
  props: [
    opt('tone', union(TONES), 'Status color pairing from the status tokens.', `'neutral'`),
    req('children', 'ReactNode', 'One or two words of text.'),
  ],
  keyboardMap: [],
  guidance: [
    {
      doText: 'Keep the text to one or two words.',
      dontText: 'Rely on tone color alone; the text must carry the meaning.',
    },
  ],
  usageExample: `import { Badge } from '@boundui/ui';

export function BuildStatus({ passed }: { passed: boolean }) {
  return <Badge tone={passed ? 'success' : 'danger'}>{passed ? 'Passed' : 'Failed'}</Badge>;
}`,
};
