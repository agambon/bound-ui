import type { ReactNode } from 'react';
import type { StatusTone } from '@bound/contracts/literals';
import { cx } from '../shared/cx';
import tone from '../../styles/tone.module.css';
import styles from './Alert.module.css';

export interface AlertProps {
  title: string;
  tone?: StatusTone | undefined;
  children?: ReactNode | undefined;
}

// Only interruptive tones use the assertive alert role; the rest announce politely.
const ASSERTIVE_TONES: ReadonlySet<StatusTone> = new Set(['danger', 'warning']);

export function Alert({ title, tone: toneName = 'neutral', children }: AlertProps) {
  return (
    <div
      role={ASSERTIVE_TONES.has(toneName) ? 'alert' : 'status'}
      className={cx(styles.alert, tone[toneName])}
    >
      <p className={styles.title}>{title}</p>
      {children ? <div className={styles.body}>{children}</div> : null}
    </div>
  );
}
