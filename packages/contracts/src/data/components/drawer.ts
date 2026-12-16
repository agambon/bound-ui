import { DRAWER_SIDES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import {
  TRIGGER_STYLE_GUARD,
  modalKeys,
  openStateProps,
  opt,
  req,
  triggerProp,
  triggerStyleProps,
  union,
} from './_helpers.js';

export const drawerContract: ComponentContract = {
  id: 'drawer',
  displayName: 'Drawer',
  group: 'overlays',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/drawer',
  backing: { kind: 'base-ui', entries: ['drawer'] },
  requiresLabel: false,
  summary: 'A side panel that slides in over the page for detail views and longer forms.',
  whenToUse: 'Use to view or edit one record while keeping the list behind it in view.',
  whenNotToUse: 'Do not use for short confirmations; use Dialog or AlertDialog.',
  compileTimeGuards: [
    'title: string is required and names the drawer.',
    `side accepts only ${union(DRAWER_SIDES)}.`,
    'footer takes DialogFooterProps (ActionDescriptor objects), so a drawer has at most one primary action.',
    TRIGGER_STYLE_GUARD,
  ],
  props: [
    ...openStateProps('drawer'),
    opt(
      'side',
      union(DRAWER_SIDES),
      "Edge the panel slides from. 'start' docks to inline-start and 'end' docks to inline-end in the active direction; 'left' and 'right' stay physical.",
      `'end'`,
    ),
    req('title', 'string', 'Visible heading and accessible name.'),
    opt('description', 'string', 'Supporting sentence linked with aria-describedby.'),
    triggerProp('drawer'),
    ...triggerStyleProps('secondary'),
    opt(
      'footer',
      'DialogFooterProps',
      'Optional pinned bottom action bar sharing Dialog primaryAction, secondaryAction, and cancelLabel slots.',
    ),
    req('children', 'ReactNode', 'Panel content.'),
  ],
  keyboardMap: modalKeys('drawer'),
  guidance: [
    {
      doText: 'Return focus to the row or button that opened the drawer.',
      dontText: 'Navigate away from the page to close a drawer.',
    },
  ],
  usageExample: `import { Drawer } from '@boundui/ui';

export function TokenDetail({ name, open, onOpenChange }: {
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Drawer
      title={name}
      open={open}
      onOpenChange={onOpenChange}
      trigger="Inspect"
      triggerVariant="ghost"
      triggerSize="sm"
    >
      <p>Values, contrast pairs, and component usage for this token.</p>
    </Drawer>
  );
}`,
};
