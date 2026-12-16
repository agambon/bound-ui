import { Progress as BaseProgress } from '@base-ui/react/progress';
import type { ProgressTone } from '@boundui/contracts/literals';
import { cx } from '../shared/cx';
import a11y from '../../styles/a11y.module.css';
import styles from './Progress.module.css';

export interface ProgressProps {
  label: string;
  labelHidden?: boolean | undefined;
  value: number | null;
  max?: number | undefined;
  showValue?: boolean | undefined;
  tone?: ProgressTone | undefined;
}

export function Progress({
  label,
  labelHidden,
  value,
  max = 100,
  showValue = true,
  tone = 'default',
}: ProgressProps) {
  const showValueText = showValue && value !== null;
  const showHeader = !labelHidden || showValueText;

  return (
    <BaseProgress.Root className={styles.root} value={value} max={max} data-tone={tone}>
      {showHeader ? (
        <div className={styles.header}>
          <BaseProgress.Label className={labelHidden ? a11y.srOnly : styles.label}>
            {label}
          </BaseProgress.Label>
          {showValueText ? <BaseProgress.Value className={styles.value} /> : null}
        </div>
      ) : (
        <BaseProgress.Label className={a11y.srOnly}>{label}</BaseProgress.Label>
      )}
      <BaseProgress.Track className={styles.track}>
        <BaseProgress.Indicator className={cx(styles.indicator, styles[tone])} />
      </BaseProgress.Track>
    </BaseProgress.Root>
  );
}
