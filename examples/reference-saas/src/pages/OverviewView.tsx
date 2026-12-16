import { Badge, Card } from '@boundui/ui';
import { MetricBanner } from '../components/local/MetricBanner';
import { RECENT_ACTIVITY, REVENUE_QUARTERS } from '../data/saas-data';
import styles from '../styles/app.module.css';

const BAR_CLASSES = [styles.bar1, styles.bar2, styles.bar3, styles.bar4] as const;

export function OverviewView() {
  const maxK = Math.max(...REVENUE_QUARTERS.map((q) => q.amountK));

  return (
    <div className={styles.stack}>
      <header className={styles.pageHeader}>
        <div className={styles.pageHeading}>
          <h1 className={styles.pageTitle}>Billing overview</h1>
          <p className={styles.pageLead}>
            Quarterly recurring revenue, settled invoices, and local governed components running on
            published @boundui/* packages.
          </p>
        </div>
      </header>

      <div className={styles.kpiGrid}>
        <MetricBanner
          label="Net ARR"
          value="$482,400"
          delta="+14.2%"
          tone="success"
          detail="38 active enterprise workspaces"
        />
        <MetricBanner
          label="Collection rate"
          value="98.6%"
          delta="30d"
          tone="info"
          detail="1 payment retry queued"
        />
        <MetricBanner
          label="Open reviews"
          value="2"
          delta="Action"
          tone="warning"
          detail="Quarterly SOC 2 sign-off"
        />
      </div>

      <div className={styles.twoCol}>
        <Card surface="elevated" padding="md">
          <div className={styles.stack}>
            <div>
              <h2 className={styles.chartTitle}>Quarterly ARR trajectory</h2>
              <p className={styles.chartCaption}>
                Zero-baseline bars rendered with --bound-chart-1 to --bound-chart-4 contrast tokens.
              </p>
            </div>
            <svg
              className={styles.chartSvg}
              viewBox="0 0 420 185"
              role="img"
              aria-label="Quarterly ARR from Q3 2025 ($310k) to Q2 2026 ($482k)"
            >
              {REVENUE_QUARTERS.map((q, idx) => {
                const slot = 400 / REVENUE_QUARTERS.length;
                const width = 46;
                const x = 10 + idx * slot + (slot - width) / 2;
                const height = Math.round((q.amountK / maxK) * 118);
                const y = 148 - height;
                return (
                  <g key={q.quarter}>
                    <rect
                      x={x}
                      y={y}
                      width={width}
                      height={height}
                      rx={4}
                      className={BAR_CLASSES[idx]}
                    />
                    <text
                      x={x + width / 2}
                      y={y - 7}
                      textAnchor="middle"
                      className={styles.valueLabel}
                    >
                      {q.label}
                    </text>
                    <text
                      x={x + width / 2}
                      y={170}
                      textAnchor="middle"
                      className={styles.axisLabel}
                    >
                      {q.quarter}
                    </text>
                  </g>
                );
              })}
              <line x1="10" y1="149" x2="410" y2="149" className={styles.baseline} />
            </svg>
            <div className={styles.legendRow} aria-hidden="true">
              <span className={styles.legendItem}>
                <span className={styles.swatch1} /> Q3 2025
              </span>
              <span className={styles.legendItem}>
                <span className={styles.swatch2} /> Q4 2025
              </span>
              <span className={styles.legendItem}>
                <span className={styles.swatch3} /> Q1 2026
              </span>
              <span className={styles.legendItem}>
                <span className={styles.swatch4} /> Q2 2026
              </span>
            </div>
          </div>
        </Card>

        <Card surface="elevated" padding="md">
          <div className={styles.stack}>
            <div>
              <h2 className={styles.chartTitle}>Recent ledger activity</h2>
              <p className={styles.chartCaption}>
                Latest billing settlements and compliance audits.
              </p>
            </div>
            <ul className={styles.activityList}>
              {RECENT_ACTIVITY.map((item) => (
                <li key={item.id} className={styles.activityRow}>
                  <div>
                    <p className={styles.activityTitle}>{item.title}</p>
                    <p className={styles.activityMeta}>{item.meta}</p>
                  </div>
                  <Badge tone={item.tone}>{item.badge}</Badge>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>
    </div>
  );
}
