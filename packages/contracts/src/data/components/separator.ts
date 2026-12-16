import { ORIENTATIONS } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { opt, union } from './_helpers.js';

export const separatorContract: ComponentContract = {
  id: 'separator',
  displayName: 'Separator',
  group: 'data-display',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/separator',
  backing: { kind: 'base-ui', entries: ['separator'] },
  replaces: { element: 'hr' },
  requiresLabel: false,
  summary:
    'A horizontal or vertical hairline rule that divides related content, with an opt-in decorative mode for purely visual breaks.',
  whenToUse:
    'Use to separate distinct sections of a form, menu, toolbar row, or stacked content column.',
  whenNotToUse:
    'Do not use solely to add vertical space between paragraphs; use layout gap tokens instead.',
  compileTimeGuards: [
    `orientation accepts only ${union(ORIENTATIONS)}, matching ARIA separator orientation semantics.`,
    'There is no className or style prop, so hairline weight and border color follow the design tokens.',
  ],
  props: [
    opt(
      'orientation',
      union(ORIENTATIONS),
      'Axis along which the hairline is drawn and announced.',
      `'horizontal'`,
    ),
    opt(
      'decorative',
      'boolean',
      'Marks the divider as purely visual using role="none" so assistive technology skips it.',
      'false',
    ),
  ],
  keyboardMap: [],
  guidance: [
    {
      doText:
        'Leave decorative at false when the divider marks a meaningful thematic break for screen reader users.',
      dontText:
        'Use raw hr elements in governed views; use Separator so horizontal and vertical hairlines share one token.',
    },
    {
      doText:
        'Use orientation="vertical" inside flex rows where adjacent controls or metadata need a subtle divider.',
      dontText: 'Stack multiple separators back to back between adjacent bordered cards.',
    },
  ],
  usageExample: `import { Separator } from '@boundui/ui';

export function SettingsGroups() {
  return (
    <div>
      <p>Account preferences</p>
      <Separator />
      <p>Notification defaults</p>
    </div>
  );
}`,
};
