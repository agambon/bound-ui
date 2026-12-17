import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const dateRangePickerContract: ComponentContract = {
  id: 'date-range-picker',
  displayName: 'DateRangePicker',
  group: 'form-controls',
  importPath: '@boundui/ui/date-picker',
  baseUiPrimitive: '@base-ui/react/popover',
  backing: { kind: 'base-ui', entries: ['popover'] },
  requiresLabel: true,
  summary:
    'A two-click date range calendar popover with auto-ordered ISO dates, live span preview, quick presets, RTL navigation, and 44px touch cells.',
  whenToUse:
    'Use for analytics date windows, billing periods, audit log filters, and booking spans where users pick a start and end date together. Closing the popover mid-selection discards the uncommitted start date without altering the saved range, and the footer includes Go to today (navigates focus to today) and Clear (resets a pending draft or clears the committed range).',
  whenNotToUse:
    'Do not use for picking a single date; use DatePicker instead. Do not import into core bundles if a route renders no calendar.',
  compileTimeGuards: [
    'Imported from @boundui/ui/date-picker (plus @boundui/ui/date-picker/styles.css) alongside DatePicker to isolate calendar JS and CSS from core @boundui/ui.',
    'value and defaultValue use timezone-safe { start: string; end: string } ISO YYYY-MM-DD objects.',
    'startName and endName are paired in the type definition so forms always submit both range endpoints or neither.',
    'label: string is required; labelHidden keeps screen-reader naming intact.',
  ],
  props: [
    req('label', 'string', 'Accessible and visible field label.'),
    opt('labelHidden', 'boolean', 'Visually hides the label.', 'false'),
    opt(
      'value',
      'DateRange | null',
      'Controlled ISO date range ({ start: YYYY-MM-DD, end: YYYY-MM-DD }) or null. Reversed start/end pairs are ordered chronologically for display and hidden inputs.',
    ),
    opt('defaultValue', 'DateRange | null', 'Initial ISO date range when uncontrolled.'),
    opt(
      'onValueChange',
      '(value: DateRange | null) => void',
      'Called with the ordered ISO date range or null when a committed range is cleared.',
    ),
    opt('min', 'string', 'Earliest selectable ISO date (YYYY-MM-DD).'),
    opt('max', 'string', 'Latest selectable ISO date (YYYY-MM-DD).'),
    opt(
      'placeholder',
      'string',
      'Placeholder label shown when no date range is chosen.',
      `'Select date range'`,
    ),
    opt(
      'locale',
      'string',
      'BCP 47 locale tag for formatting dates, months, and weekdays (falls back safely to en-US if unsupported; UI control labels stay English).',
      `'en-US'`,
    ),
    opt(
      'weekStartsOn',
      '0 | 1 | 6',
      'First day of the calendar week (0 for Sunday, 1 for Monday, 6 for Saturday). Aligns column headers, grid layout, and Home/End keyboard navigation.',
      '0',
    ),
    opt(
      'presets',
      'readonly DateRangePreset[]',
      'Optional quick range buttons ({ label, value: DateRange | (() => DateRange) }) rendered above the calendar grid; factory presets resolve fresh on every popover open and disable automatically outside min/max.',
    ),
    opt(
      'clearable',
      'boolean',
      'Shows a Clear action in the calendar footer when a range or pending start date exists.',
      'true',
    ),
    opt(
      'required',
      'boolean',
      'Marks the label required visually and for assistive technology (advisory on popover triggers; enforce requiredness in form validation). An enclosing Field with required sets it too.',
      'false',
    ),
    opt(
      'disabled',
      'boolean',
      'Disables opening the calendar popover and disables hidden form inputs.',
      'false',
    ),
    opt(
      'startName',
      'string',
      'Form field name submitted via a hidden ISO start-date input (must be paired with endName).',
    ),
    opt(
      'endName',
      'string',
      'Form field name submitted via a hidden ISO end-date input (must be paired with startName).',
    ),
  ],
  keyboardMap: [
    key(
      'Enter / Space',
      'Opens the popover from the trigger, sets the start date on first press, and commits the ordered range on second press.',
    ),
    key(
      'ArrowLeft / ArrowRight',
      'Moves focus by one day and updates the live range preview (mirrors in RTL).',
    ),
    key('ArrowUp / ArrowDown', 'Moves focus by one week and updates the live range preview.'),
    key('Home / End', 'Moves focus to the start or end of the current week.'),
    key('PageUp / PageDown', 'Moves by one month (hold Shift to move by one year).'),
    key(
      'Escape',
      'Closes the popover, discards any uncommitted start date, and returns focus to the trigger.',
    ),
  ],
  guidance: [
    {
      doText:
        'Import @boundui/ui/date-picker/styles.css alongside @boundui/ui/styles.css on routes using DateRangePicker, and pass quick presets for common reporting windows.',
      dontText:
        'Pair two disconnected DatePicker controls when a single start-to-end range is needed.',
    },
  ],
  usageExample: `import { DateRangePicker, type DateRange } from '@boundui/ui/date-picker';

export function BillingWindowField({
  value,
  onChange,
}: {
  value: DateRange | null;
  onChange: (next: DateRange | null) => void;
}) {
  return (
    <DateRangePicker
      label="Billing window"
      value={value}
      onValueChange={onChange}
      min="2026-01-01"
      max="2027-12-31"
      startName="billingStart"
      endName="billingEnd"
    />
  );
}`,
};
