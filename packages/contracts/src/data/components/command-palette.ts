import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const commandPaletteContract: ComponentContract = {
  id: 'command-palette',
  displayName: 'CommandPalette',
  group: 'overlays',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/dialog with a filtered listbox',
  backing: { kind: 'base-ui', entries: ['dialog'], note: 'with a filtered listbox' },
  requiresLabel: false,
  summary:
    'A searchable pop-up list of grouped commands for jumping to tokens, components, and pages.',
  whenToUse: 'Use once per app as a keyboard-first launcher for navigation and global actions.',
  whenNotToUse:
    'Do not use as the only path to an action; every command must also exist in the UI.',
  compileTimeGuards: [
    'open and onOpenChange are required, so your app always controls whether the palette is open.',
    'Each CommandItem requires id, group, label, and onSelect.',
  ],
  props: [
    req('open', 'boolean', 'Whether the palette is open.'),
    req('onOpenChange', '(open: boolean) => void', 'Called when the palette opens or closes.'),
    req(
      'items',
      'readonly CommandItem[]',
      'Commands. CommandItem is { id: string; group: string; label: string; hint?: string; onSelect: () => void }.',
    ),
    opt(
      'placeholder',
      'string',
      'Search input placeholder and accessible name.',
      `'Search commands'`,
    ),
    opt(
      'label',
      'string',
      'Accessible name of the palette dialog and command listbox.',
      `'Command palette'`,
    ),
    opt(
      'emptyMessage',
      'string',
      'Shown when no command matches the search query.',
      `'No commands match your search.'`,
    ),
  ],
  keyboardMap: [
    key('Type a character', 'Filters commands by label and group.'),
    key('ArrowDown', 'Highlights the next command, wrapping to the first.'),
    key('ArrowUp', 'Highlights the previous command, wrapping to the last.'),
    key('Home', 'Highlights the first command.'),
    key('End', 'Highlights the last command.'),
    key('Enter', 'Closes the palette and runs the highlighted command.'),
    key('Escape', 'Closes the palette and returns focus.'),
  ],
  guidance: [
    {
      doText: 'Bind Meta+K and Ctrl+K once at the app root and set open from that handler.',
      dontText: 'Register the shortcut in several components.',
    },
    {
      doText: 'Group commands by destination, such as Tokens, Components, and Docs.',
      dontText: 'Put destructive actions in the palette without a confirmation step.',
    },
  ],
  usageExample: `import { useEffect, useState } from 'react';
import { CommandPalette } from '@boundui/ui';
import { COMMANDS } from './commands';

export function AppCommands() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return <CommandPalette open={open} onOpenChange={setOpen} items={COMMANDS} />;
}`,
};
