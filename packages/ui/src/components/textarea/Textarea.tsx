import { forwardRef, useState, type ComponentProps, type Ref } from 'react';
import { Input as BaseInput } from '@base-ui/react/input';
import type { AutoCompleteToken } from '@boundui/contracts/literals';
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
  showCount?: boolean | undefined;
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
export const Textarea = forwardRef<HTMLTextAreaElement, Omit<TextareaProps, 'ref'>>(
  function Textarea(
    {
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
      showCount,
      required,
      disabled,
      readOnly,
      name,
    },
    ref,
  ) {
    const field = useFieldContext();
    const isRequired = Boolean(required) || field.required;
    const [uncontrolledLength, setUncontrolledLength] = useState(() => defaultValue?.length ?? 0);
    const count = value !== undefined ? value.length : uncontrolledLength;
    const handleValueChange: ComponentProps<typeof BaseInput>['onValueChange'] =
      showCount && maxLength !== undefined && value === undefined
        ? (next, details) => {
            setUncontrolledLength(next.length);
            (onValueChange as ComponentProps<typeof BaseInput>['onValueChange'])?.(next, details);
          }
        : onValueChange;

    return (
      <LabeledControl label={label} labelHidden={labelHidden} required={isRequired}>
        <BaseInput
          ref={ref}
          render={<textarea rows={rows} />}
          className={cx(control.control, control.multiline)}
          value={value}
          defaultValue={defaultValue}
          onValueChange={handleValueChange}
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
        {showCount && maxLength !== undefined ? (
          <p className={control.counter} aria-live="polite">
            {count} / {maxLength}
          </p>
        ) : null}
      </LabeledControl>
    );
  },
);
