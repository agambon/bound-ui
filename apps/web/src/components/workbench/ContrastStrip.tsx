import type { CSSProperties, MouseEvent } from 'react';
import type { ThemeMode } from '@boundui/tokens';
import { findToken } from '../../lib/tokens';
import styles from './WorkbenchPrimitives.module.css';

const STRIP: readonly { readonly name: string; readonly label: string }[] = [
  { name: '--bound-surface-canvas', label: 'Canvas' },
  { name: '--bound-surface-subtle', label: 'Subtle' },
  { name: '--bound-text-primary', label: 'Text' },
  { name: '--bound-text-muted', label: 'Muted' },
  { name: '--bound-border-default', label: 'Border' },
  { name: '--bound-action-primary-bg', label: 'Accent' },
  { name: '--bound-status-success-fg', label: 'Success' },
  { name: '--bound-status-warning-fg', label: 'Warning' },
  { name: '--bound-status-danger-fg', label: 'Danger' },
  { name: '--bound-status-info-fg', label: 'Info' },
];

interface ContrastStripProps {
  theme: ThemeMode;
  selected?: string | undefined;
  onSelect: (name: string) => void;
}

/**
 * Each tile is a real deep link to `/tokens/?token=...`, so it works before hydration and in a new tab;
 * plain clicks open the token inspector in place. Labels sit on a canvas chip so mid-tone fills
 * such as Border stay readable across every theme.
 */
export function ContrastStrip({ theme, selected, onSelect }: ContrastStripProps) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>, name: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return;
    event.preventDefault();
    onSelect(name);
  };

  return (
    <section className={styles.stripSection} aria-labelledby="contrast-strip-heading">
      <div className={styles.stripHead}>
        <h2 id="contrast-strip-heading" className={styles.stripTitle}>
          Core palette
        </h2>
        <p className={styles.stripLegend}>
          Ten semantic color roles in the active theme. Select a swatch to inspect OKLCH values and
          contrast pairs.
        </p>
      </div>
      <ul className={styles.strip}>
        {STRIP.map(({ name, label }) => {
          const hex = findToken(name)?.hexPreview?.[theme];
          // The token variable paints the visitor's theme from static HTML, before hydration.
          const tileStyle = { '--swatch-bg': `var(${name})` } as CSSProperties;
          return (
            <li key={name}>
              <a
                className={styles.tile}
                href={`/tokens/?token=${encodeURIComponent(name)}`}
                aria-current={selected === name ? 'true' : undefined}
                style={tileStyle}
                onClick={(event) => onClick(event, name)}
              >
                <span className={styles.tileChip}>
                  <span className={styles.tileLabel}>{label}</span>
                  {hex ? (
                    <span className={styles.tileHex} data-theme-value="">
                      {hex}
                    </span>
                  ) : null}
                  <span className="visually-hidden">, {name}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
