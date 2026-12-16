import type { ComponentContract } from '../../schemas/index.js';
import { LISTBOX_KEYS, SELECT_OPTION_NOTE, SELECT_OPTION_TYPE, key, opt, req } from './_helpers.js';

export const multiSelectContract: ComponentContract = {
  id: 'multi-select',
  displayName: 'MultiSelect',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/combobox',
  backing: { kind: 'base-ui', entries: ['combobox'] },
  requiresLabel: true,
  summary:
    'A searchable multi-value combobox with selected chips, Backspace tag removal, overflow summary, and Field integration.',
  whenToUse:
    'Use when a user needs to pick multiple items from a medium or long option list (assignees, tags, teams, regions) with search.',
  whenNotToUse:
    'Do not use for single selection; use Select or Combobox. Do not use for 2 to 5 always-visible options; use CheckboxGroup.',
  compileTimeGuards: [
    'label: string is required; labelHidden hides it visually while preserving screen-reader access.',
    `options must be ${SELECT_OPTION_TYPE}.`,
    'value and onValueChange operate on readonly string[] arrays.',
  ],
  props: [
    req('label', 'string', 'Accessible and visible label.'),
    opt('labelHidden', 'boolean', 'Visually hides the label.', 'false'),
    req('options', SELECT_OPTION_TYPE, `Selectable options. ${SELECT_OPTION_NOTE}`),
    opt('value', 'readonly string[]', 'Controlled array of selected option values.'),
    opt('defaultValue', 'readonly string[]', 'Initial selected option values when uncontrolled.'),
    opt(
      'onValueChange',
      '(value: readonly string[]) => void',
      'Called with the updated array whenever items are toggled or removed.',
    ),
    opt('placeholder', 'string', 'Hint shown when no items are selected.', `'Select options'`),
    opt('emptyMessage', 'string', 'Shown when no option matches the search text.', `'No matches'`),
    opt(
      'maxVisibleTags',
      'number',
      'Maximum selected chips displayed inline before collapsing extras into a +N more badge.',
      '3',
    ),
    opt(
      'required',
      'boolean',
      'Marks the multi-select required and shows a visual marker. An enclosing Field with required sets it too.',
      'false',
    ),
    opt('disabled', 'boolean', 'Disables the multi-select.'),
    opt('name', 'string', 'Form field name submitted for selected values.'),
  ],
  keyboardMap: [
    key('Type a character', 'Filters the options list and opens the popup.'),
    key('Backspace', 'When the text input is empty, removes the last selected chip.'),
    ...LISTBOX_KEYS,
  ],
  guidance: [
    {
      doText:
        'Keep maxVisibleTags around 2 to 4 in narrow form columns so the input stays compact.',
      dontText: 'Use MultiSelect for mutually exclusive choices; use Select or RadioGroup.',
    },
  ],
  usageExample: `import { MultiSelect } from '@boundui/ui';

export function TeamPicker({
  options,
  selected,
  onChange,
}: {
  options: readonly { value: string; label: string }[];
  selected: readonly string[];
  onChange: (value: readonly string[]) => void;
}) {
  return (
    <MultiSelect
      label="Reviewers"
      options={options}
      value={selected}
      onValueChange={onChange}
      maxVisibleTags={3}
    />
  );
}`,
};
