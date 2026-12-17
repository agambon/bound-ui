import { AUTO_COMPLETE_TOKENS, BUTTON_VARIANTS, SIZES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';

export type PropSpec = ComponentContract['props'][number];
export type KeyBinding = ComponentContract['keyboardMap'][number];

// Literal unions are derived from @boundui/contracts/literals so prop docs cannot drift from @boundui/ui types.
export const union = (values: readonly string[]): string => values.map((v) => `'${v}'`).join(' | ');

export const req = (name: string, type: string, description: string): PropSpec => ({
  name,
  type,
  required: true,
  description,
});

export const opt = (
  name: string,
  type: string,
  description: string,
  defaultValue?: string,
): PropSpec =>
  defaultValue === undefined
    ? { name, type, required: false, description }
    : { name, type, required: false, description, defaultValue };

export const key = (keyName: string, effect: string): KeyBinding => ({ key: keyName, effect });

export const FIELD_COMPATIBLE_CONTROLS = [
  'Input',
  'Textarea',
  'Select',
  'Combobox',
  'MultiSelect',
  'FileUpload',
  'DatePicker',
  'DateRangePicker',
  'NumberField',
  'RadioGroup',
  'CheckboxGroup',
] as const;

export const FIELD_REQUIRED_CONTROLS = [
  'Input',
  'Textarea',
  'Select',
  'Combobox',
  'MultiSelect',
  'FileUpload',
  'DatePicker',
  'DateRangePicker',
  'NumberField',
  'RadioGroup',
] as const;

export function formatControlList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} or ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, or ${names[names.length - 1]}`;
}

export const openStateProps = (subject: string): PropSpec[] => [
  opt('open', 'boolean', `Controlled open state of the ${subject}.`),
  opt('defaultOpen', 'boolean', `Initial open state when the ${subject} is uncontrolled.`, 'false'),
  opt(
    'onOpenChange',
    '(open: boolean) => void',
    `Called whenever the ${subject} requests to open or close.`,
  ),
];

// Every trigger renders inside the component's own button, so a nested Button would be invalid HTML.
export const triggerProp = (subject: string, required = false): PropSpec =>
  (required ? req : opt)(
    'trigger',
    'ReactNode',
    `Label content of the built in button that opens the ${subject}; focus returns to that button on close. Pass text such as "Open details", never a Button, because the component renders its own button.`,
  );

export const TRIGGER_STYLE_GUARD = `triggerVariant accepts only ${union(BUTTON_VARIANTS)} and triggerSize only ${union(SIZES)}, so the trigger always matches Button.`;

export const triggerStyleProps = (defaultVariant: (typeof BUTTON_VARIANTS)[number]): PropSpec[] => [
  opt(
    'triggerVariant',
    union(BUTTON_VARIANTS),
    'Button variant of the built in trigger.',
    `'${defaultVariant}'`,
  ),
  opt('triggerSize', union(SIZES), 'Button size of the built in trigger.', `'md'`),
];

// Label, autofill, and validation props shared by the text controls Input and Textarea.
export const textControlLabelProps: PropSpec[] = [
  req(
    'label',
    'string',
    'Accessible name of the control, rendered as a linked label element. Inside a Field it is still the only label.',
  ),
  opt(
    'labelHidden',
    'boolean',
    'Visually hides the label while keeping it for assistive technology. Use for toolbar search fields.',
    'false',
  ),
];

export const textControlFormProps = (element: string): PropSpec[] => [
  opt(
    'autoComplete',
    union(AUTO_COMPLETE_TOKENS),
    'Autofill hint (WCAG 1.3.5 Identify Input Purpose). Misspelled tokens do not compile.',
  ),
  opt('maxLength', 'number', 'Maximum number of characters the browser accepts.'),
  opt(
    'required',
    'boolean',
    'Sets native required and shows a visual marker. An enclosing Field with required sets it too.',
    'false',
  ),
  opt('disabled', 'boolean', 'Disables the control.'),
  opt('readOnly', 'boolean', 'Keeps the value focusable and copyable but not editable.'),
  opt('name', 'string', 'Form field name.'),
  opt('onBlur', '() => void', 'Called when focus leaves the control, such as to validate on blur.'),
  opt(
    'ref',
    `Ref<${element}>`,
    'Ref to the native element, for focusing the first invalid field or form libraries.',
  ),
];

export const TEXT_CONTROL_GUARDS = [
  'label: string is required, so a text control without an accessible name does not compile, inside or outside a Field.',
  `autoComplete accepts only standard autofill tokens such as 'email' and 'new-password'.`,
  'value and onValueChange use plain strings instead of change events, and onBlur takes no event argument.',
  'There is no className or style prop, so control styling always follows the design tokens.',
];

export const modalKeys = (subject: string): KeyBinding[] => [
  key('Escape', `Closes the ${subject} and returns focus to the element that opened it.`),
  key(
    'Tab',
    `Moves focus to the next focusable element inside the ${subject}; focus stays inside until closed.`,
  ),
  key('Shift+Tab', `Moves focus to the previous focusable element inside the ${subject}.`),
];

export const BUTTON_KEYS: KeyBinding[] = [
  key('Enter', 'Activates the button.'),
  key('Space', 'Activates the button.'),
];

export const LISTBOX_KEYS: KeyBinding[] = [
  key('ArrowDown', 'Opens the list, then moves the highlight to the next option.'),
  key('ArrowUp', 'Opens the list, then moves the highlight to the previous option.'),
  key('Home', 'Highlights the first option while the list is open.'),
  key('End', 'Highlights the last option while the list is open.'),
  key('Enter', 'Selects the highlighted option and closes the list.'),
  key('Escape', 'Closes the list without changing the value.'),
];

export const SELECT_OPTION_TYPE = 'readonly SelectOption[]';
export const SELECT_OPTION_NOTE =
  'SelectOption is { value: string; label: string; description?: string; disabled?: boolean }. Optional description renders a muted secondary line under the option label.';
