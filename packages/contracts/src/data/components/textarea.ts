import type { ComponentContract } from '../../schemas/index.js';
import {
  TEXT_CONTROL_GUARDS,
  key,
  opt,
  textControlFormProps,
  textControlLabelProps,
} from './_helpers.js';

export const textareaContract: ComponentContract = {
  id: 'textarea',
  displayName: 'Textarea',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/input rendering a native textarea',
  backing: { kind: 'base-ui', entries: ['input'], note: 'rendering a native textarea' },
  replaces: { element: 'textarea' },
  requiresLabel: true,
  summary: 'A labeled multi-line text box for longer notes, messages, or descriptions.',
  whenToUse:
    'Use for comments, descriptions, and other free text. Wrap it in a Field to add help text or an error.',
  whenNotToUse: 'Do not use for single values such as names or emails; use Input.',
  compileTimeGuards: [
    'rows is a number, so height is set in lines of text rather than pixels.',
    ...TEXT_CONTROL_GUARDS,
  ],
  props: [
    ...textControlLabelProps,
    opt('value', 'string', 'Controlled value.'),
    opt('defaultValue', 'string', 'Initial value when uncontrolled.'),
    opt('onValueChange', '(value: string) => void', 'Called with the new value on every edit.'),
    opt('placeholder', 'string', 'Example input shown while empty.'),
    opt('rows', 'number', 'Visible line count.', '4'),
    opt(
      'showCount',
      'boolean',
      'When true alongside maxLength, displays a live tabular-nums character counter below the textarea.',
      'false',
    ),
    ...textControlFormProps('HTMLTextAreaElement'),
  ],
  keyboardMap: [key('Enter', 'Inserts a new line.')],
  guidance: [
    {
      doText: 'Size rows to the expected answer length.',
      dontText: 'Use a one row textarea where an Input fits.',
    },
    {
      doText: 'Pair maxLength with a description that states the limit.',
      dontText: 'Let text past the limit vanish without telling the user.',
    },
  ],
  usageExample: `import { Field, Textarea } from '@boundui/ui';

export function ReleaseNotes({ notes, onNotes }: { notes: string; onNotes: (v: string) => void }) {
  return (
    <Field description="Markdown is supported, up to 2000 characters.">
      <Textarea
        label="Release notes"
        rows={6}
        maxLength={2000}
        value={notes}
        onValueChange={onNotes}
      />
    </Field>
  );
}`,
};
