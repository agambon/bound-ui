import { TONES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { opt, req, union } from './_helpers.js';

export const alertContract: ComponentContract = {
  id: 'alert',
  displayName: 'Alert',
  group: 'feedback',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (div with role status or alert)',
  backing: { kind: 'native', element: 'div' },
  requiresLabel: false,
  summary:
    'An inline banner for page or section updates with built-in semantic tone icons. Warning and danger tones use role="alert"; other tones use role="status".',
  whenToUse:
    'Use for messages that stay on the page with its content, such as a summary of a failed import.',
  whenNotToUse:
    'Do not use for quick confirmations that disappear on their own; use a toast. Do not use to ask the user to confirm something; use AlertDialog.',
  compileTimeGuards: [
    'title: string is required, so every alert has a plain text headline.',
    `tone accepts only ${union(TONES)}.`,
  ],
  props: [
    req('title', 'string', 'One sentence headline that states what happened.'),
    opt(
      'tone',
      union(TONES),
      'Status color, built-in 16px semantic tone icon (omitted on neutral), and live region politeness. Warning and danger announce assertively.',
      `'neutral'`,
    ),
    opt('action', 'ReactNode', 'Optional inline action button or link aligned to inline-end.'),
    opt(
      'onDismiss',
      '() => void',
      'When provided, renders an accessible dismiss IconButton with 44px coarse touch target.',
    ),
    opt('children', 'ReactNode', 'Supporting detail or a recovery action.'),
  ],
  keyboardMap: [],
  guidance: [
    {
      doText: 'Lead the title with the outcome and put the fix in the body.',
      dontText: 'Use the danger tone for neutral information to draw attention.',
    },
  ],
  usageExample: `import { Alert, Button } from '@boundui/ui';

export function ImportFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert tone="danger" title="3 rows were not imported.">
      Check the highlighted cells, then try again.
      <Button onClick={onRetry}>Retry import</Button>
    </Alert>
  );
}`,
};
