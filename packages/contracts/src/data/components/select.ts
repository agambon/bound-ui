import type { ComponentContract } from '../../schemas/index.js';
import { LISTBOX_KEYS, SELECT_OPTION_NOTE, SELECT_OPTION_TYPE, key, opt, req } from './_helpers.js';

export const selectContract: ComponentContract = {
  id: 'select',
  displayName: 'Select',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/select',
  backing: { kind: 'base-ui', entries: ['select'] },
  replaces: { element: 'select' },
  requiresLabel: true,
  summary: 'A labeled button that opens a list of preset options so the user can pick one.',
  whenToUse: 'Use for one choice from roughly 5 to 15 known options.',
  whenNotToUse:
    'Do not use for long lists that need search; use Combobox. Do not use for 2 to 4 options that fit inline; use ToggleGroup.',
  compileTimeGuards: [
    'label: string is required; labelHidden hides it visually but keeps it for screen readers.',
    `options must be ${SELECT_OPTION_TYPE} with string values, so mixed value types do not compile.`,
    'value and onValueChange use the option value string.',
  ],
  props: [
    req('label', 'string', 'Accessible and visible label.'),
    opt('labelHidden', 'boolean', 'Visually hides the label.', 'false'),
    req('options', SELECT_OPTION_TYPE, `Options in display order. ${SELECT_OPTION_NOTE}`),
    opt(
      'value',
      'string | null',
      'Controlled selected value, or null to show the placeholder while remaining controlled.',
    ),
    opt('defaultValue', 'string', 'Initial value when uncontrolled.'),
    opt('onValueChange', '(value: string) => void', 'Called with the newly selected value.'),
    opt('placeholder', 'string', 'Text shown before a value is chosen.'),
    opt(
      'required',
      'boolean',
      'Marks the select required and shows a visual marker. An enclosing Field with required sets it too.',
      'false',
    ),
    opt('disabled', 'boolean', 'Disables the select.'),
    opt('name', 'string', 'Form field name.'),
    opt('ref', 'Ref<HTMLButtonElement>', 'Ref to the trigger button for focus management.'),
  ],
  keyboardMap: [
    key('Enter', 'Opens the list from the trigger, or selects the highlighted option.'),
    key('Space', 'Opens the list from the trigger, or selects the highlighted option.'),
    ...LISTBOX_KEYS.filter((b) => b.key !== 'Enter'),
    key('Type a character', 'Highlights the next option whose label starts with it.'),
  ],
  guidance: [
    {
      doText: 'Order options by frequency or in a natural sequence.',
      dontText: 'Hide a required decision behind an empty placeholder with no default.',
    },
  ],
  usageExample: `import { Select } from '@boundui/ui';

const REGIONS = [
  { value: 'us', label: 'United States' },
  { value: 'eu', label: 'European Union' },
  { value: 'ap', label: 'Asia Pacific' },
] as const;

export function RegionSelect({ region, onRegion }: { region: string; onRegion: (v: string) => void }) {
  return <Select label="Data region" options={REGIONS} value={region} onValueChange={onRegion} />;
}`,
};
