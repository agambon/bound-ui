import { ICON_BUTTON_VARIANTS, SIZES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { BUTTON_KEYS, opt, req, union } from './_helpers.js';

export const iconButtonContract: ComponentContract = {
  id: 'icon-button',
  displayName: 'IconButton',
  group: 'actions',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/button',
  backing: { kind: 'base-ui', entries: ['button'] },
  requiresLabel: true,
  summary: 'A compact button that shows only an icon and requires a text label for screen readers.',
  whenToUse: 'Use in toolbars, table rows, and dense headers where the icon is widely understood.',
  whenNotToUse:
    'Do not use for the primary action of a view; use Button with a visible label instead.',
  compileTimeGuards: [
    'label: string is required and becomes the aria-label, so an unnamed icon button does not compile.',
    `variant accepts only ${union(ICON_BUTTON_VARIANTS)}; a primary action can never be icon only.`,
    'ARIA state is typed: ariaExpanded and ariaPressed take booleans, ariaControls takes an element id.',
    'icon is required.',
  ],
  props: [
    req('label', 'string', 'Accessible name announced by screen readers.'),
    req('icon', 'ReactNode', 'Icon element rendered inside the button. Mark it aria-hidden.'),
    opt('variant', union(ICON_BUTTON_VARIANTS), 'Visual emphasis.', `'ghost'`),
    opt('size', union(SIZES), 'Control height from the density tokens.', `'md'`),
    opt(
      'loading',
      'boolean',
      'Shows a spinner, sets aria-busy, and keeps keyboard focus while pending.',
      'false',
    ),
    opt('disabled', 'boolean', 'Disables the button.', 'false'),
    opt('type', `'button' | 'submit' | 'reset'`, 'Native HTML button type.', `'button'`),
    opt('form', 'string', 'Associates a submit button with a form id.'),
    opt('name', 'string', 'Form field name submitted in FormData when used as a submit button.'),
    opt('value', 'string', 'Intent value submitted alongside name in FormData.'),
    opt('onClick', '() => void', 'Called when the button is activated.'),
    opt('ariaExpanded', 'boolean', 'Expanded state when controlling a collapsible region.'),
    opt('ariaControls', 'string', 'Id of the controlled region.'),
    opt('ariaPressed', 'boolean', 'Pressed toggle state for stateful icon buttons.'),
    opt('ref', 'Ref<HTMLButtonElement>', 'Ref to the native button element for focus management.'),
  ],
  keyboardMap: BUTTON_KEYS,
  guidance: [
    {
      doText: 'Write label as the action, such as "Delete row".',
      dontText: 'Write label as the icon name, such as "Trash".',
    },
    {
      doText: 'Wrap the button in a Tooltip that repeats the label for pointer users.',
      dontText: 'Rely on the icon alone to explain an uncommon action.',
    },
  ],
  usageExample: `import { IconButton } from '@boundui/ui';
import { TrashIcon } from './icons';

export function DeleteRow({ onDelete }: { onDelete: () => void }) {
  return (
    <IconButton
      label="Delete row"
      variant="destructive"
      icon={<TrashIcon aria-hidden />}
      onClick={onDelete}
    />
  );
}`,
};
