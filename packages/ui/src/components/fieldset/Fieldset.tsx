import { useId, type ReactNode } from 'react';
import { Fieldset as BaseFieldset } from '@base-ui/react/fieldset';
import type { FieldsetVariant } from '@boundui/contracts/literals';
import { cx } from '../shared/cx';
import styles from './Fieldset.module.css';

export interface FieldsetProps {
  legend: string;
  description?: string | undefined;
  variant?: FieldsetVariant | undefined;
  disabled?: boolean | undefined;
  children: ReactNode;
}

export function Fieldset({
  legend,
  description,
  variant = 'boxed',
  disabled,
  children,
}: FieldsetProps) {
  const descriptionId = useId();

  if (variant === 'inset') {
    return (
      <BaseFieldset.Root
        className={cx(styles.fieldset, styles.inset)}
        disabled={disabled}
        aria-describedby={description ? descriptionId : undefined}
      >
        <div className={styles.insetTop}>
          <BaseFieldset.Legend className={styles.insetLegend}>{legend}</BaseFieldset.Legend>
        </div>
        <div className={styles.insetBody}>
          {description ? (
            <p id={descriptionId} className={styles.description}>
              {description}
            </p>
          ) : null}
          <div className={styles.content}>{children}</div>
        </div>
      </BaseFieldset.Root>
    );
  }

  return (
    <BaseFieldset.Root
      className={cx(styles.fieldset, styles[variant])}
      disabled={disabled}
      aria-describedby={description ? descriptionId : undefined}
    >
      <div className={styles.header}>
        <BaseFieldset.Legend
          className={cx(styles.legend, variant === 'plain' && styles.plainLegend)}
        >
          {legend}
        </BaseFieldset.Legend>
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
