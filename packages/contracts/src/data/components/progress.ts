import { PROGRESS_TONES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { opt, req, union } from './_helpers.js';

export const progressContract: ComponentContract = {
  id: 'progress',
  displayName: 'Progress',
  group: 'feedback',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/progress',
  backing: { kind: 'base-ui', entries: ['progress'] },
  replaces: { element: 'progress' },
  requiresLabel: true,
  summary:
    'A linear bar that communicates task completion percentage or ongoing indeterminate work.',
  whenToUse:
    'Use for file uploads, multi-step imports, or long background jobs where linear completion status helps orient the user.',
  whenNotToUse:
    'Do not use for compact inline loading inside a button; use Button loading or Spinner. Do not use to reserve the shape of loading cards or text blocks; use Skeleton. Do not use for user-editable values; use Slider.',
  compileTimeGuards: [
    'label: string is required, so every progress bar exposes an accessible name.',
    'value is required as number | null so indeterminate progress is declared explicitly with null.',
    `tone accepts only ${union(PROGRESS_TONES)}, mapped to governed fill and status foreground tokens.`,
  ],
  props: [
    req('label', 'string', 'Accessible name of the progress bar, linked through aria-labelledby.'),
    opt(
      'labelHidden',
      'boolean',
      'Visually hides only the label while keeping it for assistive technology. showValue stays visible unless showValue={false} is also set.',
      'false',
    ),
    req(
      'value',
      'number | null',
      'Current progress between 0 and max, or null for an indeterminate bar.',
    ),
    opt('max', 'number', 'Maximum value that represents 100 percent completion.', '100'),
    opt(
      'showValue',
      'boolean',
      'Displays the formatted percentage beside the label when determinate.',
      'true',
    ),
    opt(
      'tone',
      union(PROGRESS_TONES),
      'Semantic fill color of the progress indicator.',
      `'default'`,
    ),
  ],
  keyboardMap: [],
  guidance: [
    {
      doText: 'Pass null for value until total work is known, then switch to a determinate number.',
      dontText:
        'Rely on tone color alone to communicate an error or warning; pair with text or Alert.',
    },
  ],
  usageExample: `import { Progress } from '@boundui/ui';

export function UploadProgress({ percent }: { percent: number | null }) {
  return (
    <Progress
      label="Uploading token manifest"
      value={percent}
      tone={percent === 100 ? 'success' : 'default'}
    />
  );
}`,
};
