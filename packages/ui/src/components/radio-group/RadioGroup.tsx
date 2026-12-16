import { useId } from 'react';
import { Field as BaseField } from '@base-ui/react/field';
import { Radio as BaseRadio } from '@base-ui/react/radio';
import { RadioGroup as BaseRadioGroup } from '@base-ui/react/radio-group';
import type { Orientation } from '@boundui/contracts/literals';
import { useFieldContext } from '../field/field-context';
import { RequiredMark } from '../field/RequiredMark';
import { cx } from '../shared/cx';
import { RadioDotIcon } from '../shared/icons';
import a11y from '../../styles/a11y.module.css';
import choice from '../../styles/choice.module.css';
import control from '../../styles/control.module.css';
import styles from './RadioGroup.module.css';

export interface RadioOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly disabled?: boolean | undefined;
}

export interface RadioGroupProps {
  label: string;
  labelHidden?: boolean | undefined;
  options: readonly RadioOption[];
  value?: string | undefined;
  defaultValue?: string | undefined;
  onValueChange?: ((value: string) => void) | undefined;
  orientation?: Orientation | undefined;
  name?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
}

export function RadioGroup({
  label,
  labelHidden,
  options,
  value,
  defaultValue,
  onValueChange,
  orientation = 'vertical',
  name,
  required,
  disabled,
}: RadioGroupProps) {
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const field = useFieldContext();
  const isRequired = Boolean(required || field.required);

  const content = (
    <>
      <div id={labelId} className={labelHidden ? a11y.srOnly : control.label}>
        {label}
        {isRequired ? <RequiredMark /> : null}
      </div>
      <BaseRadioGroup<string>
        className={cx(styles.group, styles[orientation])}
        aria-labelledby={labelId}
        aria-orientation={orientation}
        value={value}
        defaultValue={defaultValue}
        onValueChange={(next) => onValueChange?.(next)}
        name={name}
        required={isRequired || undefined}
        disabled={disabled}
      >
        {options.map((option, index) => {
          const optionLabelId = `${baseId}-option-${index}-label`;
          const optionDescriptionId = `${baseId}-option-${index}-description`;
          return (
            <BaseField.Item key={option.value}>
              <label
                className={cx(
                  choice.choice,
                  styles.option,
                  option.description ? styles.optionWithDescription : undefined,
                )}
              >
                <BaseRadio.Root
                  id={`${baseId}-option-${index}`}
                  className={styles.control}
                  value={option.value}
                  disabled={option.disabled}
                  aria-labelledby={optionLabelId}
                  aria-describedby={option.description ? optionDescriptionId : undefined}
                >
                  <BaseRadio.Indicator className={styles.indicator}>
                    <RadioDotIcon />
                  </BaseRadio.Indicator>
                </BaseRadio.Root>
                <span className={styles.text}>
                  <span id={optionLabelId} className={styles.optionLabel}>
                    {option.label}
                  </span>
                  {option.description ? (
                    <span id={optionDescriptionId} className={styles.description}>
                      {option.description}
                    </span>
                  ) : null}
                </span>
              </label>
            </BaseField.Item>
          );
        })}
      </BaseRadioGroup>
    </>
  );

  return field.insideField ? (
    content
  ) : (
    <BaseField.Root className={control.stack}>{content}</BaseField.Root>
  );
}
