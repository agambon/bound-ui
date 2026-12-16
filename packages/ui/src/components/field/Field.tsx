import { useMemo, type ReactNode } from 'react';
import { Field as BaseField } from '@base-ui/react/field';
import control from '../../styles/control.module.css';
import { FieldContext } from './field-context';
import styles from './Field.module.css';

export interface FieldProps {
  description?: string | undefined;
  error?: string | undefined;
  required?: boolean | undefined;
  children: ReactNode;
}

/**
 * Adds a description, an error, and required state around one control that already owns its
 * label. Input and Textarea join this Base UI root directly, so `aria-describedby` and
 * `aria-invalid` link automatically and the control's own label stays the only label.
 */
export function Field({ description, error, required, children }: FieldProps) {
  const context = useMemo(() => ({ insideField: true, required: Boolean(required) }), [required]);

  return (
    <BaseField.Root className={control.stack} invalid={Boolean(error)}>
      <FieldContext.Provider value={context}>{children}</FieldContext.Provider>
      {description ? (
        <BaseField.Description className={styles.description}>{description}</BaseField.Description>
      ) : null}
      {error ? (
        <BaseField.Error className={styles.error} match>
          {error}
        </BaseField.Error>
      ) : null}
    </BaseField.Root>
  );
}
