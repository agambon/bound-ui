import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const switchContract: ComponentContract = {
  id: 'switch',
  displayName: 'Switch',
  group: 'form-controls',
  importPath: '@bound/ui',
  baseUiPrimitive: '@base-ui/react/switch',
  backing: { kind: 'base-ui', entries: ['switch'] },
  requiresLabel: true,
  summary: 'A labeled on and off switch for settings that take effect immediately.',
  whenToUse: 'Use for preferences that apply the moment they change, such as reduced motion.',
  whenNotToUse: 'Do not use inside forms that need a Save step; use Checkbox.',
  compileTimeGuards: [
    'label: string is required and is attached to the switch.',
    'checked is a boolean; switches have no in-between state.',
  ],
  props: [
    req('label', 'string', 'Visible label associated with the switch.'),
    opt('checked', 'boolean', 'Controlled on state.'),
    opt('defaultChecked', 'boolean', 'Initial on state when uncontrolled.'),
    opt('onCheckedChange', '(checked: boolean) => void', 'Called when the state changes.'),
    opt('disabled', 'boolean', 'Disables the switch.'),
    opt('name', 'string', 'Form field name.'),
    opt('ref', 'Ref<HTMLElement>', 'Ref to the switch root element for focus management.'),
  ],
  keyboardMap: [key('Space', 'Toggles the switch.')],
  guidance: [
    {
      doText: 'Apply the change as soon as the switch flips.',
      dontText: 'Pair a switch with a Save button.',
    },
  ],
  usageExample: `import { Switch } from '@bound/ui';

export function CompactTablesSetting({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <Switch label="Compact tables" checked={on} onCheckedChange={onChange} />;
}`,
};
