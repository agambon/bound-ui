import type { ReactNode } from 'react';
import type { LinkVariant } from '@boundui/contracts/literals';
import { BoundAnchor } from '../../theme/link-context';
import { cx } from '../shared/cx';
import { StrokeGlyph } from '../shared/icons';
import a11y from '../../styles/a11y.module.css';
import styles from './Link.module.css';

export interface LinkProps {
  href: string;
  variant?: LinkVariant | undefined;
  external?: boolean | undefined;
  ariaCurrent?: 'page' | undefined;
  children: ReactNode;
}

/** Decorative arrow and screen reader notice shared by external Link and LinkButton. */
export function ExternalCue() {
  return (
    <>
      {' '}
      <span className={styles.externalIcon} aria-hidden="true">
        <StrokeGlyph d="M5 3h8v8M13 3 3 13" />
      </span>
      <span className={a11y.srOnly}> (opens in a new tab)</span>
    </>
  );
}

/**
 * Semantic navigation link. Renders through ThemeProvider's `linkComponent` adapter for internal
 * destinations, and always uses a native anchor with safe new-tab attributes when `external` is set.
 */
export function Link({
  href,
  variant = 'inline',
  external = false,
  ariaCurrent,
  children,
}: LinkProps) {
  return (
    <BoundAnchor
      external={external}
      href={href}
      className={cx(styles.link, styles[variant])}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      aria-current={ariaCurrent}
    >
      {children}
      {external ? <ExternalCue /> : null}
    </BoundAnchor>
  );
}
