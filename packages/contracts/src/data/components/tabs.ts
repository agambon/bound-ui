import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const tabsContract: ComponentContract = {
  id: 'tabs',
  displayName: 'Tabs',
  group: 'navigation',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/tabs',
  backing: { kind: 'base-ui', entries: ['tabs'] },
  requiresLabel: false,
  summary: 'Switches between related panels in the same view, one panel visible at a time.',
  whenToUse: 'Use for 2 to 6 related views of the same thing, such as Props, Keyboard, and Usage.',
  whenNotToUse:
    'Do not use for page navigation; use links. Do not use to choose a setting value; use ToggleGroup.',
  compileTimeGuards: [
    'Each tab item carries its own content, so a tab without a panel does not compile.',
    'TabItem requires value, label, and content.',
  ],
  props: [
    req(
      'items',
      'readonly TabItem[]',
      'Tabs in order. TabItem is { value: string; label: string; badge?: string | number; disabled?: boolean; content: ReactNode }. Optional badge renders a compact tabular-nums count or short status pill beside the tab label.',
    ),
    opt('value', 'string', 'Controlled active tab value.'),
    opt(
      'defaultValue',
      'string',
      'Initial active tab when uncontrolled. Defaults to the first tab.',
    ),
    opt('onValueChange', '(value: string) => void', 'Called when the active tab changes.'),
    opt(
      'keepMounted',
      'boolean',
      'Keep hidden panel content mounted in the DOM for search indexing, crawling, or state preservation.',
      'false',
    ),
  ],
  keyboardMap: [
    key('ArrowRight', 'Moves focus to the next tab, wrapping at the end.'),
    key('ArrowLeft', 'Moves focus to the previous tab, wrapping at the start.'),
    key('Home', 'Moves focus to the first tab.'),
    key('End', 'Moves focus to the last tab.'),
    key('Enter', 'Activates the focused tab.'),
    key('Space', 'Activates the focused tab.'),
    key('Tab', 'Moves focus from the tab list into the active panel.'),
  ],
  guidance: [
    {
      doText: 'Keep tab labels to one or two words.',
      dontText: 'Hide content the user must compare across tabs.',
    },
  ],
  usageExample: `import { Tabs } from '@boundui/ui';
import { PropsTable, KeyboardTable, UsageBlock } from './sections';

export function ContractTabs() {
  return (
    <Tabs
      defaultValue="props"
      items={[
        { value: 'props', label: 'Props', content: <PropsTable /> },
        { value: 'keyboard', label: 'Keyboard', content: <KeyboardTable /> },
        { value: 'usage', label: 'Usage', content: <UsageBlock /> },
      ]}
    />
  );
}`,
};
