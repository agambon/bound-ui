import { FIELDSET_VARIANTS } from '../../literals/index.js';
import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req, union } from './_helpers.js';

export const fieldsetContract: ComponentContract = {
  id: 'fieldset',
  displayName: 'Fieldset',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/fieldset',
  backing: { kind: 'base-ui', entries: ['fieldset'] },
  replaces: { element: 'fieldset' },
  requiresLabel: false,
  summary:
    'Groups related form controls under a visible legend and propagates disabled state across the section.',
  whenToUse:
    'Use to organize a multi-field form section such as a shipping address or billing settings under one accessible group name.',
  whenNotToUse:
    'Do not wrap a single input just to add help text or an error; use Field. Do not use for general layout cards outside forms.',
  compileTimeGuards: [
    'legend: string is required, so every fieldset has an accessible group name.',
    'description is a plain string linked to the fieldset via aria-describedby.',
    `variant accepts only ${union(FIELDSET_VARIANTS)}.`,
    'disabled propagates natively and through Base UI field context to contained controls.',
    'There is no className or style prop, so section borders and spacing always follow the design tokens.',
  ],
  props: [
    req('legend', 'string', 'Visible heading that names the fieldset for assistive technology.'),
    opt(
      'description',
      'string',
      'Optional help text linked to the fieldset with aria-describedby.',
    ),
    opt(
      'variant',
      union(FIELDSET_VARIANTS),
      'Visual framing: boxed for standalone groups, plain for borderless sections inside a Card, or inset for a transparent notched legend on the top border.',
      `'boxed'`,
    ),
    opt('disabled', 'boolean', 'Disables all form controls inside the fieldset.'),
    req('children', 'ReactNode', 'Form controls and fields belonging to the section.'),
  ],
  keyboardMap: [
    key('Tab', 'Moves focus through the enabled form controls inside the fieldset.'),
    key('Shift+Tab', 'Moves focus backward through the enabled form controls inside the fieldset.'),
  ],
  guidance: [
    {
      doText: 'Write a short, concrete legend that describes the whole group of controls.',
      dontText: 'Nest multiple fieldsets deep when flat headings or separate steps are clearer.',
    },
    {
      doText:
        'Use variant="plain" inside a bordered Card to avoid heavy double frames, and use boxed or inset for standalone form groups.',
      dontText: 'Stack multiple boxed Fieldset frames inside a bordered Card.',
    },
  ],
  usageExample: `import { Fieldset, Input } from '@boundui/ui';

export function ShippingSection({ disabled }: { disabled?: boolean }) {
  return (
    <Fieldset
      legend="Shipping address"
      description="Used to calculate delivery estimates."
      disabled={disabled}
    >
      <Input label="Street address" name="street" autoComplete="street-address" />
      <Input label="Postal code" name="postalCode" autoComplete="postal-code" />
    </Fieldset>
  );
}`,
};
