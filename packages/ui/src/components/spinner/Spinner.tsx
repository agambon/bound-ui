import type { ControlSize } from '@boundui/contracts/literals';
import a11y from '../../styles/a11y.module.css';
import { cx } from '../shared/cx';
import styles from './Spinner.module.css';

export interface SpinnerProps {
  label: string;
  labelHidden?: boolean | undefined;
  size?: ControlSize | undefined;
}

export function Spinner({ label, labelHidden = false, size = 'md' }: SpinnerProps) {
  return (
    <span role="status" className={cx(styles.spinner, styles[size])}>
      <span className={styles.ring} aria-hidden="true" />
      <span className={labelHidden ? a11y.srOnly : undefined}>{label}</span>
    </span>
  );
}
