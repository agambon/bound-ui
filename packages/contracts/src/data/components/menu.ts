import type { ComponentContract } from '../../schemas/index.js';
import { TRIGGER_STYLE_GUARD, key, opt, req, triggerProp, triggerStyleProps } from './_helpers.js';

export const menuContract: ComponentContract = {
  id: 'menu',
  displayName: 'Menu',
  group: 'overlays',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/menu',
  backing: { kind: 'base-ui', entries: ['menu'] },
  requiresLabel: false,
  summary: 'A pop-up list of actions opened from a trigger button.',
  whenToUse: 'Use for secondary actions on an object, such as Duplicate, Export, and Delete.',
  whenNotToUse: 'Do not use for choosing a value; use Select. Do not use for site navigation.',
  compileTimeGuards: [
    'items are data, not JSX, so every entry has an id, label, and onSelect.',
    "MenuItem tone accepts only 'default' | 'danger', and separatorBefore draws a visual divider before the item.",
    'Setting triggerIconOnly requires triggerLabel: string at compile time so icon-only menu triggers are always named.',
    "align accepts only 'start' | 'center' | 'end'.",
    TRIGGER_STYLE_GUARD,
  ],
  props: [
    triggerProp('menu', true),
    ...triggerStyleProps('secondary'),
    opt(
      'triggerIconOnly',
      'boolean',
      'Renders the trigger as a square icon-only button; requires triggerLabel.',
      'false',
    ),
    opt(
      'triggerLabel',
      'string',
      'Accessible aria-label on the trigger button. Required when triggerIconOnly is true.',
    ),
    req(
      'items',
      'readonly MenuItem[]',
      "Menu entries. MenuItem is { id: string; label: string; shortcut?: string; disabled?: boolean; tone?: 'default' | 'danger'; separatorBefore?: boolean; onSelect: () => void }.",
    ),
    opt(
      'align',
      `'start' | 'center' | 'end'`,
      'Alignment of the popup against the trigger.',
      `'start'`,
    ),
  ],
  keyboardMap: [
    key('Enter', 'Opens the menu from the trigger, or activates the highlighted item.'),
    key('Space', 'Opens the menu from the trigger, or activates the highlighted item.'),
    key('ArrowDown', 'Opens the menu, then highlights the next item.'),
    key('ArrowUp', 'Opens the menu, then highlights the previous item.'),
    key('Home', 'Highlights the first item.'),
    key('End', 'Highlights the last item.'),
    key('Type a character', 'Highlights the next item whose label starts with it.'),
    key('Escape', 'Closes the menu and returns focus to the trigger.'),
  ],
  guidance: [
    {
      doText: 'Put the danger tone item last with separatorBefore and confirm it with AlertDialog.',
      dontText: 'Hide the only path to a primary action inside a menu.',
    },
  ],
  usageExample: `import { Menu } from '@boundui/ui';

export function RowActions({ onDuplicate, onDelete }: { onDuplicate: () => void; onDelete: () => void }) {
  return (
    <Menu
      trigger="Actions"
      align="end"
      items={[
        { id: 'duplicate', label: 'Duplicate', shortcut: 'Ctrl+D', onSelect: onDuplicate },
        { id: 'delete', label: 'Delete', tone: 'danger', separatorBefore: true, onSelect: onDelete },
      ]}
    />
  );
}`,
};
