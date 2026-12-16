import { TOGGLE_CONTROL_LAYOUTS } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req, union } from './_helpers.js';

export const checkboxContract: ComponentContract = {
  id: 'checkbox',
  displayName: 'Checkbox',
  group: 'form-controls',
  importPath: '@boundui/ui',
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
    `layout accepts only ${union(TOGGLE_CONTROL_LAYOUTS)}.`,
    'checked is a boolean; mixed/indeterminate state requires passing the explicit indeterminate prop (for select-all table headers).',
  ],
  props: [
    req('label', 'string', 'Visible label associated with the checkbox.'),
    opt(
      'labelHidden',
      'boolean',
      'Visually hides the label while keeping screen-reader naming intact (for table row selection).',
      'false',
    ),
    opt(
      'description',
      'string',
      'Optional muted helper text linked to the checkbox via aria-describedby.',
    ),
    opt(
      'layout',
      union(TOGGLE_CONTROL_LAYOUTS),
      'Inline places the label next to the checkbox; row renders a full-width settings row with text on inline-start and checkbox on inline-end.',
      `'inline'`,
    ),
    opt('checked', 'boolean', 'Controlled checked state.'),
    opt('indeterminate', 'boolean', 'Explicit mixed state for select-all table or group headers.'),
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
    {
      doText:
        'Pair <Checkbox description="..." /> with a sibling <Collapsible> for checklist steps with expandable instructions, and use layout="row" for full-width settings rows.',
      dontText:
        'Nest interactive checkboxes inside a disclosure trigger button or split steps across duplicate Checkbox and Accordion lists.',
    },
  ],
  usageExample: `import { Checkbox } from '@boundui/ui';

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
