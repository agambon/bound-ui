import { NumberField as BaseNumberField } from '@base-ui/react/number-field';
import { useFieldContext } from '../field/field-context';
import { LabeledControl } from '../field/LabeledControl';
import { cx } from '../shared/cx';
import { MinusIcon, PlusIcon } from '../shared/icons';
import control from '../../styles/control.module.css';
import styles from './NumberField.module.css';

export interface NumberFieldProps {
  label: string;
  labelHidden?: boolean | undefined;
  value?: number | null | undefined;
  defaultValue?: number | undefined;
  onValueChange?: ((value: number | null) => void) | undefined;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  format?: Intl.NumberFormatOptions | undefined;
  name?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  readOnly?: boolean | undefined;
}

export function NumberField({
  label,
  labelHidden,
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  step,
  format,
  name,
  required,
  disabled,
  readOnly,
}: NumberFieldProps) {
  const field = useFieldContext();
  const isRequired = Boolean(required || field.required);

  return (
    <LabeledControl label={label} labelHidden={labelHidden} required={isRequired}>
      <BaseNumberField.Root
        className={styles.root}
        value={value}
        defaultValue={defaultValue}
        onValueChange={(next) => onValueChange?.(next)}
        min={min}
        max={max}
        step={step}
        format={format}
        name={name}
        required={isRequired || undefined}
        disabled={disabled}
        readOnly={readOnly}
      >
        <BaseNumberField.Group className={cx(control.control, styles.group)}>
          <BaseNumberField.Decrement
            className={cx(styles.stepper, styles.decrement)}
            aria-label="Decrease"
          >
            <MinusIcon />
          </BaseNumberField.Decrement>
          <BaseNumberField.Input className={styles.input} />
          <BaseNumberField.Increment
            className={cx(styles.stepper, styles.increment)}
            aria-label="Increase"
          >
            <PlusIcon />
          </BaseNumberField.Increment>
        </BaseNumberField.Group>
      </BaseNumberField.Root>
    </LabeledControl>
  );
}
