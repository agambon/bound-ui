import { CARD_PADDINGS, CARD_SURFACES, HEADING_LEVELS } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { opt, req, union } from './_helpers.js';

export const cardContract: ComponentContract = {
  id: 'card',
  displayName: 'Card',
  group: 'data-display',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (semantic section or div)',
  backing: { kind: 'native', element: 'section' },
  requiresLabel: false,
  summary:
    'A bounded surface container with governed padding, elevation, optional heading landmarks, header actions, and a hairline footer.',
  whenToUse:
    'Use to group related metrics, settings, summaries, or actions into a clear visual region on a page.',
  whenNotToUse:
    'Do not use for modal workflows or urgent notifications; use Dialog or Alert instead. Do not nest elevated cards inside other elevated cards.',
  compileTimeGuards: [
    `surface accepts only ${union(CARD_SURFACES)} and padding only ${union(CARD_PADDINGS)}.`,
    `headingLevel accepts only ${HEADING_LEVELS.join(' | ')}, keeping card headings within page hierarchy.`,
    'There is no className or style prop, so card radius, border, surface, and spacing follow the tokens.',
  ],
  props: [
    opt('surface', union(CARD_SURFACES), 'Background surface and shadow treatment.', `'canvas'`),
    opt(
      'padding',
      union(CARD_PADDINGS),
      'Internal spacing scale for the card body and chrome regions.',
      `'md'`,
    ),
    opt('eyebrow', 'string', 'Quiet uppercase category label rendered above title.'),
    opt(
      'icon',
      'ReactNode',
      'Optional decorative leading icon rendered in a subtle token-backed tile beside the heading (aria-hidden).',
    ),
    opt(
      'title',
      'string',
      'Optional heading text. When set, the card renders a section linked to the heading with aria-labelledby.',
    ),
    opt(
      'headingLevel',
      HEADING_LEVELS.join(' | '),
      'HTML heading level rendered when title is provided.',
      '3',
    ),
    opt('description', 'string', 'Supporting line shown beneath the card title.'),
    opt(
      'headerAction',
      'ReactNode',
      'Optional control or badge aligned to the trailing edge of the header row.',
    ),
    opt('footer', 'ReactNode', 'Optional trailing row separated from the body by a top hairline.'),
    req('children', 'ReactNode', 'Main content rendered inside the card body.'),
  ],
  keyboardMap: [],
  guidance: [
    {
      doText:
        'Match headingLevel to the surrounding document outline so heading levels do not skip.',
      dontText:
        'Set title to a decorative label when the card is not a meaningful landmark; omit title for plain containers.',
    },
    {
      doText: 'Use padding="none" when the card wraps a full-bleed Table or media block.',
      dontText:
        'Make an entire Card clickable; put interactive actions in headerAction, footer, or a Link inside.',
    },
    {
      doText:
        'Build danger zones with a standard Card plus a destructive AlertDialog or Button in headerAction, and style nested sub-tiles inside an elevated Card with --bound-surface-subtle.',
      dontText: 'Wrap Card in custom red danger borders or nest elevated Cards inside one another.',
    },
    {
      doText:
        'Reserve headerAction for status Badges or real interactive controls (Button, IconButton, Menu), and pass decorative icons to icon.',
      dontText: 'Place a non-interactive decorative icon inside headerAction.',
    },
  ],
  usageExample: `import { Button, Card } from '@boundui/ui';

export function AuditSummary({ onExport }: { onExport: () => void }) {
  return (
    <Card
      title="Token coverage"
      description="Measured across all governed packages."
      headerAction={
        <Button size="sm" onClick={onExport}>
          Export
        </Button>
      }
      footer={
        <Button variant="primary" onClick={onExport}>
          Run audit
        </Button>
      }
    >
      All four themes pass contrast requirements.
    </Card>
  );
}`,
};
