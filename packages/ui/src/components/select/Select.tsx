import { forwardRef, type Ref } from 'react';
import { Select as BaseSelect } from '@base-ui/react/select';
import { usePortalContainer } from '../../theme/portal-container';
import { useFieldContext } from '../field/field-context';
import { RequiredMark } from '../field/RequiredMark';
import { cx } from '../shared/cx';
import { CheckIcon, ChevronDownIcon } from '../shared/icons';
import a11y from '../../styles/a11y.module.css';
import control from '../../styles/control.module.css';
import popup from '../../styles/popup.module.css';

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly disabled?: boolean | undefined;
}

export interface SelectProps {
  label: string;
  labelHidden?: boolean | undefined;
  options: readonly SelectOption[];
  value?: string | null | undefined;
  defaultValue?: string | undefined;
  onValueChange?: ((value: string) => void) | undefined;
  placeholder?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  name?: string | undefined;
  ref?: Ref<HTMLButtonElement> | undefined;
}

export const Select = forwardRef<HTMLButtonElement, Omit<SelectProps, 'ref'>>(function Select(
  {
    label,
    labelHidden,
    options,
    value,
    defaultValue,
    onValueChange,
    placeholder,
    required,
    disabled,
    name,
  },
  ref,
) {
  const container = usePortalContainer();
  const field = useFieldContext();
  const isRequired = Boolean(required || field.required);

  return (
    <BaseSelect.Root
      items={options}
      value={value}
      defaultValue={defaultValue}
      // Options never include a null item, so null only appears if Base UI clears the value.
      onValueChange={(next: string | null) => {
        if (next !== null) onValueChange?.(next);
      }}
      required={isRequired || undefined}
      disabled={disabled}
      name={name}
    >
      <div className={control.stack}>
        <BaseSelect.Label className={labelHidden ? a11y.srOnly : control.label}>
          {label}
          {isRequired ? <RequiredMark /> : null}
        </BaseSelect.Label>
        <BaseSelect.Trigger ref={ref} className={cx(control.control, control.trigger)}>
          <BaseSelect.Value
            className={(state) => (state.placeholder ? control.placeholder : undefined)}
            placeholder={placeholder}
          />
          <BaseSelect.Icon className={control.adornment}>
            <ChevronDownIcon />
          </BaseSelect.Icon>
        </BaseSelect.Trigger>
      </div>
      <BaseSelect.Portal container={container}>
        <BaseSelect.Positioner
          className={popup.positioner}
          alignItemWithTrigger={false}
          sideOffset={6}
        >
          <BaseSelect.Popup className={popup.surface}>
            <BaseSelect.List className={popup.list}>
              {options.map((option) => (
                <BaseSelect.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className={cx(popup.item, Boolean(option.description) && popup.itemWithDesc)}
                >
                  <span className={popup.slot}>
                    <BaseSelect.ItemIndicator className={popup.indicator}>
                      <CheckIcon />
                    </BaseSelect.ItemIndicator>
                  </span>
                  {option.description ? (
                    <span className={popup.itemStack}>
                      <BaseSelect.ItemText className={popup.itemText}>
                        {option.label}
                      </BaseSelect.ItemText>
                      <span className={popup.itemDescription}>{option.description}</span>
                    </span>
                  ) : (
                    <BaseSelect.ItemText className={popup.itemText}>
                      {option.label}
                    </BaseSelect.ItemText>
                  )}
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
});
