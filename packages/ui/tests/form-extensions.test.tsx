import { useState } from 'react';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Field, Input } from '../src/index';
import { CheckboxGroup } from '../src/components/checkbox-group/CheckboxGroup';
import { Fieldset } from '../src/components/fieldset/Fieldset';
import { NumberField } from '../src/components/number-field/NumberField';
import { RadioGroup } from '../src/components/radio-group/RadioGroup';
import { renderUi } from './render';

describe('RadioGroup', () => {
  const options = [
    { value: 'starter', label: 'Starter', description: 'Up to 3 members.' },
    { value: 'team', label: 'Team', disabled: true, description: 'Temporarily unavailable.' },
    { value: 'pro', label: 'Pro', description: 'Unlimited seats.' },
  ] as const;

  it('renders a labeled radiogroup and selects via click and arrow keys while skipping disabled options', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <RadioGroup
        label="Billing plan"
        name="plan"
        options={options}
        defaultValue="starter"
        onValueChange={onValueChange}
      />,
    );

    const group = screen.getByRole('radiogroup', { name: 'Billing plan' });
    expect(group).toHaveAttribute('aria-orientation', 'vertical');

    const starter = within(group).getByRole('radio', { name: 'Starter' });
    const team = within(group).getByRole('radio', { name: 'Team' });
    const pro = within(group).getByRole('radio', { name: 'Pro' });

    expect(starter).toBeChecked();
    expect(starter).toHaveAccessibleDescription('Up to 3 members.');
    expect(team).toHaveAttribute('aria-disabled', 'true');

    // Clicking a disabled option does not change selection.
    await user.click(team);
    expect(starter).toBeChecked();
    expect(onValueChange).not.toHaveBeenCalled();

    // Clicking an enabled option updates selection and emits the string value.
    await user.click(pro);
    expect(pro).toBeChecked();
    expect(onValueChange).toHaveBeenLastCalledWith('pro');

    // Arrow key navigation skips disabled options and updates selection.
    starter.focus();
    await user.keyboard('{ArrowDown}');
    expect(pro).toHaveFocus();
    expect(pro).toBeChecked();

    await user.keyboard('{ArrowUp}');
    expect(starter).toHaveFocus();
    expect(starter).toBeChecked();
    expect(onValueChange).toHaveBeenLastCalledWith('starter');
  });

  it('supports horizontal orientation, labelHidden, required, and group disabled state', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <RadioGroup
        label="Density"
        labelHidden
        orientation="horizontal"
        required
        disabled
        options={[
          { value: 'comfortable', label: 'Comfortable' },
          { value: 'compact', label: 'Compact' },
        ]}
        onValueChange={onValueChange}
      />,
    );

    const group = screen.getByRole('radiogroup', { name: 'Density' });
    expect(group).toHaveAttribute('aria-orientation', 'horizontal');
    expect(group).toHaveAttribute('aria-required', 'true');
    expect(group).toHaveAttribute('aria-disabled', 'true');

    await user.click(within(group).getByRole('radio', { name: 'Compact' }));
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe('CheckboxGroup', () => {
  const options = [
    { value: 'email', label: 'Email', description: 'Daily digest.' },
    { value: 'sms', label: 'SMS', description: 'Outage alerts.' },
    { value: 'fax', label: 'Fax', disabled: true },
  ] as const;

  it('toggles multiple selections and emits string arrays through onValueChange', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <CheckboxGroup
        label="Notification channels"
        name="channels"
        options={options}
        onValueChange={onValueChange}
      />,
    );

    const group = screen.getByRole('group', { name: 'Notification channels' });
    const email = within(group).getByRole('checkbox', { name: 'Email' });
    const sms = within(group).getByRole('checkbox', { name: 'SMS' });
    const fax = within(group).getByRole('checkbox', { name: 'Fax' });

    expect(email).toHaveAccessibleDescription('Daily digest.');
    expect(fax).toHaveAttribute('aria-disabled', 'true');

    await user.click(email);
    expect(email).toBeChecked();
    expect(onValueChange).toHaveBeenLastCalledWith(['email']);

    await user.click(sms);
    expect(sms).toBeChecked();
    expect(onValueChange).toHaveBeenLastCalledWith(['email', 'sms']);

    await user.click(fax);
    expect(fax).not.toBeChecked();
    expect(onValueChange).toHaveBeenCalledTimes(2);

    await user.click(email);
    expect(email).not.toBeChecked();
    expect(onValueChange).toHaveBeenLastCalledWith(['sms']);
  });

  it('cycles selectAllLabel from none to all enabled to none and shows indeterminate state when partial', async () => {
    function ControlledChannels() {
      const [selected, setSelected] = useState<string[]>([]);
      return (
        <CheckboxGroup
          label="Channels"
          selectAllLabel="Select all channels"
          options={options}
          value={selected}
          onValueChange={setSelected}
        />
      );
    }

    const { user } = renderUi(<ControlledChannels />);
    const group = screen.getByRole('group', { name: 'Channels' });
    const selectAll = within(group).getByRole('checkbox', { name: 'Select all channels' });
    const email = within(group).getByRole('checkbox', { name: 'Email' });
    const sms = within(group).getByRole('checkbox', { name: 'SMS' });
    const fax = within(group).getByRole('checkbox', { name: 'Fax' });

    // Starts unchecked (none).
    expect(selectAll).toHaveAttribute('aria-checked', 'false');
    expect(selectAll).not.toHaveAttribute('data-indeterminate');

    // First click checks all enabled options.
    await user.click(selectAll);
    expect(selectAll).toHaveAttribute('aria-checked', 'true');
    expect(selectAll).toHaveAttribute('data-checked', '');
    expect(email).toBeChecked();
    expect(sms).toBeChecked();
    expect(fax).not.toBeChecked();

    // Second click clears back to none.
    await user.click(selectAll);
    expect(selectAll).toHaveAttribute('aria-checked', 'false');
    expect(email).not.toBeChecked();
    expect(sms).not.toBeChecked();

    // Selecting one option puts the parent toggle in the indeterminate state.
    await user.click(email);
    expect(selectAll).toHaveAttribute('aria-checked', 'mixed');
    expect(selectAll).toHaveAttribute('data-indeterminate', '');

    // Selecting the remaining enabled option returns the parent toggle to checked.
    await user.click(sms);
    expect(selectAll).toHaveAttribute('aria-checked', 'true');
    expect(selectAll).not.toHaveAttribute('data-indeterminate');
  });

  it('supports labelHidden, disabled group state, and form field name on child checkboxes', async () => {
    const onValueChange = vi.fn();
    const { container, user } = renderUi(
      <CheckboxGroup
        label="Scopes"
        labelHidden
        name="scopes"
        disabled
        selectAllLabel="All scopes"
        options={[
          { value: 'read', label: 'Read' },
          { value: 'write', label: 'Write' },
        ]}
        onValueChange={onValueChange}
      />,
    );

    const group = screen.getByRole('group', { name: 'Scopes' });
    const inputs = [...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    // Child inputs carry name="scopes"; the parent select-all input omits name.
    expect(inputs.filter((input) => input.name === 'scopes')).toHaveLength(2);

    await user.click(within(group).getByRole('checkbox', { name: 'All scopes' }));
    await user.click(within(group).getByRole('checkbox', { name: 'Read' }));
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe('Fieldset', () => {
  it('exposes legend as the accessible group name, links description, and propagates disabled state', async () => {
    const onRadioChange = vi.fn();
    const onCheckboxChange = vi.fn();
    const { user } = renderUi(
      <Fieldset
        legend="Shipping address"
        description="Used to calculate delivery estimates."
        disabled
      >
        <Input label="Street address" />
        <NumberField label="Floor" defaultValue={2} />
        <RadioGroup
          label="Delivery speed"
          options={[
            { value: 'standard', label: 'Standard' },
            { value: 'express', label: 'Express' },
          ]}
          onValueChange={onRadioChange}
        />
        <CheckboxGroup
          label="Delivery options"
          options={[{ value: 'signature', label: 'Require signature' }]}
          onValueChange={onCheckboxChange}
        />
        <button type="button">Verify</button>
      </Fieldset>,
    );

    const fieldset = screen.getByRole('group', { name: 'Shipping address' });
    expect(fieldset.tagName).toBe('FIELDSET');
    expect(fieldset).toHaveAccessibleDescription('Used to calculate delivery estimates.');
    expect(fieldset).toBeDisabled();

    // Native button and Base UI controls all receive the disabled state.
    expect(within(fieldset).getByRole('button', { name: 'Verify' })).toBeDisabled();
    expect(within(fieldset).getByRole('textbox', { name: 'Street address' })).toBeDisabled();
    expect(within(fieldset).getByRole('textbox', { name: 'Floor' })).toBeDisabled();

    await user.click(within(fieldset).getByRole('radio', { name: 'Express' }));
    expect(onRadioChange).not.toHaveBeenCalled();

    await user.click(within(fieldset).getByRole('checkbox', { name: 'Require signature' }));
    expect(onCheckboxChange).not.toHaveBeenCalled();
  });

  it.each(['boxed', 'plain', 'inset'] as const)(
    'supports variant="%s" while keeping the legend accessible name and description wiring',
    (variant) => {
      renderUi(
        <Fieldset
          legend={`Group ${variant}`}
          description={`Details for ${variant}.`}
          variant={variant}
        >
          <Input label={`Field ${variant}`} />
        </Fieldset>,
      );

      const group = screen.getByRole('group', { name: `Group ${variant}` });
      expect(group.tagName).toBe('FIELDSET');
      expect(group).toHaveAccessibleDescription(`Details for ${variant}.`);
      expect(within(group).getByRole('textbox', { name: `Field ${variant}` })).toBeInTheDocument();
    },
  );
});

describe('NumberField', () => {
  it('steps via increment and decrement buttons, clamps to min and max, and emits number or null', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <NumberField
        label="Team seats"
        defaultValue={2}
        min={0}
        max={5}
        step={2}
        onValueChange={onValueChange}
      />,
    );

    const input = screen.getByRole('textbox', { name: 'Team seats' });
    const decrement = screen.getByRole('button', { name: 'Decrease' });
    const increment = screen.getByRole('button', { name: 'Increase' });

    expect(input).toHaveValue('2');

    await user.click(increment);
    expect(input).toHaveValue('4');
    expect(onValueChange).toHaveBeenLastCalledWith(4);

    // Next step clamps to max (5) and disables the Increase button.
    await user.click(increment);
    expect(input).toHaveValue('5');
    expect(onValueChange).toHaveBeenLastCalledWith(5);
    expect(increment).toBeDisabled();

    // Stepping down to min (0) clamps and disables the Decrease button.
    await user.click(decrement);
    expect(input).toHaveValue('3');
    await user.click(decrement);
    expect(input).toHaveValue('1');
    await user.click(decrement);
    expect(input).toHaveValue('0');
    expect(onValueChange).toHaveBeenLastCalledWith(0);
    expect(decrement).toBeDisabled();

    // Clearing the field emits null.
    await user.clear(input);
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });

  it('prevents stepping when disabled or readOnly and joins Field required state', async () => {
    const onDisabledChange = vi.fn();
    const onReadOnlyChange = vi.fn();
    const { user } = renderUi(
      <>
        <NumberField
          label="Disabled count"
          defaultValue={3}
          disabled
          onValueChange={onDisabledChange}
        />
        <Field description="Fixed quota" required>
          <NumberField
            label="Read only count"
            defaultValue={7}
            readOnly
            onValueChange={onReadOnlyChange}
          />
        </Field>
      </>,
    );

    const disabledInput = screen.getByRole('textbox', { name: 'Disabled count' });
    expect(disabledInput).toBeDisabled();

    const readOnlyInput = screen.getByRole('textbox', { name: 'Read only count' });
    expect(readOnlyInput).toHaveAttribute('readonly');
    expect(readOnlyInput).toBeRequired();
    expect(readOnlyInput).toHaveAccessibleDescription('Fixed quota');

    const decreaseButtons = screen.getAllByRole('button', { name: 'Decrease' });
    const increaseButtons = screen.getAllByRole('button', { name: 'Increase' });

    for (const button of [...decreaseButtons, ...increaseButtons]) {
      await user.click(button);
    }

    expect(onDisabledChange).not.toHaveBeenCalled();
    expect(onReadOnlyChange).not.toHaveBeenCalled();
    expect(disabledInput).toHaveValue('3');
    expect(readOnlyInput).toHaveValue('7');
  });

  it('supports keyboard stepping, format options, and labelHidden', async () => {
    const onValueChange = vi.fn();
    const { user } = renderUi(
      <NumberField
        label="Discount rate"
        labelHidden
        defaultValue={10}
        min={0}
        max={25}
        step={5}
        format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
        onValueChange={onValueChange}
      />,
    );

    const input = screen.getByRole('textbox', { name: 'Discount rate' });
    expect(input).toHaveValue('10.00');

    input.focus();
    await user.keyboard('{ArrowUp}');
    expect(onValueChange).toHaveBeenLastCalledWith(15);
    expect(input).toHaveValue('15.00');

    await user.keyboard('{End}');
    expect(onValueChange).toHaveBeenLastCalledWith(25);
    expect(input).toHaveValue('25.00');

    await user.keyboard('{Home}');
    expect(onValueChange).toHaveBeenLastCalledWith(0);
    expect(input).toHaveValue('0.00');
  });
});
