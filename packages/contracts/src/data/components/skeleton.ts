import { SIZES, SKELETON_LINES, SKELETON_SHAPES, SKELETON_WIDTHS } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { opt, union } from './_helpers.js';

export const skeletonContract: ComponentContract = {
  id: 'skeleton',
  displayName: 'Skeleton',
  group: 'feedback',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (semantic loading placeholder div)',
  backing: { kind: 'native', element: 'div' },
  requiresLabel: false,
  summary:
    'A preset-only loading placeholder that reserves the shape of incoming text, media blocks, or avatars while data loads.',
  whenToUse:
    'Use inside cards, tables, or detail views while content is fetching so the layout holds its shape without shifting when real data arrives.',
  whenNotToUse:
    'Do not use for indeterminate inline actions where no layout silhouette exists; use Spinner instead. Do not use when completion percentage is known; use Progress.',
  compileTimeGuards: [
    `shape accepts only ${union(SKELETON_SHAPES)}, size only ${union(SIZES)}, and width only ${union(SKELETON_WIDTHS)}.`,
    `lines accepts only ${SKELETON_LINES.join(' | ')}, keeping multi-line text placeholders bounded.`,
    'There is no className, style, or arbitrary pixel width or height prop, so every placeholder stays aligned to governed tokens.',
  ],
  props: [
    opt(
      'shape',
      union(SKELETON_SHAPES),
      'Silhouette geometry of the placeholder. Text renders line bars, block renders rectangular regions, and circle renders square round avatars.',
      `'text'`,
    ),
    opt('size', union(SIZES), 'Governed height or diameter scale for the chosen shape.', `'md'`),
    opt(
      'width',
      union(SKELETON_WIDTHS),
      'Preset inline width for text and block shapes. Ignored for circle, which stays square.',
      `'full'`,
    ),
    opt(
      'lines',
      SKELETON_LINES.join(' | '),
      'Number of stacked bars rendered when shape is text. When greater than 1, the final line shortens to three-quarters width.',
      '1',
    ),
    opt(
      'animated',
      'boolean',
      'Applies a calm opacity pulse that stops automatically under prefers-reduced-motion.',
      'true',
    ),
    opt(
      'label',
      'string',
      'Optional loading status text announced in a role="status" live region. Omit when composing multiple placeholders inside one aria-busy container.',
    ),
  ],
  keyboardMap: [],
  guidance: [
    {
      doText:
        'Compose multiple unlabeled Skeleton shapes inside a container with aria-busy="true" and one status announcement rather than announcing every bar.',
      dontText:
        'Pass label to every Skeleton in a loading list, which repeats status announcements for screen reader users.',
    },
    {
      doText:
        'Match shape, size, and lines to the real content that will replace the placeholder so the page does not jump on load.',
      dontText:
        'Use Skeleton for error states or empty results; switch to Alert or plain empty-state copy once loading finishes.',
    },
  ],
  usageExample: `import { Card, Skeleton } from '@boundui/ui';

export function ProfileCardSkeleton() {
  return (
    <Card>
      <Skeleton shape="circle" size="md" label="Loading profile" />
      <Skeleton shape="text" size="lg" width="half" />
      <Skeleton shape="text" size="sm" lines={3} />
    </Card>
  );
}`,
};
