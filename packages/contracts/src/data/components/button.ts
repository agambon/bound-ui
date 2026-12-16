import { BUTTON_VARIANTS, SIZES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { BUTTON_KEYS, opt, req, union } from './_helpers.js';

export const buttonContract: ComponentContract = {
  id: 'button',
  displayName: 'Button',
  group: 'actions',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/button',
  backing: { kind: 'base-ui', entries: ['button'] },
  replaces: { element: 'button' },
  requiresLabel: false,
  summary: 'Triggers an action in place, such as saving a form or opening a dialog.',
  whenToUse:
    'Use for any action that changes something or opens a dialog, menu, or panel on the current page.',
  whenNotToUse:
    'Do not use to go to another URL; render a link instead. For actions shown only as an icon, use IconButton.',
  compileTimeGuards: [
    `variant accepts only ${union(BUTTON_VARIANTS)} from @boundui/contracts/literals.`,
    `size accepts only ${union(SIZES)}.`,
    'children is required, so a button without a visible label does not compile.',
    'onClick takes no event argument, which keeps DOM event handling inside the component.',
    'ARIA state is typed: ariaExpanded and ariaPressed take booleans, ariaControls takes an element id.',
    'There is no className or style prop, so styling stays tied to the design tokens.',
  ],
  props: [
    opt('variant', union(BUTTON_VARIANTS), 'Visual emphasis of the action.', `'secondary'`),
    opt('size', union(SIZES), 'Control height from the density tokens.', `'md'`),
    opt(
      'fullWidth',
      'boolean',
      'Stretches the button to fill its container width, such as inside a narrow form or dialog.',
      'false',
    ),
    opt(
      'loading',
      'boolean',
      'Shows a spinner, sets aria-busy, and ignores clicks while true.',
      'false',
    ),
    opt('disabled', 'boolean', 'Disables the button.', 'false'),
    opt('type', `'button' | 'submit' | 'reset'`, 'Native button type.', `'button'`),
    opt(
      'form',
      'string',
      'Id of the form this button submits or resets, for buttons rendered outside the form, such as in a Dialog footer.',
    ),
    opt(
      'name',
      'string',
      'Form field name sent with FormData when this submit button activates the form.',
    ),
    opt(
      'value',
      'string',
      'Intent value submitted alongside name in FormData (for example "draft" or "publish").',
    ),
    opt('onClick', '() => void', 'Called when the button is activated.'),
    opt(
      'ariaExpanded',
      'boolean',
      'Sets aria-expanded when the button shows or hides a region, such as a disclosure.',
    ),
    opt('ariaControls', 'string', 'Id of the region the button shows, hides, or updates.'),
    opt(
      'ariaPressed',
      'boolean',
      'Sets aria-pressed for a standalone on and off toggle. Use ToggleGroup for a set of options.',
    ),
    opt('ref', 'Ref<HTMLButtonElement>', 'Ref to the native button element for focus management.'),
    req('children', 'ReactNode', 'Visible label.'),
  ],
  keyboardMap: BUTTON_KEYS,
  guidance: [
    {
      doText: 'Use one primary button per view for the main action.',
      dontText: 'Place two primary buttons side by side.',
    },
    {
      doText: 'Use the destructive variant for actions that delete or revoke.',
      dontText: 'Signal danger with a custom red color.',
    },
    {
      doText: 'Set loading while an async action runs so repeat clicks are ignored.',
      dontText: 'Disable the button without explaining why.',
    },
  ],
  usageExample: `import { Button } from '@boundui/ui';

export function SaveBar({ saving, onSave }: { saving: boolean; onSave: () => void }) {
  return (
    <Button variant="primary" loading={saving} onClick={onSave}>
      Save changes
    </Button>
  );
}`,
};
