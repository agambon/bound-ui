import type { ReactNode } from 'react';
import type { StatusTone } from '@boundui/contracts/literals';
import { IconButton } from '../button/Button';
import { cx } from '../shared/cx';
import { CloseIcon, DangerIcon, InfoIcon, SuccessIcon, WarningIcon } from '../shared/icons';
import tone from '../../styles/tone.module.css';
import styles from './Alert.module.css';

export interface AlertProps {
  title: string;
  tone?: StatusTone | undefined;
  action?: ReactNode | undefined;
  onDismiss?: (() => void) | undefined;
  children?: ReactNode | undefined;
}

// Only interruptive tones use the assertive alert role; the rest announce politely.
const ASSERTIVE_TONES: ReadonlySet<StatusTone> = new Set(['danger', 'warning']);

function ToneGlyph({ toneName }: { readonly toneName: StatusTone }) {
  if (toneName === 'info') return <InfoIcon />;
  if (toneName === 'success') return <SuccessIcon />;
  if (toneName === 'warning') return <WarningIcon />;
  if (toneName === 'danger') return <DangerIcon />;
  return null;
}

export function Alert({
  title,
  tone: toneName = 'neutral',
  action,
  onDismiss,
  children,
}: AlertProps) {
  const hasAction = action !== undefined && action !== null && action !== false;

  return (
    <div
      role={ASSERTIVE_TONES.has(toneName) ? 'alert' : 'status'}
      className={cx(styles.alert, tone[toneName])}
    >
      {toneName !== 'neutral' ? (
        <span className={styles.icon} aria-hidden="true">
          <ToneGlyph toneName={toneName} />
        </span>
      ) : null}
      <div className={styles.main}>
        <div className={styles.content}>
          <p className={styles.title}>{title}</p>
          {children ? <div className={styles.body}>{children}</div> : null}
        </div>
        {hasAction ? <div className={styles.action}>{action}</div> : null}
      </div>
      {onDismiss ? (
        <span className={styles.dismiss}>
          <IconButton
            label="Dismiss"
            variant="ghost"
            size="sm"
            onClick={onDismiss}
            icon={<CloseIcon />}
          />
        </span>
      ) : null}
    </div>
  );
}
