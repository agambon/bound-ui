import { TONES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req, union } from './_helpers.js';

export const tagGroupContract: ComponentContract = {
  id: 'tag-group',
  displayName: 'TagGroup',
  group: 'data-display',
  importPath: '@boundui/ui',
  baseUiPrimitive: 'None (semantic div group with ul list and remove buttons)',
  backing: { kind: 'native', element: 'div' },
  requiresLabel: true,
  summary:
    'A list of removable filter chips and tags with automatic keyboard focus recovery, RTL arrow navigation, and screen-reader announcements.',
  whenToUse:
    'Use above filterable tables, search results, or assignment summaries where users can dismiss individual filters or labels one by one. When focus is inside the group, removing a tag automatically moves focus to the next surviving tag, Clear all, or the group container.',
  whenNotToUse:
    'Do not use for static read-only status indicators; use Badge instead. Do not use for selecting multiple values from a dropdown; use MultiSelect.',
  compileTimeGuards: [
    'label: string and onRemove: (value: string) => void are required, preventing misuse as a non-interactive Badge.',
    `Each item tone accepts only ${union(TONES)}, mapped to verified status color pairs.`,
  ],
  props: [
    req('label', 'string', 'Accessible group name describing what the tags represent.'),
    opt(
      'labelHidden',
      'boolean',
      'Visually hides the group label while keeping it announced for screen readers.',
      'false',
    ),
    req(
      'items',
      'readonly TagItem[]',
      'Tags to render ({ value, label, tone?, disabled? }). Each value must be unique within items; update this array inside onRemove to commit removal.',
    ),
    req(
      'onRemove',
      '(value: string) => void',
      'Called with the removed tag value when a user clicks remove or presses Backspace/Delete.',
    ),
    opt(
      'onClearAll',
      '() => void',
      'Optional callback that renders a Clear all button at the end of the tag list (disabled automatically when no item is enabled).',
    ),
    opt('clearAllLabel', 'string', 'Visible label for the Clear all button.', `'Clear all'`),
    opt(
      'emptyText',
      'string',
      'Optional muted message shown when items is empty. Omit to render no empty copy.',
    ),
    opt('disabled', 'boolean', 'Disables removal and Clear all across the whole group.', 'false'),
  ],
  keyboardMap: [
    key('Tab / Shift+Tab', 'Moves focus through each tag remove button and the Clear all action.'),
    key(
      'ArrowLeft / ArrowRight',
      'Moves focus across enabled tag remove buttons (mirrors in RTL).',
    ),
    key('Home / End', 'Jumps focus to the first or last enabled tag remove button.'),
    key(
      'Enter / Space / Backspace / Delete',
      'Removes the focused tag and moves focus to the next surviving tag.',
    ),
  ],
  guidance: [
    {
      doText:
        'Keep tag labels concise (such as "Status: Overdue" or "Vendor: Acme") and pair with onClearAll when multiple filters stack.',
      dontText:
        'Pass a no-op onRemove just to style static labels; use Badge for non-interactive status pills.',
    },
  ],
  usageExample: `import { useState } from 'react';
import { TagGroup, type TagItem } from '@boundui/ui';

export function ActiveFilters() {
  const [filters, setFilters] = useState<readonly TagItem[]>([
    { value: 'status:overdue', label: 'Status: Overdue', tone: 'danger' },
    { value: 'vendor:acme', label: 'Vendor: Acme', tone: 'info' },
  ]);

  return (
    <TagGroup
      label="Active filters"
      items={filters}
      onRemove={(value) => setFilters((prev) => prev.filter((item) => item.value !== value))}
      onClearAll={() => setFilters([])}
      emptyText="No active filters"
    />
  );
}`,
};
