import { HEADING_LEVELS, TONES } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req, union } from './_helpers.js';

export const accordionContract: ComponentContract = {
  id: 'accordion',
  displayName: 'Accordion',
  group: 'navigation',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/accordion',
  backing: { kind: 'base-ui', entries: ['accordion'] },
  requiresLabel: false,
  summary:
    'A vertical list of headings that expand and collapse stacked content panels, one or many at a time.',
  whenToUse:
    'Use to organize related sections such as FAQs or grouped settings so users can scan headings before opening details.',
  whenNotToUse:
    'Do not use for a single expandable section; use Collapsible. Do not use for peer views that should never stack; use Tabs.',
  compileTimeGuards: [
    'AccordionItem requires value, title, and content, so every header has a matching panel.',
    `AccordionItem badge.tone accepts only ${union(TONES)}.`,
    `headingLevel accepts only ${HEADING_LEVELS.join(' | ')}, keeping headings aligned with document outline levels.`,
    'There is no className or style prop, so accordion borders, spacing, and focus rings follow the tokens.',
  ],
  props: [
    req(
      'items',
      'readonly AccordionItem[]',
      'Sections in order. AccordionItem is { value: string; title: string; summary?: string; badge?: { label: string; tone?: StatusTone }; content: ReactNode; disabled?: boolean }. Optional summary and badge align before the chevron in collapsed headers so status is scannable without expanding.',
    ),
    opt('value', 'readonly string[]', 'Controlled list of currently open item values.'),
    opt('defaultValue', 'readonly string[]', 'Initial list of open item values when uncontrolled.'),
    opt(
      'onValueChange',
      '(value: string[]) => void',
      'Called with the updated list of open item values.',
    ),
    opt(
      'multiple',
      'boolean',
      'Allows more than one section to stay open at the same time.',
      'false',
    ),
    opt(
      'headingLevel',
      HEADING_LEVELS.join(' | '),
      'Semantic heading level (h2, h3, or h4) rendered for each item header.',
      '3',
    ),
  ],
  keyboardMap: [
    key('Enter', 'Toggles the focused section panel.'),
    key('Space', 'Toggles the focused section panel.'),
    key(
      'Tab',
      'Moves focus to the next accordion header or focusable control inside an open panel.',
    ),
    key('Shift+Tab', 'Moves focus to the previous focusable control or accordion header.'),
  ],
  guidance: [
    {
      doText: 'Set headingLevel to match the surrounding page outline.',
      dontText:
        'Hide primary task actions inside collapsed panels that users must always complete.',
    },
    {
      doText:
        'Use AccordionItem summary and badge for collapsed status metadata, and compose Checkbox with Collapsible for checklist rows with expandable instructions.',
      dontText:
        'Nest interactive checkboxes or buttons inside an Accordion trigger button, or duplicate steps into separate Checkbox and Accordion lists.',
    },
  ],
  usageExample: `import { Accordion } from '@boundui/ui';

export function GovernanceFaq() {
  return (
    <Accordion
      defaultValue={['tokens']}
      headingLevel={3}
      items={[
        {
          value: 'tokens',
          title: 'What are protected tokens?',
          content: 'Protected tokens lock color and spacing contrast across themes.',
        },
        {
          value: 'lint',
          title: 'How does drift linting run?',
          content: 'ESLint and Stylelint flag raw values in governed app files.',
        },
      ]}
    />
  );
}`,
};
