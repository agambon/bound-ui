import type { ComponentContract } from '../../schemas/index.js';
import { key, req } from './_helpers.js';

export const tooltipContract: ComponentContract = {
  id: 'tooltip',
  displayName: 'Tooltip',
  group: 'overlays',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/tooltip',
  backing: { kind: 'base-ui', entries: ['tooltip'] },
  requiresLabel: false,
  summary: 'A short plain text hint shown when the user hovers over or focuses its trigger.',
  whenToUse: 'Use to name icon buttons or reveal a full value that is truncated.',
  whenNotToUse:
    'Do not put essential information in a tooltip; touch users cannot hover. Do not place links or buttons inside.',
  compileTimeGuards: [
    'content is string only, so interactive elements inside a tooltip do not compile.',
    'children is required, so every tooltip has a trigger.',
  ],
  props: [
    req('content', 'string', 'Hint text. One short sentence or phrase.'),
    req(
      'children',
      'ReactNode',
      'Trigger such as an IconButton or truncated text. Text and other non interactive children become a Tab stop so keyboard users can reach the hint.',
    ),
  ],
  keyboardMap: [
    key('Tab', 'Focusing the trigger shows the tooltip.'),
    key('Escape', 'Hides the tooltip while focus stays on the trigger.'),
  ],
  guidance: [
    {
      doText: 'Repeat the IconButton label so pointer users see it.',
      dontText: 'Wrap a disabled control; it cannot receive focus.',
    },
    {
      doText:
        'Wrap one focusable control, or plain text that the tooltip turns into a single Tab stop.',
      dontText: 'Wrap a group of controls or a link list; only one trigger can own the hint.',
    },
  ],
  usageExample: `import { IconButton, Tooltip } from '@boundui/ui';
import { CopyIcon } from './icons';

export function CopyToken({ onCopy }: { onCopy: () => void }) {
  return (
    <Tooltip content="Copy token name">
      <IconButton label="Copy token name" icon={<CopyIcon aria-hidden />} onClick={onCopy} />
    </Tooltip>
  );
}`,
};
