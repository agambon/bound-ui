import { forwardRef, type Ref } from 'react';
import { Input as BaseInput } from '@base-ui/react/input';
import type { AutoCompleteToken, InputMode, InputType } from '@boundui/contracts/literals';
import { useFieldContext } from '../field/field-context';
import { LabeledControl } from '../field/LabeledControl';
import { cx } from '../shared/cx';
import control from '../../styles/control.module.css';

export interface InputProps {
  label: string;
  labelHidden?: boolean | undefined;
  value?: string | undefined;
  defaultValue?: string | undefined;
  onValueChange?: ((value: string) => void) | undefined;
  onBlur?: (() => void) | undefined;
  placeholder?: string | undefined;
  type?: InputType | undefined;
  autoComplete?: AutoCompleteToken | undefined;
  inputMode?: InputMode | undefined;
  maxLength?: number | undefined;
  prefix?: string | undefined;
  suffix?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  readOnly?: boolean | undefined;
  name?: string | undefined;
  ref?: Ref<HTMLInputElement> | undefined;
}

export const Input = forwardRef<HTMLInputElement, Omit<InputProps, 'ref'>>(function Input(
  {
    label,
    labelHidden,
    value,
    defaultValue,
    onValueChange,
    onBlur,
    placeholder,
    type = 'text',
    autoComplete,
    inputMode,
    maxLength,
    prefix,
    suffix,
    required,
    disabled,
    readOnly,
    name,
  },
  ref,
) {
  const field = useFieldContext();
  const isRequired = Boolean(required) || field.required;
  const hasAffix = Boolean(prefix || suffix);

  const inputNode = (
    <BaseInput
      ref={ref}
      className={hasAffix ? control.affixInput : control.control}
      type={type}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      // Wrapped so callers never receive the DOM event, matching onValueChange and onClick.
      onBlur={onBlur ? () => onBlur() : undefined}
      placeholder={placeholder}
      autoComplete={autoComplete}
      inputMode={inputMode}
      maxLength={maxLength}
      required={isRequired || undefined}
      disabled={disabled}
      readOnly={readOnly}
      name={name}
    />
  );

  return (
    <LabeledControl label={label} labelHidden={labelHidden} required={isRequired}>
      {hasAffix ? (
        <div className={cx(control.control, control.affixGroup)}>
          {prefix ? (
            <span className={control.affix} aria-hidden="true">
              {prefix}
            </span>
          ) : null}
          {inputNode}
          {suffix ? (
            <span className={control.affix} aria-hidden="true">
              {suffix}
            </span>
          ) : null}
        </div>
      ) : (
        inputNode
      )}
    </LabeledControl>
  );
});
