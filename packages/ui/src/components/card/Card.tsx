import { useId, type ReactNode } from 'react';
import type { CardPadding, CardSurface, HeadingLevel } from '@bound/contracts/literals';
import { cx } from '../shared/cx';
import styles from './Card.module.css';

export interface CardProps {
  surface?: CardSurface | undefined;
  padding?: CardPadding | undefined;
  title?: string | undefined;
  headingLevel?: HeadingLevel | undefined;
  description?: string | undefined;
  headerAction?: ReactNode | undefined;
  footer?: ReactNode | undefined;
  children: ReactNode;
}

export function Card({
  surface = 'canvas',
  padding = 'md',
  title,
  headingLevel = 3,
  description,
  headerAction,
  footer,
  children,
}: CardProps) {
  const titleId = useId();
  const hasTitle = Boolean(title);
  const hasHeaderAction =
    headerAction !== undefined && headerAction !== null && headerAction !== false;
  const hasHeader = hasTitle || Boolean(description) || hasHeaderAction;
  const hasFooter = footer !== undefined && footer !== null && footer !== false;
  const Heading: 'h2' | 'h3' | 'h4' = headingLevel === 2 ? 'h2' : headingLevel === 4 ? 'h4' : 'h3';

  const content = (
    <>
      {hasHeader ? (
        <div className={styles.header}>
          {hasTitle || description ? (
            <div className={styles.headingGroup}>
              {hasTitle ? (
                <Heading id={titleId} className={styles.title}>
                  {title}
                </Heading>
              ) : null}
              {description ? <p className={styles.description}>{description}</p> : null}
            </div>
          ) : null}
          {hasHeaderAction ? <div className={styles.headerAction}>{headerAction}</div> : null}
        </div>
      ) : null}
      <div className={styles.body}>{children}</div>
      {hasFooter ? <div className={styles.footer}>{footer}</div> : null}
    </>
  );

  const className = cx(styles.card, styles[surface], styles[padding]);

  // Only render a section landmark when a heading names it; unnamed sections create empty landmarks.
  if (hasTitle) {
    return (
      <section aria-labelledby={titleId} className={className}>
        {content}
      </section>
    );
  }

  return <div className={className}>{content}</div>;
}
