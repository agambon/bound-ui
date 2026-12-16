import { Card } from '@boundui/ui';
import styles from './patterns.module.css';

export interface ChartDatum {
  readonly label: string;
  readonly value: number;
  readonly formatted: string;
  readonly seriesIndex?: 1 | 2 | 3 | 4 | 5 | 6;
}

/**
 * Canonical CSS variable map for Recharts, Chart.js, Visx, or custom SVG charts.
 * Every `--bound-chart-1..6` token is verified >= 3:1 (4.5:1 in high contrast) across all 4 themes.
 */
export const GOVERNED_CHART_TOKENS = [
  'var(--bound-chart-1)',
  'var(--bound-chart-2)',
  'var(--bound-chart-3)',
  'var(--bound-chart-4)',
  'var(--bound-chart-5)',
  'var(--bound-chart-6)',
] as const;

export interface GovernedChartPatternProps {
  readonly title: string;
  readonly caption: string;
  readonly data: readonly ChartDatum[];
}

/**
 * Thin governed bar-chart recipe using zero-baseline bars, direct value labels, tabular figures,
 * and `--bound-chart-1..6` tokens. Swap the `<svg>` body for Recharts (`<Bar fill={GOVERNED_CHART_TOKENS[0]} />`)
 * while keeping the exact same token palette and accessible figure caption.
 */
export function GovernedChartPattern({ title, caption, data }: GovernedChartPatternProps) {
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <Card surface="elevated" padding="md">
      <figure className={styles.stack} aria-label={title}>
        <figcaption className={styles.hint}>
          <strong>{title}</strong>
          {' · '}
          {caption}
        </figcaption>
        <svg viewBox="0 0 420 180" role="img" aria-label={`${title}: ${caption}`}>
          {data.map((item, idx) => {
            const slotWidth = 400 / Math.max(1, data.length);
            const barWidth = Math.min(48, slotWidth * 0.56);
            const x = 10 + idx * slotWidth + (slotWidth - barWidth) / 2;
            const barHeight = Math.round((item.value / maxVal) * 116);
            const y = 144 - barHeight;
            const token = GOVERNED_CHART_TOKENS[((item.seriesIndex ?? idx + 1) - 1) % 6];
            return (
              <g key={item.label}>
                <rect x={x} y={y} width={barWidth} height={barHeight} rx={4} fill={token} />
                <text
                  x={x + barWidth / 2}
                  y={y - 6}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--bound-text-primary)"
                >
                  {item.formatted}
                </text>
                <text
                  x={x + barWidth / 2}
                  y={166}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--bound-text-secondary)"
                >
                  {item.label}
                </text>
              </g>
            );
          })}
          <line
            x1="10"
            y1="145"
            x2="410"
            y2="145"
            stroke="var(--bound-border-default)"
            strokeWidth="1"
          />
        </svg>
      </figure>
    </Card>
  );
}
