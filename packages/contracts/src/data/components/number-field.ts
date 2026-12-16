import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const numberFieldContract: ComponentContract = {
  id: 'number-field',
  displayName: 'NumberField',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/number-field',
  backing: { kind: 'base-ui', entries: ['number-field'] },
  requiresLabel: true,
  summary:
    'A labeled numeric input with decrease and increase buttons, keyboard stepping, and optional range bounds.',
  whenToUse:
    'Use for quantities, limits, prices, or percentages where stepping by increments and enforcing min or max bounds helps avoid typos.',
  whenNotToUse:
    'Do not use for identifiers such as postal codes, phone numbers, or credit card numbers; use Input with inputMode="numeric".',
  compileTimeGuards: [
    'label: string is required; labelHidden hides it visually while keeping it linked to the input.',
    'value and onValueChange use typed number | null values instead of raw strings or DOM events.',
    'Decrease and Increase buttons carry fixed accessible labels and clamp automatically to min and max.',
    'There is no className or style prop, so the unified stepper group always follows the design tokens.',
  ],
  props: [
    req('label', 'string', 'Accessible and visible label linked to the numeric input.'),
    opt(
      'labelHidden',
      'boolean',
      'Visually hides the label while keeping it for assistive technology.',
      'false',
    ),
    opt('value', 'number | null', 'Controlled numeric value. null represents an empty field.'),
    opt('defaultValue', 'number', 'Initial numeric value when uncontrolled.'),
    opt(
      'onValueChange',
      '(value: number | null) => void',
      'Called with the updated numeric value, or null when the input is cleared.',
    ),
    opt(
      'min',
      'number',
      'Minimum allowed value. Clamps stepping and disables Decrease at the bound.',
    ),
    opt(
      'max',
      'number',
      'Maximum allowed value. Clamps stepping and disables Increase at the bound.',
    ),
    opt('step', 'number', 'Amount added or subtracted per step (1 when omitted).'),
    opt(
      'format',
      'Intl.NumberFormatOptions',
      'Formatting options passed to Intl.NumberFormat for displaying the number.',
    ),
    opt('name', 'string', 'Form field name submitted with the numeric value.'),
    opt(
      'required',
      'boolean',
      'Marks the input required and shows a visual marker. An enclosing Field with required sets it too.',
      'false',
    ),
    opt('disabled', 'boolean', 'Disables the input and both stepper buttons.'),
    opt(
      'readOnly',
      'boolean',
      'Keeps the value focusable and copyable while preventing edits and stepping.',
    ),
  ],
  keyboardMap: [
    key('ArrowUp', 'Increases the value by one step, clamped to max.'),
    key('ArrowDown', 'Decreases the value by one step, clamped to min.'),
    key('Home', 'Jumps to min when a minimum bound is set.'),
    key('End', 'Jumps to max when a maximum bound is set.'),
  ],
  guidance: [
    {
      doText: 'Set explicit min, max, and step bounds whenever the domain has valid limits.',
      dontText: 'Use NumberField for numeric strings with leading zeros such as ZIP codes.',
    },
  ],
  usageExample: `import { NumberField } from '@boundui/ui';

export function SeatCount({
  seats,
  onSeats,
}: {
  seats: number | null;
  onSeats: (next: number | null) => void;
}) {
  return (
    <NumberField
      label="Team seats"
      name="seats"
      min={1}
      max={50}
      step={1}
      value={seats}
      onValueChange={onSeats}
    />
  );
}`,
};
