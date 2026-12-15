import type { Ref } from 'react';
import { Input as BaseInput } from '@base-ui/react/input';
import type { AutoCompleteToken, InputMode } from '@bound/contracts/literals';
import { useFieldContext } from '../field/field-context';
import { LabeledControl } from '../field/LabeledControl';
import control from '../../styles/control.module.css';

export interface InputProps {
  label: string;
  labelHidden?: boolean | undefined;
  value?: string | undefined;
  defaultValue?: string | undefined;
  onValueChange?: ((value: string) => void) | undefined;
  onBlur?: (() => void) | undefined;
  placeholder?: string | undefined;
  type?: 'text' | 'search' | 'email' | 'url' | 'number' | 'password' | 'tel' | undefined;
  autoComplete?: AutoCompleteToken | undefined;
  inputMode?: InputMode | undefined;
  maxLength?: number | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  readOnly?: boolean | undefined;
  name?: string | undefined;
  ref?: Ref<HTMLInputElement> | undefined;
}

export function Input({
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
  required,
  disabled,
  readOnly,
  name,
  ref,
}: InputProps) {
  const field = useFieldContext();
  const isRequired = Boolean(required) || field.required;

  return (
    <LabeledControl label={label} labelHidden={labelHidden} required={isRequired}>
      <BaseInput
        ref={ref}
        className={control.control}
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
    </LabeledControl>
  );
}
