import { POPOVER_ALIGNS, POPOVER_SIDES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import {
  TRIGGER_STYLE_GUARD,
  key,
  openStateProps,
  opt,
  req,
  triggerProp,
  triggerStyleProps,
  union,
} from './_helpers.js';

export const popoverContract: ComponentContract = {
  id: 'popover',
  displayName: 'Popover',
  group: 'overlays',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/popover',
  backing: { kind: 'base-ui', entries: ['popover'] },
  requiresLabel: false,
  summary:
    'A floating panel anchored to a trigger button for extra details or controls, without blocking the page.',
  whenToUse: 'Use for small forms, filters, or details that the user opens on demand.',
  whenNotToUse:
    'Do not use for plain text hints; use Tooltip. Do not use for tasks that block the page; use Dialog.',
  compileTimeGuards: [
    'trigger is required, so every popover has a focusable button that opens it.',
    'Setting triggerIconOnly requires triggerLabel: string at compile time so icon-only popover triggers are always named.',
    `side accepts only ${union(POPOVER_SIDES)} and align only ${union(POPOVER_ALIGNS)}.`,
    'children is required.',
    TRIGGER_STYLE_GUARD,
  ],
  props: [
    triggerProp('popover', true),
    ...triggerStyleProps('secondary'),
    opt(
      'triggerIconOnly',
      'boolean',
      'Renders the trigger as a square icon-only button; requires triggerLabel.',
      'false',
    ),
    opt(
      'triggerLabel',
      'string',
      'Accessible aria-label on the trigger button (and fallback popup name when title is omitted). Required when triggerIconOnly is true.',
    ),
    opt('title', 'string', 'Heading that names the popover.'),
    opt(
      'side',
      union(POPOVER_SIDES),
      'Preferred side relative to the trigger before collision flipping.',
    ),
    opt('align', union(POPOVER_ALIGNS), 'Alignment along the trigger edge.'),
    ...openStateProps('popover'),
    req('children', 'ReactNode', 'Popover content.'),
  ],
  keyboardMap: [
    key('Enter', 'Toggles the popover from the trigger.'),
    key('Space', 'Toggles the popover from the trigger.'),
    key('Tab', 'Moves focus through the popover content in order.'),
    key('Escape', 'Closes the popover and returns focus to the trigger.'),
  ],
  guidance: [
    {
      doText: 'Give the popover a title when it contains controls.',
      dontText: 'Nest a popover inside another popover.',
    },
  ],
  usageExample: `import { Popover, Switch } from '@boundui/ui';

export function FilterPopover({ aaOnly, onAaOnly }: { aaOnly: boolean; onAaOnly: (v: boolean) => void }) {
  return (
    <Popover title="Filters" trigger="Filters">
      <Switch label="Show AA failures only" checked={aaOnly} onCheckedChange={onAaOnly} />
    </Popover>
  );
}`,
};
