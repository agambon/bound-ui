import type { ReactNode } from 'react';
import type { StatusTone } from '@boundui/contracts/literals';
import { cx } from '../shared/cx';
import tone from '../../styles/tone.module.css';
import styles from './Badge.module.css';

export interface BadgeProps {
  tone?: StatusTone | undefined;
  children: ReactNode;
}

export function Badge({ tone: toneName = 'neutral', children }: BadgeProps) {
  return <span className={cx(styles.badge, tone[toneName])}>{children}</span>;
}
