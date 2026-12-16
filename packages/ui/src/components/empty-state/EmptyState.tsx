import type { ReactNode } from 'react';
import { cx } from '../shared/cx';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  icon?: ReactNode | undefined;
  title: string;
  description?: string | undefined;
  action?: ReactNode | undefined;
  secondaryAction?: ReactNode | undefined;
  compact?: boolean | undefined;
  headingLevel?: 2 | 3 | 4 | undefined;
}

/** Structured empty-view placeholder with clear next-step actions for tables, lists, and panels. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  compact = false,
  headingLevel = 3,
}: EmptyStateProps) {
  const Heading = `h${headingLevel}` as const;

  return (
    <div className={cx(styles.root, compact && styles.compact)}>
      {icon !== undefined ? (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <div className={styles.copy}>
        <Heading className={styles.title}>{title}</Heading>
        {description !== undefined ? <p className={styles.description}>{description}</p> : null}
      </div>
      {action !== undefined || secondaryAction !== undefined ? (
        <div className={styles.actions}>
          {action}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  );
}
