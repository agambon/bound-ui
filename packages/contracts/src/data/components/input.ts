import { INPUT_MODES, INPUT_TYPES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import {
  TEXT_CONTROL_GUARDS,
  key,
  opt,
  textControlFormProps,
  textControlLabelProps,
  union,
} from './_helpers.js';

export const inputContract: ComponentContract = {
  id: 'input',
  displayName: 'Input',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/input',
  backing: { kind: 'base-ui', entries: ['input'] },
  replaces: { element: 'input' },
  requiresLabel: true,
  summary: 'A labeled single-line text box for short entries like names, emails, or search terms.',
  whenToUse:
    'Use for names, emails, URLs, numbers, passwords, search, dates, and times. Wrap it in a Field to add help text or an error.',
  whenNotToUse:
    'Do not use for multi-line text; use Textarea. Do not use for picking from a fixed list; use Select or Combobox.',
  compileTimeGuards: [
    `type accepts only ${union(INPUT_TYPES)}; checkbox, radio, and file inputs cannot be created with it.`,
    `inputMode accepts only ${union(INPUT_MODES)}.`,
    ...TEXT_CONTROL_GUARDS,
  ],
  props: [
    ...textControlLabelProps,
    opt('value', 'string', 'Controlled value.'),
    opt('defaultValue', 'string', 'Initial value when uncontrolled.'),
    opt('onValueChange', '(value: string) => void', 'Called with the new value on every edit.'),
    opt(
      'placeholder',
      'string',
      'Example input shown while empty. Never a substitute for a label.',
    ),
    opt('type', union(INPUT_TYPES), 'Native input type.', `'text'`),
    opt(
      'prefix',
      'string',
      'Optional static leading adornment inside the control border (such as $ or https://).',
    ),
    opt(
      'suffix',
      'string',
      'Optional static trailing adornment inside the control border (such as % or ms).',
    ),
    opt(
      'inputMode',
      union(INPUT_MODES),
      'Virtual keyboard hint, such as numeric for a one time code.',
    ),
    ...textControlFormProps('HTMLInputElement'),
  ],
  keyboardMap: [key('Enter', 'Submits the enclosing form when there is one.')],
  guidance: [
    {
      doText:
        'Use Controller from react-hook-form (mapping field.onChange to onValueChange and field.onBlur to onBlur) or native name + FormData for server actions.',
      dontText:
        'Spread {...register("field")} directly onto Input, which expects onValueChange(value) instead of a DOM event.',
    },
    {
      doText:
        'Set autoComplete on personal data fields so browsers and password managers fill them.',
      dontText: 'Turn autofill off on login and address forms.',
    },
    {
      doText:
        'Use labelHidden only when nearby context, such as a toolbar, already names the field.',
      dontText: 'Use placeholder text as the only label.',
    },
  ],
  usageExample: `import { Input } from '@boundui/ui';

export function TokenSearch({ query, onQuery }: { query: string; onQuery: (q: string) => void }) {
  return (
    <Input
      label="Search tokens"
      labelHidden
      type="search"
      value={query}
      onValueChange={onQuery}
      placeholder="--bound-text-primary"
    />
  );
}`,
};
