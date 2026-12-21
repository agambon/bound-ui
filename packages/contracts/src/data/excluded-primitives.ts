import type { ExcludedPrimitive } from '../schemas/index.js';

export const EXCLUDED_PRIMITIVES: readonly ExcludedPrimitive[] = [
  {
    entry: 'autocomplete',
    reason:
      'Overlaps Combobox for option picking and Input for free text, creating an ambiguous choice between two text boxes.',
    useInstead: 'Combobox for choosing from a filtered option list, or Input for free text.',
  },
  {
    entry: 'context-menu',
    reason:
      'Right-click menus hide actions from touch and keyboard users and are easy to miss without a visible trigger.',
    useInstead: 'Menu attached to a visible trigger button for discoverable, touch-safe actions.',
  },
  {
    entry: 'form',
    reason:
      'Wrapping native forms adds another state layer alongside React form libraries without adding new visual governance.',
    useInstead: 'Native form element with Field error props or your form library.',
  },
  {
    entry: 'listbox',
    reason:
      'Base UI preview primitive whose always-open selection list overlaps existing governed pickers and adds choice ambiguity.',
    useInstead:
      'Select, MultiSelect, or Combobox for dropdown pickers, or RadioGroup and CheckboxGroup for always-visible options.',
  },
  {
    entry: 'menubar',
    reason:
      'The ARIA menubar role changes Tab behavior and is designed for desktop application menus rather than web navigation.',
    useInstead: 'Semantic nav links and Menu for secondary action groups.',
  },
  {
    entry: 'meter',
    reason:
      'Shipping both Meter and Progress creates two near-identical linear bar components with subtle semantic overlap.',
    useInstead: 'Progress for linear status and completion indicators.',
  },
  {
    entry: 'navigation-menu',
    reason:
      'Hover-driven mega menus are hard to use on touch devices and overcomplicate standard site navigation.',
    useInstead: 'Semantic nav links, Menu, and Drawer for responsive navigation.',
  },
  {
    entry: 'otp-field',
    reason:
      'Split single-character boxes break paste, autofill, and password managers more often than a single input.',
    useInstead: 'Input with autoComplete="one-time-code" and inputMode="numeric".',
  },
  {
    entry: 'password-field',
    reason:
      'Currently a Base UI preview primitive; Bound UI avoids wrapping unstable preview APIs into locked component contracts.',
    useInstead: 'Input with type="password" and autoComplete="current-password" or "new-password".',
  },
  {
    entry: 'preview-card',
    reason:
      'Hover-only rich panels fail touch and keyboard users who cannot trigger hover states reliably.',
    useInstead: 'Click-triggered Popover for rich anchored details or controls.',
  },
  {
    entry: 'scroll-area',
    reason:
      'Custom JS scrollbars replace native momentum scrolling and add runtime weight for minimal benefit.',
    useInstead: 'Native CSS overflow scroll containers styled with scrollbar-color.',
  },
  {
    entry: 'toolbar',
    reason:
      'The ARIA toolbar role alters standard Tab navigation and belongs in rich text editors rather than general UI bars.',
    useInstead: 'Standard flex rows of Button and IconButton controls.',
  },
];

// All 40 Base UI 1.10.0 UI primitives are either wrapped by @boundui/ui (28) or excluded above (12).
export const PLANNED_BASE_UI_ENTRIES: readonly string[] = [] as const;
