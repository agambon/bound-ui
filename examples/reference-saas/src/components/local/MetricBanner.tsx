import { Badge } from '@boundui/ui';
import styles from './MetricBanner.module.css';

export interface MetricBannerProps {
  readonly label: string;
  readonly value: string;
  readonly delta: string;
  readonly tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | undefined;
  readonly detail: string;
}

/** Local governed KPI banner registered via localComponentsDir + MetricBanner.contract.json. */
export function MetricBanner({ label, value, delta, tone = 'success', detail }: MetricBannerProps) {
  return (
    <section className={styles.banner} aria-label={label}>
      <div className={styles.header}>
        <p className={styles.label}>{label}</p>
        <Badge tone={tone}>{delta}</Badge>
      </div>
      <p className={styles.value}>{value}</p>
      <p className={styles.detail}>{detail}</p>
    </section>
  );
}
