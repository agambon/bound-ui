import { BoundAnchor } from '../../theme/link-context';
import styles from './Breadcrumbs.module.css';

export interface BreadcrumbItem {
  readonly label: string;
  readonly href?: string | undefined;
}

export interface BreadcrumbsProps {
  items: readonly BreadcrumbItem[];
  label?: string | undefined;
}

/**
 * Semantic hierarchy trail rendered inside a `<nav>` landmark and ordered list.
 * Only the final item carries `aria-current="page"`; ancestor links route through ThemeProvider.
 */
export function Breadcrumbs({ items, label = 'Breadcrumb' }: BreadcrumbsProps) {
  return (
    <nav aria-label={label} className={styles.nav}>
      <ol className={styles.list}>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${index}-${item.label}`} className={styles.item}>
              {isLast ? (
                <span className={styles.current} aria-current="page">
                  {item.label}
                </span>
              ) : item.href !== undefined ? (
                <BoundAnchor href={item.href} className={styles.link}>
                  {item.label}
                </BoundAnchor>
              ) : (
                <span className={styles.static}>{item.label}</span>
              )}
              {!isLast ? (
                <span className={styles.separator} aria-hidden="true">
                  /
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
