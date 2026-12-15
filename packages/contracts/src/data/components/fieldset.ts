import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const fieldsetContract: ComponentContract = {
  id: 'fieldset',
  displayName: 'Fieldset',
  group: 'form-controls',
  importPath: '@bound/ui',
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
  ],
  usageExample: `import { Fieldset, Input } from '@bound/ui';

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
