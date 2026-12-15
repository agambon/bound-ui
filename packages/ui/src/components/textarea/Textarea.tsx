import type { Ref } from 'react';
import { Input as BaseInput } from '@base-ui/react/input';
import type { AutoCompleteToken } from '@bound/contracts/literals';
import { useFieldContext } from '../field/field-context';
import { LabeledControl } from '../field/LabeledControl';
import { cx } from '../shared/cx';
import control from '../../styles/control.module.css';

export interface TextareaProps {
  label: string;
  labelHidden?: boolean | undefined;
  value?: string | undefined;
  defaultValue?: string | undefined;
  onValueChange?: ((value: string) => void) | undefined;
  onBlur?: (() => void) | undefined;
  placeholder?: string | undefined;
  rows?: number | undefined;
  autoComplete?: AutoCompleteToken | undefined;
  maxLength?: number | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  readOnly?: boolean | undefined;
  name?: string | undefined;
  ref?: Ref<HTMLTextAreaElement> | undefined;
}

/**
 * Renders a native <textarea> through Base UI's field control so it gets the same label,
 * description, and validity wiring as Input, with change events mapped to `onValueChange`.
 */
export function Textarea({
  label,
  labelHidden,
  value,
  defaultValue,
  onValueChange,
  onBlur,
  placeholder,
  rows = 4,
  autoComplete,
  maxLength,
  required,
  disabled,
  readOnly,
  name,
  ref,
}: TextareaProps) {
  const field = useFieldContext();
  const isRequired = Boolean(required) || field.required;

  return (
    <LabeledControl label={label} labelHidden={labelHidden} required={isRequired}>
      <BaseInput
        ref={ref}
        render={<textarea rows={rows} />}
        className={cx(control.control, control.multiline)}
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        // Wrapped so callers never receive the DOM event, matching onValueChange.
        onBlur={onBlur ? () => onBlur() : undefined}
        placeholder={placeholder}
        autoComplete={autoComplete}
        maxLength={maxLength}
        required={isRequired || undefined}
        disabled={disabled}
        readOnly={readOnly}
        name={name}
      />
    </LabeledControl>
  );
}
