import { SIZES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req, union } from './_helpers.js';

export const toggleGroupContract: ComponentContract = {
  id: 'toggle-group',
  displayName: 'ToggleGroup',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/toggle-group',
  backing: { kind: 'base-ui', entries: ['toggle-group', 'toggle'] },
  requiresLabel: true,
  summary:
    'A labeled row of buttons where one stays pressed, for choosing one of a few visible options.',
  whenToUse:
    'Use for a small set of mutually exclusive options with short labels that fit cleanly on one row, such as Theme, Density, or compact category filters.',
  whenNotToUse:
    'Do not use for navigation between panels; use Tabs. Do not use when options wrap into multiple rows on desktop or take more than a quick scan to parse; use Select or individual toggle buttons.',
  compileTimeGuards: [
    'label: string is required and names the group for screen readers.',
    'value and onValueChange are required, so your code always owns the selected value.',
    'value accepts null only as an explicit "nothing selected yet" state; onValueChange always reports a string.',
    `size accepts only ${union(SIZES)}.`,
  ],
  props: [
    req('label', 'string', 'Accessible name of the group.'),
    req(
      'options',
      'readonly ToggleGroupOption[]',
      'Options in display order. ToggleGroupOption is { value: string; label: string; disabled?: boolean }.',
    ),
    req(
      'value',
      'string | null',
      'Currently pressed option value, or null while nothing is selected, such as before a saved preference loads. Pressing the active option keeps it selected.',
    ),
    req('onValueChange', '(value: string) => void', 'Called with the newly pressed value.'),
    opt('size', union(SIZES), 'Control height from the density tokens.', `'md'`),
  ],
  keyboardMap: [
    key('ArrowRight', 'Moves focus to the next option, wrapping at the end.'),
    key('ArrowLeft', 'Moves focus to the previous option, wrapping at the start.'),
    key('Home', 'Moves focus to the first option.'),
    key('End', 'Moves focus to the last option.'),
    key('Enter', 'Presses the focused option.'),
    key('Space', 'Presses the focused option.'),
  ],
  guidance: [
    {
      doText: 'Use short, parallel option labels.',
      dontText: 'Mix icons and words across options in the same group.',
    },
  ],
  usageExample: `import { ToggleGroup } from '@boundui/ui';

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'contrast', label: 'Contrast' },
] as const;

export function ThemeToggle({ theme, onTheme }: { theme: string; onTheme: (v: string) => void }) {
  return <ToggleGroup label="Theme" options={THEMES} value={theme} onValueChange={onTheme} />;
}`,
};
