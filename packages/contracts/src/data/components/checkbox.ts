import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const checkboxContract: ComponentContract = {
  id: 'checkbox',
  displayName: 'Checkbox',
  group: 'form-controls',
  importPath: '@bound/ui',
  baseUiPrimitive: '@base-ui/react/checkbox',
  backing: { kind: 'base-ui', entries: ['checkbox'] },
  replaces: { element: 'input', inputTypes: ['checkbox'] },
  requiresLabel: true,
  summary: 'A labeled checkbox for turning an option on or off before submitting a form.',
  whenToUse: 'Use for opt-ins and for selecting several items from a list.',
  whenNotToUse:
    'Do not use for settings that apply immediately; use Switch. Do not use for one choice among many; use ToggleGroup or Select.',
  compileTimeGuards: [
    'label: string is required and is attached to the checkbox, so it never needs a Field.',
    'checked is a boolean, so the in-between (indeterminate) state cannot be set by mistake.',
  ],
  props: [
    req('label', 'string', 'Visible label associated with the checkbox.'),
    opt('checked', 'boolean', 'Controlled checked state.'),
    opt('defaultChecked', 'boolean', 'Initial checked state when uncontrolled.'),
    opt('onCheckedChange', '(checked: boolean) => void', 'Called when the state changes.'),
    opt('disabled', 'boolean', 'Disables the checkbox.'),
    opt('name', 'string', 'Form field name.'),
    opt('ref', 'Ref<HTMLElement>', 'Ref to the checkbox root element for focus management.'),
  ],
  keyboardMap: [key('Space', 'Toggles the checkbox.')],
  guidance: [
    {
      doText: 'Write the label as the condition that becomes true when checked.',
      dontText: 'Use negative labels such as "Do not email me".',
    },
  ],
  usageExample: `import { Checkbox } from '@bound/ui';

export function TermsConsent({ accepted, onChange }: {
  accepted: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <Checkbox
      name="terms"
      label="I accept the license terms"
      checked={accepted}
      onCheckedChange={onChange}
    />
  );
}`,
};
