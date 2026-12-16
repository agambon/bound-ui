import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const checkboxGroupContract: ComponentContract = {
  id: 'checkbox-group',
  displayName: 'CheckboxGroup',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/checkbox-group and @base-ui/react/checkbox',
  backing: {
    kind: 'base-ui',
    entries: ['checkbox-group', 'checkbox'],
    note: 'and @base-ui/react/checkbox',
  },
  requiresLabel: true,
  summary:
    'A labeled list of checkboxes for choosing zero or more options, with an optional select all toggle.',
  whenToUse:
    'Use when a user can select several related options at once, such as notification channels or permission scopes.',
  whenNotToUse:
    'Do not use for a single standalone opt-in; use Checkbox. Do not use when only one option can be active; use RadioGroup.',
  compileTimeGuards: [
    'label: string is required and names the checkbox group through aria-labelledby.',
    'options must be readonly CheckboxGroupOption[], so every item renders an accessible label.',
    'value and onValueChange work with string[] values, and the indeterminate state is owned by the governed selectAllLabel parent checkbox.',
    'There is no className or style prop, so checkbox group styling always follows the design tokens.',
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
      'readonly CheckboxGroupOption[]',
      'Options in display order. CheckboxGroupOption is { value: string; label: string; description?: string; disabled?: boolean }.',
    ),
    opt('value', 'readonly string[]', 'Controlled list of checked option values.'),
    opt('defaultValue', 'readonly string[]', 'Initial checked option values when uncontrolled.'),
    opt(
      'onValueChange',
      '(value: string[]) => void',
      'Called with the updated list of checked option values.',
    ),
    opt(
      'selectAllLabel',
      'string',
      'Renders a parent checkbox above the options that toggles all enabled items and displays an indeterminate state when partially selected.',
    ),
    opt('name', 'string', 'Form field name applied to each child checkbox input.'),
    opt(
      'disabled',
      'boolean',
      'Disables every checkbox in the group, including the select all toggle.',
    ),
  ],
  keyboardMap: [
    key('Tab', 'Moves focus to the next enabled checkbox in the group.'),
    key('Shift+Tab', 'Moves focus to the previous enabled checkbox in the group.'),
    key('Space', 'Toggles the focused checkbox, or cycles the select all parent checkbox.'),
  ],
  guidance: [
    {
      doText:
        'Provide selectAllLabel when users often need to toggle an entire set of 4 or more items.',
      dontText:
        'Use CheckboxGroup for settings that take effect immediately without saving; use Switch.',
    },
  ],
  usageExample: `import { CheckboxGroup } from '@boundui/ui';

const CHANNELS = [
  { value: 'email', label: 'Email', description: 'Daily summary digest.' },
  { value: 'sms', label: 'SMS', description: 'Critical outage alerts.' },
] as const;

export function AlertChannels({
  selected,
  onSelected,
}: {
  selected: readonly string[];
  onSelected: (next: string[]) => void;
}) {
  return (
    <CheckboxGroup
      label="Alert channels"
      selectAllLabel="Select all channels"
      options={CHANNELS}
      value={selected}
      onValueChange={onSelected}
    />
  );
}`,
};
