import { DIALOG_SIZES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import {
  TRIGGER_STYLE_GUARD,
  modalKeys,
  openStateProps,
  opt,
  req,
  triggerProp,
  triggerStyleProps,
  union,
} from './_helpers.js';

export const dialogContract: ComponentContract = {
  id: 'dialog',
  displayName: 'Dialog',
  group: 'overlays',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/dialog',
  backing: { kind: 'base-ui', entries: ['dialog'] },
  replaces: { element: 'dialog' },
  requiresLabel: false,
  summary:
    'A pop-up window for a focused task, with a required heading or accessible label and standardized footer buttons.',
  whenToUse: 'Use for short tasks the user must finish or dismiss before returning to the page.',
  whenNotToUse:
    'Do not use to confirm destructive actions; use AlertDialog. Do not use for side panels with lots of content; use Drawer.',
  compileTimeGuards: [
    'Exactly one of title: string or ariaLabelledBy: string is required; passing both or neither does not compile.',
    `size accepts only ${union(DIALOG_SIZES)}.`,
    'footer takes ActionDescriptor objects, so a dialog can have at most one primary action.',
    "ActionDescriptor is { label: string; onClick?: () => void; type?: 'button' | 'submit'; form?: string; loading?: boolean; disabled?: boolean; closesDialog?: boolean }.",
    TRIGGER_STYLE_GUARD,
  ],
  props: [
    opt(
      'title',
      'string',
      'Visible heading and accessible name. Required unless ariaLabelledBy is set.',
    ),
    opt(
      'ariaLabelledBy',
      'string',
      'Id of an element inside children that names the dialog. Required unless title is set.',
    ),
    ...openStateProps('dialog'),
    opt(
      'size',
      union(DIALOG_SIZES),
      'Panel max-width preset: sm (compact), md (default), or lg (wide forms and previews).',
      `'md'`,
    ),
    opt('description', 'string', 'Supporting sentence linked with aria-describedby.'),
    triggerProp('dialog'),
    ...triggerStyleProps('secondary'),
    opt(
      'footer',
      'DialogFooterProps',
      'Footer actions: { primaryAction?: ActionDescriptor; secondaryAction?: ActionDescriptor; cancelLabel?: string }.',
    ),
    req('children', 'ReactNode', 'Dialog body content.'),
  ],
  keyboardMap: modalKeys('dialog'),
  guidance: [
    {
      doText:
        'Connect validated forms inside children to footer.primaryAction via type: "submit" and form: formId, omitting closesDialog so your submit handler closes controlled open state only when validation passes (trigger still opens and restores focus when open and onOpenChange are controlled).',
      dontText: 'Close the dialog before form validation or an async save has succeeded.',
    },
    {
      doText: 'Keep the dialog to one task with a clear title.',
      dontText: 'Open a dialog from inside another dialog.',
    },
  ],
  usageExample: `import { Dialog, Input } from '@boundui/ui';

export function RenameDialog({ name, onName, onSave }: {
  name: string;
  onName: (v: string) => void;
  onSave: () => void;
}) {
  return (
    <Dialog
      title="Rename token set"
      trigger="Rename"
      footer={{
        primaryAction: { label: 'Save', onClick: onSave, closesDialog: true },
        cancelLabel: 'Cancel',
      }}
    >
      <Input label="Name" value={name} onValueChange={onName} required />
    </Dialog>
  );
}`,
};
