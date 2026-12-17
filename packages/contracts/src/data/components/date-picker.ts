import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const datePickerContract: ComponentContract = {
  id: 'date-picker',
  displayName: 'DatePicker',
  group: 'form-controls',
  importPath: '@boundui/ui/date-picker',
  baseUiPrimitive: '@base-ui/react/popover',
  backing: { kind: 'base-ui', entries: ['popover'] },
  requiresLabel: true,
  summary:
    'A single-date calendar popover with ISO YYYY-MM-DD values, RTL keyboard navigation, and 44px touch cells. Imported separately from @boundui/ui/date-picker.',
  whenToUse:
    'Use for scheduling dates, billing cutoffs, and deadlines where visual calendar navigation helps pick the right day of week. The footer includes Today (selects today and closes) and Clear.',
  whenNotToUse:
    'Do not use for start-to-end date windows (use DateRangePicker) or distant birth dates where typing a year is faster (use Input type="date" or structured inputs). Do not import into core bundles if a page does not render a calendar.',
  compileTimeGuards: [
    'Imported from @boundui/ui/date-picker (plus @boundui/ui/date-picker/styles.css) to isolate calendar JS and CSS from core @boundui/ui.',
    'value, defaultValue, min, and max use timezone-safe ISO YYYY-MM-DD strings.',
    'label: string is required; labelHidden keeps screen-reader naming intact.',
  ],
  props: [
    req('label', 'string', 'Accessible and visible field label.'),
    opt('labelHidden', 'boolean', 'Visually hides the label.', 'false'),
    opt('value', 'string | null', 'Controlled ISO date string (YYYY-MM-DD) or null.'),
    opt('defaultValue', 'string | null', 'Initial ISO date string when uncontrolled.'),
    opt(
      'onValueChange',
      '(value: string | null) => void',
      'Called with the selected ISO date string or null when cleared.',
    ),
    opt('min', 'string', 'Earliest selectable ISO date (YYYY-MM-DD).'),
    opt('max', 'string', 'Latest selectable ISO date (YYYY-MM-DD).'),
    opt(
      'placeholder',
      'string',
      'Placeholder label shown when no date is chosen.',
      `'Select date'`,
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
      'clearable',
      'boolean',
      'Shows a Clear action in the calendar footer when a date is selected.',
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
      'Disables opening the calendar popover and disables the hidden form input.',
      'false',
    ),
    opt('name', 'string', 'Form field name submitted via a hidden ISO date input.'),
  ],
  keyboardMap: [
    key('Enter / Space', 'Opens the calendar popover from the trigger or selects the focused day.'),
    key('ArrowLeft / ArrowRight', 'Moves focus by one day (automatically mirrors in RTL).'),
    key('ArrowUp / ArrowDown', 'Moves focus by one week.'),
    key('Home / End', 'Moves focus to the start or end of the current week.'),
    key('PageUp / PageDown', 'Moves by one month (hold Shift to move by one year).'),
    key('Escape', 'Closes the calendar popover and returns focus to the trigger.'),
  ],
  guidance: [
    {
      doText:
        'Import @boundui/ui/date-picker/styles.css alongside @boundui/ui/styles.css on routes using DatePicker.',
      dontText:
        'Store local Date objects with timezone offsets when a calendar date string (YYYY-MM-DD) is what the API expects.',
    },
  ],
  usageExample: `import { DatePicker } from '@boundui/ui/date-picker';

export function DueDateField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (next: string | null) => void;
}) {
  return (
    <DatePicker
      label="Invoice due date"
      value={value}
      onValueChange={onChange}
      min="2026-01-01"
    />
  );
}`,
};
