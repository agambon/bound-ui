import type { CSSProperties } from 'react';
import styles from './WorkbenchPrimitives.module.css';

/**
 * Live color chip; the color travels through a non-token custom property. Pass `var(--bound-...)`
 * for the current theme, so static HTML paints the visitor's theme before hydration. Pass a hex
 * only where one chip must show a specific theme regardless of the active one.
 */
export function Swatch({ color, size = 'md' }: { color: string | undefined; size?: 'md' | 'lg' }) {
  if (!color) return <span className={styles.swatchEmpty} aria-hidden="true" />;
  return (
    <span
      className={size === 'lg' ? styles.swatchLarge : styles.swatch}
      style={{ '--swatch-bg': color } as CSSProperties}
      aria-hidden="true"
    />
  );
}
