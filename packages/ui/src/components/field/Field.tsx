import { useId, useMemo, type ReactNode } from 'react';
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
 * label. Input and Textarea join this Base UI root directly, while custom controls read
 * `invalid` and `describedBy` from FieldContext so every control keeps one label and full wiring.
 */
export function Field({ description, error, required, children }: FieldProps) {
  const descriptionId = useId();
  const errorId = useId();
  const describedBy =
    [description ? descriptionId : undefined, error ? errorId : undefined]
      .filter(Boolean)
      .join(' ') || undefined;
  const context = useMemo(
    () => ({
      insideField: true,
      required: Boolean(required),
      invalid: Boolean(error),
      describedBy,
    }),
    [required, error, describedBy],
  );

  return (
    <BaseField.Root className={control.stack} invalid={Boolean(error)}>
      <FieldContext.Provider value={context}>{children}</FieldContext.Provider>
      {description ? (
        <BaseField.Description id={descriptionId} className={styles.description}>
          {description}
        </BaseField.Description>
      ) : null}
      {error ? (
        <BaseField.Error id={errorId} className={styles.error} match>
          {error}
        </BaseField.Error>
      ) : null}
    </BaseField.Root>
  );
}
