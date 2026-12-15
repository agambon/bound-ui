import styles from './WorkspacePreview.module.css';

const BAR_HEIGHTS = [11, 16, 13, 21, 18, 28, 23] as const;

/** Token-styled 7-day activity sparkline inheriting brand accent and surface tokens. */
export function SeatSparkline() {
  return (
    <svg
      className={styles.microChart}
      viewBox="0 0 120 34"
      width="120"
      height="34"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className={styles.sparkArea}
        d="M2 27 C16 25, 22 21, 34 22 C46 23, 54 14, 68 16 C82 18, 92 9, 104 11 C110 12, 114 8, 117 7 L117 32 L2 32 Z"
      />
      <path
        className={styles.sparkLine}
        d="M2 27 C16 25, 22 21, 34 22 C46 23, 54 14, 68 16 C82 18, 92 9, 104 11 C110 12, 114 8, 117 7"
      />
      <circle className={styles.sparkDot} cx="117" cy="7" r="3" />
    </svg>
  );
}

/** Token-styled 7-bar review throughput chart adapting bar radius to each example brand. */
export function ApproverBars({ barRadius }: { readonly barRadius: number }) {
  return (
    <svg
      className={styles.microChart}
      viewBox="0 0 120 34"
      width="120"
      height="34"
      aria-hidden="true"
      focusable="false"
    >
      {BAR_HEIGHTS.map((height, index) => {
        const isPeak = index >= BAR_HEIGHTS.length - 2;
        const x = 4 + index * 16.5;
        const y = 32 - height;
        return (
          <rect
            key={index}
            className={isPeak ? styles.barPeak : styles.barMuted}
            x={x}
            y={y}
            width="11"
            height={height}
            rx={barRadius}
          />
        );
      })}
    </svg>
  );
}
