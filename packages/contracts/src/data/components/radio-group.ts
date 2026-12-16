import { ORIENTATIONS } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req, union } from './_helpers.js';

export const radioGroupContract: ComponentContract = {
  id: 'radio-group',
  displayName: 'RadioGroup',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/radio-group and @base-ui/react/radio',
  backing: {
    kind: 'base-ui',
    entries: ['radio-group', 'radio'],
    note: 'and @base-ui/react/radio',
  },
  replaces: { element: 'input', inputTypes: ['radio'] },
  requiresLabel: true,
  summary:
    'A labeled group of radio buttons where the user picks one visible option from a short list.',
  whenToUse:
    'Use for 2 to 6 mutually exclusive choices that should stay visible for comparison, especially when options carry short descriptions.',
  whenNotToUse:
    'Do not use for more than 6 options; use Select. Do not use for selecting multiple items; use CheckboxGroup.',
  compileTimeGuards: [
    'label: string is required and names the radiogroup through aria-labelledby.',
    'options must be readonly RadioOption[] with string values and labels, so unlabeled radio inputs cannot compile.',
    `orientation accepts only ${union(ORIENTATIONS)}.`,
    'There is no className or style prop, so radio styling always follows the design tokens.',
  ],
  props: [
    req('label', 'string', 'Accessible and visible group label linked with aria-labelledby.'),
    opt(
      'labelHidden',
      'boolean',
      'Visually hides the group label while keeping it for assistive technology.',
      'false',
    ),
    req(
      'options',
      'readonly RadioOption[]',
      'Options in display order. RadioOption is { value: string; label: string; description?: string; disabled?: boolean }.',
    ),
    opt('value', 'string', 'Controlled selected option value.'),
    opt('defaultValue', 'string', 'Initial selected value when uncontrolled.'),
    opt('onValueChange', '(value: string) => void', 'Called with the newly selected value.'),
    opt('orientation', union(ORIENTATIONS), 'Layout direction of the radio options.', `'vertical'`),
    opt('name', 'string', 'Form field name submitted with the selected radio value.'),
    opt(
      'required',
      'boolean',
      'Marks the group required and shows a visual marker next to the group label.',
      'false',
    ),
    opt('disabled', 'boolean', 'Disables every option in the group.'),
  ],
  keyboardMap: [
    key(
      'Tab',
      'Moves focus into the checked option, or the first enabled option when none is checked.',
    ),
    key('ArrowDown', 'Moves focus and selection to the next enabled option, wrapping at the end.'),
    key('ArrowRight', 'Moves focus and selection to the next enabled option, wrapping at the end.'),
    key(
      'ArrowUp',
      'Moves focus and selection to the previous enabled option, wrapping at the start.',
    ),
    key(
      'ArrowLeft',
      'Moves focus and selection to the previous enabled option, wrapping at the start.',
    ),
    key('Space', 'Selects the focused radio option if it is not already checked.'),
  ],
  guidance: [
    {
      doText: 'Keep options stacked vertically when labels are long or carry descriptions.',
      dontText:
        'Leave a radio group without an initial selection when one sensible default exists.',
    },
  ],
  usageExample: `import { RadioGroup } from '@boundui/ui';

const PLANS = [
  { value: 'starter', label: 'Starter', description: 'Up to 3 team members.' },
  { value: 'pro', label: 'Pro', description: 'Unlimited seats and audit logs.' },
] as const;

export function BillingPlan({ plan, onPlan }: { plan: string; onPlan: (next: string) => void }) {
  return <RadioGroup label="Billing plan" name="plan" options={PLANS} value={plan} onValueChange={onPlan} />;
}`,
};
