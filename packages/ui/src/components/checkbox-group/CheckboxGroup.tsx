import { useId, useMemo } from 'react';
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { CheckboxGroup as BaseCheckboxGroup } from '@base-ui/react/checkbox-group';
import { Field as BaseField } from '@base-ui/react/field';
import { useFieldContext } from '../field/field-context';
import { cx } from '../shared/cx';
import { CheckIcon, MinusIcon } from '../shared/icons';
import a11y from '../../styles/a11y.module.css';
import choice from '../../styles/choice.module.css';
import control from '../../styles/control.module.css';
import checkboxStyles from '../checkbox/Checkbox.module.css';
import styles from './CheckboxGroup.module.css';

export interface CheckboxGroupOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly disabled?: boolean | undefined;
}

export interface CheckboxGroupProps {
  label: string;
  labelHidden?: boolean | undefined;
  options: readonly CheckboxGroupOption[];
  value?: readonly string[] | undefined;
  defaultValue?: readonly string[] | undefined;
  onValueChange?: ((value: string[]) => void) | undefined;
  selectAllLabel?: string | undefined;
  name?: string | undefined;
  disabled?: boolean | undefined;
}

export function CheckboxGroup({
  label,
  labelHidden,
  options,
  value,
  defaultValue,
  onValueChange,
  selectAllLabel,
  name,
  disabled,
}: CheckboxGroupProps) {
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const field = useFieldContext();

  const mutableValue = useMemo(() => (value ? [...value] : undefined), [value]);
  const mutableDefaultValue = useMemo(
    () => (defaultValue ? [...defaultValue] : undefined),
    [defaultValue],
  );
  const hasEnabledOption = useMemo(() => options.some((option) => !option.disabled), [options]);

  // Include enabled options and any pre-selected disabled options so the parent toggle marks
  // checked once every enabled option is selected while preserving disabled selections.
  const allValues = useMemo(() => {
    if (selectAllLabel === undefined) return undefined;
    const activeSelection = new Set(value ?? defaultValue);
    const values = options
      .filter((option) => !option.disabled || activeSelection.has(option.value))
      .map((option) => option.value);
    return values.length > 0 ? values : undefined;
  }, [selectAllLabel, options, value, defaultValue]);

  const content = (
    <>
      <div id={labelId} className={labelHidden ? a11y.srOnly : control.label}>
        {label}
      </div>
      <BaseCheckboxGroup
        className={styles.group}
        aria-labelledby={labelId}
        value={mutableValue}
        defaultValue={mutableDefaultValue}
        onValueChange={(next) => onValueChange?.(next)}
        allValues={allValues}
        disabled={disabled}
      >
        {selectAllLabel !== undefined ? (
          <BaseField.Item>
            <label className={cx(choice.choice, styles.selectAll)}>
              <BaseCheckbox.Root
                id={`${baseId}-select-all`}
                parent
                className={cx(checkboxStyles.box, styles.hoverBox)}
                disabled={disabled || !hasEnabledOption}
              >
                <BaseCheckbox.Indicator
                  className={checkboxStyles.indicator}
                  render={(props, state) => (
                    <span {...props}>{state.indeterminate ? <MinusIcon /> : <CheckIcon />}</span>
                  )}
                />
              </BaseCheckbox.Root>
              <span>{selectAllLabel}</span>
            </label>
          </BaseField.Item>
        ) : null}
        <div className={styles.options}>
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
                  <BaseCheckbox.Root
                    id={`${baseId}-option-${index}`}
                    className={cx(checkboxStyles.box, styles.hoverBox)}
                    value={option.value}
                    name={name}
                    disabled={option.disabled}
                    aria-labelledby={optionLabelId}
                    aria-describedby={option.description ? optionDescriptionId : undefined}
                  >
                    <BaseCheckbox.Indicator className={checkboxStyles.indicator}>
                      <CheckIcon />
                    </BaseCheckbox.Indicator>
                  </BaseCheckbox.Root>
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
        </div>
      </BaseCheckboxGroup>
    </>
  );

  return field.insideField ? (
    content
  ) : (
    <BaseField.Root className={control.stack}>{content}</BaseField.Root>
  );
}
