import type { ComponentContract } from '../../schemas/index.js';
import {
  FIELD_COMPATIBLE_CONTROLS,
  FIELD_REQUIRED_CONTROLS,
  formatControlList,
  key,
  opt,
  req,
} from './_helpers.js';

const compatibleControls = formatControlList(FIELD_COMPATIBLE_CONTROLS);
const requiredControls = formatControlList(FIELD_REQUIRED_CONTROLS);

export const fieldContract: ComponentContract = {
  id: 'field',
  displayName: 'Field',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/field',
  backing: { kind: 'base-ui', entries: ['field'] },
  requiresLabel: false,
  summary:
    'Adds help text, an error message, and required state around one labeled control, wired up automatically for screen readers.',
  whenToUse: `Wrap an ${compatibleControls} when it needs a description, a validation error, or a required marker.`,
  whenNotToUse:
    'Do not use to add a label; every control already requires its own. Do not wrap more than one control or a ToggleGroup.',
  compileTimeGuards: [
    'Field has no label prop; the wrapped control owns the only label, so a field can never be labeled twice.',
    'error and description are strings, so help and validation messages are always readable text.',
    'required is a boolean that reaches the control as required or aria-required, not just a visual marker.',
  ],
  props: [
    opt('description', 'string', 'Help text linked to the wrapped control with aria-describedby.'),
    opt(
      'error',
      'string',
      'Validation message. Marks the wrapped control aria-invalid and links the message with aria-describedby.',
    ),
    opt(
      'required',
      'boolean',
      `Marks the wrapped ${requiredControls} required and shows a marker next to its label; CheckboxGroup validates selection count in form logic.`,
      'false',
    ),
    req('children', 'ReactNode', 'The single labeled control.'),
  ],
  keyboardMap: [key('Tab', 'Moves focus to the wrapped control.')],
  guidance: [
    {
      doText: 'Write errors that say how to fix the value.',
      dontText: 'Show an error before the user has finished typing.',
    },
    {
      doText: 'Put the label on the control and the help text on the Field.',
      dontText: 'Use placeholder text as the only description of the expected format.',
    },
    {
      doText:
        'Wire React Hook Form with Controller (value, onValueChange, onBlur, ref) and pass fieldState.error?.message to Field error; or use native name props with FormData and useActionState for server actions.',
      dontText:
        'Spread {...register("email")} directly onto @boundui/ui controls (controls emit value-only onValueChange and zero-arg onBlur rather than DOM ChangeEvents).',
    },
  ],
  usageExample: `import { Field, Input } from '@boundui/ui';

export function EmailField({ value, error, onChange }: {
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field description="We send build alerts here." error={error} required>
      <Input
        label="Work email"
        type="email"
        name="email"
        autoComplete="email"
        value={value}
        onValueChange={onChange}
      />
    </Field>
  );
}`,
};
