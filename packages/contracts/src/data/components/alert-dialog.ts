import { ALERT_DIALOG_CONFIRM_VARIANTS } from '../../literals/index.js';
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

export const alertDialogContract: ComponentContract = {
  id: 'alert-dialog',
  displayName: 'AlertDialog',
  group: 'overlays',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/alert-dialog',
  backing: { kind: 'base-ui', entries: ['alert-dialog'] },
  requiresLabel: false,
  summary:
    'A confirmation pop-up for destructive or irreversible actions, with loading and error states built in.',
  whenToUse: 'Use before deleting data, revoking access, or any action that cannot be undone.',
  whenNotToUse:
    'Do not use for routine confirmations that can be undone; act immediately and offer Undo in a toast.',
  compileTimeGuards: [
    'title, description, confirmLabel, and cancelLabel are all required strings.',
    `confirmVariant accepts only ${union(ALERT_DIALOG_CONFIRM_VARIANTS)}.`,
    'onConfirm may return a Promise; the dialog stays open and locked until it finishes.',
    TRIGGER_STYLE_GUARD,
  ],
  props: [
    ...openStateProps('alert dialog'),
    req('title', 'string', 'Question that names the action, such as "Delete 3 tokens?".'),
    req('description', 'string', 'Consequence of confirming.'),
    req('confirmLabel', 'string', 'Label of the confirm button. Repeat the verb from the title.'),
    opt(
      'confirmVariant',
      union(ALERT_DIALOG_CONFIRM_VARIANTS),
      'Visual tone of the confirm action: destructive for irreversible deletes or primary for high-stakes non-destructive actions.',
      `'destructive'`,
    ),
    req('cancelLabel', 'string', 'Label of the cancel button.'),
    req(
      'onConfirm',
      '() => void | Promise<void>',
      'Runs the action. A rejected Promise keeps the dialog open and renders error.message inline (or a fallback message for non-Error rejections).',
    ),
    triggerProp('alert dialog'),
    ...triggerStyleProps('destructive'),
  ],
  keyboardMap: [
    key('Tab', 'Moves focus between Cancel and the confirm button; focus starts on Cancel.'),
    key('Shift+Tab', 'Moves focus backward between the two buttons.'),
    key('Enter', 'Activates the focused button.'),
    key('Escape', 'Cancels and closes the dialog, except while onConfirm is pending.'),
  ],
  guidance: [
    {
      doText: 'Name the exact object and count in the title.',
      dontText: 'Ask "Are you sure?" without saying what will happen.',
    },
    {
      doText: 'Return the Promise from onConfirm so double submits are blocked.',
      dontText: 'Fire the request and close the dialog before it resolves.',
    },
  ],
  usageExample: `import { AlertDialog } from '@boundui/ui';

export function DeleteTokens({ count, onDelete }: { count: number; onDelete: () => Promise<void> }) {
  return (
    <AlertDialog
      title={\`Delete \${count} tokens?\`}
      description="Components that reference them will fall back to defaults."
      confirmLabel="Delete tokens"
      cancelLabel="Keep tokens"
      onConfirm={onDelete}
      trigger="Delete tokens"
    />
  );
}`,
};
