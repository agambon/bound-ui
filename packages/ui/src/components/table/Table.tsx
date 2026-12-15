import { useId, type ReactNode } from 'react';
import { cx } from '../shared/cx';
import styles from './Table.module.css';

export interface TableProps {
  caption?: string | undefined;
  stickyHeader?: boolean | undefined;
  children: ReactNode;
}

/**
 * Semantic table shell; consumers supply thead/tbody rows (for example from @tanstack/react-table).
 * The scroll container is focusable so keyboard users can scroll a table that is wider or taller
 * than its box, including tables with no focusable cells. A focus stop needs a name: the caption
 * names a region, and a captionless table falls back to a group named "Table".
 */
export function Table({ caption, stickyHeader = false, children }: TableProps) {
  const captionId = useId();
  return (
    <div
      className={cx(styles.container, stickyHeader && styles.sticky)}
      role={caption ? 'region' : 'group'}
      aria-labelledby={caption ? captionId : undefined}
      aria-label={caption ? undefined : 'Table'}
      // A scrollable region must be reachable by keyboard to scroll it.
      tabIndex={0}
    >
      <table className={styles.table}>
        {caption ? (
          <caption id={captionId} className={styles.caption}>
            {caption}
          </caption>
        ) : null}
        {children}
      </table>
    </div>
  );
}
