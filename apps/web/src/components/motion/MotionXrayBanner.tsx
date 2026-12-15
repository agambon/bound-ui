import type { XraySpecimen } from './motion-presets';
import styles from './MotionComponentBench.module.css';

export function MotionXrayBanner({ specimen }: { readonly specimen: XraySpecimen }) {
  return (
    <div className={styles.xrayPanel} data-testid={`xray-${specimen.id}`}>
      <div className={styles.xrayHead}>
        <span>{specimen.tier}</span>
        <span>{`${specimen.tokens.length} tokens`}</span>
      </div>
      <p className={styles.xraySummary}>{specimen.summary}</p>
      <ul className={styles.xrayTokens} aria-label={`${specimen.title} motion tokens`}>
        {specimen.tokens.map((token) => (
          <li key={token} className={styles.xrayChip}>
            {token}
          </li>
        ))}
      </ul>
    </div>
  );
}
