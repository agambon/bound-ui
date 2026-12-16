import { TONES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req, union } from './_helpers.js';

export const toastContract: ComponentContract = {
  id: 'toast',
  displayName: 'Toast',
  group: 'feedback',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/toast',
  backing: { kind: 'base-ui', entries: ['toast'] },
  requiresLabel: false,
  summary:
    'Brief non-blocking notices that replace duplicate ids, announce politely by default, and use assertive priority for non-action alerts.',
  whenToUse: 'Use to confirm a completed background action, such as "Tokens exported".',
  whenNotToUse:
    'Do not use for errors the user must act on; use Alert inline. Do not use for long messages.',
  compileTimeGuards: [
    'ToastMessage requires title: string.',
    `ToastMessage tone accepts only ${union(TONES)}.`,
    'ToastProvider requires children, so the notification area mounts next to the app it serves.',
    'useToast() returns { toast: (message: ToastMessage) => string, dismiss: (id: string) => void } and must be called inside a ToastProvider.',
  ],
  props: [
    req('children', 'ReactNode', 'ToastProvider prop. The app tree that may raise toasts.'),
    req('title', 'string', 'ToastMessage field. One line headline.'),
    opt('description', 'string', 'ToastMessage field. Optional supporting sentence.'),
    opt('tone', union(TONES), 'ToastMessage field. Status color of the toast.', `'neutral'`),
    opt(
      'id',
      'string',
      'ToastMessage field. Stable id to replace an existing toast instead of stacking.',
    ),
    opt(
      'duration',
      'number',
      'ToastMessage field. Auto-dismiss delay in milliseconds; actionable toasts default to 10000 and 0 persists until acted on or dismissed.',
    ),
    opt(
      'action',
      '{ label: string; onClick: () => void }',
      'ToastMessage field. Optional inline action button (such as Undo); defaults to a 10-second timeout and polite priority so the button stays reachable.',
    ),
  ],
  keyboardMap: [
    key('F6', 'Moves focus to the toast viewport.'),
    key('Tab', 'Moves focus between toasts and their close buttons.'),
    key('Escape', 'Dismisses the focused toast.'),
  ],
  guidance: [
    {
      doText: 'Destructure the hook: const { toast, dismiss } = useToast();',
      dontText: 'Call useToast() directly as a function (const toast = useToast()).',
    },
    {
      doText: 'Mount exactly one ToastProvider at the page root.',
      dontText: 'Mount a provider per component; announcements will repeat.',
    },
    {
      doText: 'Pass an id when the same event can fire repeatedly.',
      dontText: 'Stack identical toasts for every retry.',
    },
    {
      doText: 'Use dismiss(id) on cleanup when an Undo action no longer applies.',
      dontText: 'Leave stale persistent Undo toasts mounted after their view unmounts.',
    },
    {
      doText:
        'Keep danger and warning toasts without an action assertive, and keep actionable toasts polite so the inline button remains accessible.',
      dontText: 'Use assertive priority on a toast that requires clicking an inline action button.',
    },
  ],
  usageExample: `import { Button, ToastProvider, useToast } from '@boundui/ui';

function ExportButton({ onExport }: { onExport: () => Promise<void> }) {
  const { toast } = useToast();
  return (
    <Button
      onClick={() => {
        void onExport().then(() => toast({ id: 'export', title: 'Tokens exported', tone: 'success' }));
      }}
    >
      Export DTCG JSON
    </Button>
  );
}

export function App({ onExport }: { onExport: () => Promise<void> }) {
  return (
    <ToastProvider>
      <ExportButton onExport={onExport} />
    </ToastProvider>
  );
}`,
};
