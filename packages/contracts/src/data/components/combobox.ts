import type { ComponentContract } from '../../schemas/index.js';
import { LISTBOX_KEYS, SELECT_OPTION_NOTE, SELECT_OPTION_TYPE, key, opt, req } from './_helpers.js';

export const comboboxContract: ComponentContract = {
  id: 'combobox',
  displayName: 'Combobox',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/combobox',
  backing: { kind: 'base-ui', entries: ['combobox'] },
  requiresLabel: true,
  summary: 'A labeled text input that filters a list of options as the user types.',
  whenToUse: 'Use for one choice from a long list, such as a token name or a country.',
  whenNotToUse:
    'Do not use for short lists; use Select. Do not use for free text that is not limited to the options; use Input.',
  compileTimeGuards: [
    'label: string is required; labelHidden hides it visually but keeps it for screen readers.',
    `options must be ${SELECT_OPTION_TYPE}.`,
    'emptyMessage is a string, so the "no results" state always has readable text.',
  ],
  props: [
    req('label', 'string', 'Accessible and visible label.'),
    opt('labelHidden', 'boolean', 'Visually hides the label.', 'false'),
    req('options', SELECT_OPTION_TYPE, `Options to filter. ${SELECT_OPTION_NOTE}`),
    opt('value', 'string | null', 'Controlled selected value. null means nothing is selected.'),
    opt('defaultValue', 'string | null', 'Initial selected value when uncontrolled.'),
    opt(
      'onValueChange',
      '(value: string | null) => void',
      'Called with the newly selected value, or null when the user clears the input text.',
    ),
    opt('placeholder', 'string', 'Hint shown in the empty input.'),
    opt('emptyMessage', 'string', 'Shown when no option matches the query.', `'No matches'`),
    opt(
      'required',
      'boolean',
      'Marks the combobox required and shows a visual marker. An enclosing Field with required sets it too.',
      'false',
    ),
    opt('disabled', 'boolean', 'Disables the combobox.'),
    opt('name', 'string', 'Form field name.'),
  ],
  keyboardMap: [
    key('Type a character', 'Filters the options and opens the list.'),
    ...LISTBOX_KEYS.map((b) =>
      b.key === 'Escape'
        ? key(
            'Escape',
            'With the list open, closes only the list. With the list closed, keeps the value and closes an enclosing Dialog.',
          )
        : b,
    ),
  ],
  guidance: [
    {
      doText: 'Write emptyMessage as a next step, such as "No tokens match. Try a shorter name."',
      dontText: 'Leave the list blank when nothing matches.',
    },
  ],
  usageExample: `import { Combobox } from '@boundui/ui';

export function TokenPicker({ options, token, onToken }: {
  options: readonly { value: string; label: string }[];
  token: string | null;
  onToken: (value: string | null) => void;
}) {
  return (
    <Combobox
      label="Token"
      options={options}
      value={token}
      onValueChange={onToken}
      placeholder="Search tokens"
      emptyMessage="No tokens match. Try a shorter name."
    />
  );
}`,
};
