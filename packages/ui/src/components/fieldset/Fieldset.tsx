import { useId, type ReactNode } from 'react';
import { Fieldset as BaseFieldset } from '@base-ui/react/fieldset';
import styles from './Fieldset.module.css';

export interface FieldsetProps {
  legend: string;
  description?: string | undefined;
  disabled?: boolean | undefined;
  children: ReactNode;
}

export function Fieldset({ legend, description, disabled, children }: FieldsetProps) {
  const descriptionId = useId();

  return (
    <BaseFieldset.Root
      className={styles.fieldset}
      disabled={disabled}
      aria-describedby={description ? descriptionId : undefined}
    >
      <div className={styles.header}>
        <BaseFieldset.Legend className={styles.legend}>{legend}</BaseFieldset.Legend>
        {description ? (
          <p id={descriptionId} className={styles.description}>
            {description}
          </p>
        ) : null}
      </div>
      <div className={styles.content}>{children}</div>
    </BaseFieldset.Root>
  );
}
