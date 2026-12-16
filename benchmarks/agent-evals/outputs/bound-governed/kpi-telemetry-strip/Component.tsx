import { useEffect, useRef, useState } from 'react';
import { Alert, Badge, Button, Card, useToast } from '@bound/ui';
import styles from './Component.module.css';

type Tone = 'success' | 'warning' | 'danger' | 'info';

interface Metrics {
  uptime: number;
  latency: number;
  errorRate: number;
  workers: number;
  prev: { uptime: number; latency: number; errorRate: number; workers: number };
}

const ERROR_TARGET = 0.1;
const LATENCY_TARGET = 120;

const INITIAL: Metrics = {
  uptime: 99.98,
  latency: 142,
  errorRate: 0.14,
  workers: 48,
  prev: { uptime: 99.97, latency: 131, errorRate: 0.11, workers: 48 },
};

function TrendIcon({ direction }: { direction: 'up' | 'down' | 'flat' }) {
  const path =
    direction === 'up'
      ? 'M12 5l7 8h-5v6h-4v-6H5z'
      : direction === 'down'
        ? 'M12 19l-7-8h5V5h4v6h5z'
        : 'M5 11h14v2H5z';
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={path} fill="currentColor" />
    </svg>
  );
}

function direction(delta: number): 'up' | 'down' | 'flat' {
  if (Math.abs(delta) < 0.0001) return 'flat';
  return delta > 0 ? 'up' : 'down';
}

function signed(delta: number, digits: number, unit: string): string {
  const sign = delta > 0 ? '+' : delta < 0 ? '-' : '';
  return `${sign}${Math.abs(delta).toFixed(digits)}${unit}`;
}

function jitter(value: number, spread: number, min: number, max: number): number {
  const next = value + (Math.random() - 0.5) * 2 * spread;
  return Math.min(max, Math.max(min, next));
}

export default function Component() {
  const { toast } = useToast();
  const [metrics, setMetrics] = useState<Metrics>(INITIAL);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const refresh = () => {
    if (refreshing) return;
    setRefreshing(true);
    timer.current = setTimeout(() => {
      setMetrics((m) => {
        const next = {
          uptime: Number(jitter(m.uptime, 0.02, 99.9, 100).toFixed(2)),
          latency: Math.round(jitter(m.latency, 25, 90, 190)),
          errorRate: Number(jitter(m.errorRate, 0.06, 0.02, 0.3).toFixed(2)),
          workers: Math.round(jitter(m.workers, 4, 36, 60)),
        };
        return {
          ...next,
          prev: {
            uptime: m.uptime,
            latency: m.latency,
            errorRate: m.errorRate,
            workers: m.workers,
          },
        };
      });
      setUpdatedAt(new Date());
      setRefreshing(false);
      toast({
        id: 'metrics-refreshed',
        title: 'Metrics refreshed',
        description: 'Telemetry is up to date.',
        tone: 'success',
      });
    }, 1200);
  };

  const uptimeDelta = metrics.uptime - metrics.prev.uptime;
  const latencyDelta = metrics.latency - metrics.prev.latency;
  const errorDelta = metrics.errorRate - metrics.prev.errorRate;
  const workerDelta = metrics.workers - metrics.prev.workers;

  const errorOver = metrics.errorRate > ERROR_TARGET;

  const cards: Array<{
    id: string;
    title: string;
    value: string;
    tone: Tone;
    dir: 'up' | 'down' | 'flat';
    delta: string;
    note: string;
  }> = [
    {
      id: 'uptime',
      title: 'Uptime',
      value: `${metrics.uptime.toFixed(2)}%`,
      tone: 'success',
      dir: direction(uptimeDelta),
      delta: signed(uptimeDelta, 2, ' pts'),
      note: 'Last 30 days',
    },
    {
      id: 'latency',
      title: 'P95 Latency',
      value: `${metrics.latency}ms`,
      tone: metrics.latency > LATENCY_TARGET ? 'warning' : 'success',
      dir: direction(latencyDelta),
      delta: signed(latencyDelta, 0, 'ms'),
      note: `Target ${LATENCY_TARGET}ms`,
    },
    {
      id: 'errors',
      title: 'Error Rate',
      value: `${metrics.errorRate.toFixed(2)}%`,
      tone: errorOver ? 'danger' : 'success',
      dir: direction(errorDelta),
      delta: signed(errorDelta, 2, ' pts'),
      note: `Target ${ERROR_TARGET.toFixed(2)}%`,
    },
    {
      id: 'workers',
      title: 'Active Workers',
      value: String(metrics.workers),
      tone: 'info',
      dir: direction(workerDelta),
      delta: signed(workerDelta, 0, ''),
      note: 'Across all pools',
    },
  ];

  return (
    <section className={styles.root} aria-labelledby="system-health-heading">
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 id="system-health-heading" className={styles.title}>
            System Health
          </h2>
          <p className={styles.meta}>
            Updated{' '}
            <time dateTime={updatedAt.toISOString()}>{updatedAt.toLocaleTimeString()}</time>
          </p>
        </div>
        <div className={styles.actions}>
          <Button variant="primary" loading={refreshing} onClick={refresh}>
            {refreshing ? 'Refreshing' : 'Refresh Metrics'}
          </Button>
        </div>
      </div>

      <p className={styles.srOnly} role="status">
        {refreshing ? 'Refreshing metrics, please wait.' : ''}
      </p>

      <ul className={styles.grid} aria-busy={refreshing}>
        {cards.map((c) => (
          <li key={c.id} className={styles.item}>
            <Card title={c.title} headingLevel={3} surface="elevated">
              <div className={styles.cardBody}>
                <p className={styles.value}>{c.value}</p>
                <div className={styles.deltaRow}>
                  <Badge tone={c.tone}>
                    <span className={styles.badgeInner}>
                      <TrendIcon direction={c.dir} />
                      <span className={styles.numeric}>{c.delta}</span>
                    </span>
                  </Badge>
                  <span className={styles.note}>{c.note}</span>
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      {errorOver ? (
        <Alert tone="warning" title="Error rate is above target.">
          <span className={styles.numeric}>{metrics.errorRate.toFixed(2)}%</span> exceeds the{' '}
          <span className={styles.numeric}>{ERROR_TARGET.toFixed(2)}%</span> target. Check recent
          deploys and worker logs, then refresh to confirm recovery.
        </Alert>
      ) : null}
    </section>
  );
}
