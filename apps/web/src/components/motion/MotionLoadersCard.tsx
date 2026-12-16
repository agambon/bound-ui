import { Badge, Button, Card, Progress, Skeleton, Spinner } from '@boundui/ui';
import type { XraySpecimen } from './motion-presets';
import { MotionXrayBanner } from './MotionXrayBanner';
import styles from './MotionComponentBench.module.css';

export interface MotionLoadersCardProps {
  readonly isActive: boolean;
  readonly onSelect: () => void;
  readonly xray: boolean;
  readonly specimen: XraySpecimen;
}

export function MotionLoadersCard({ isActive, onSelect, xray, specimen }: MotionLoadersCardProps) {
  return (
    <Card padding="lg" surface="canvas">
      <div className={styles.cardBody}>
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle}>4. Loaders &amp; ambient</h2>
          {isActive ? (
            <Badge tone="info">Live with sliders</Badge>
          ) : (
            <Button variant="secondary" size="sm" onClick={onSelect}>
              Edit loaders
            </Button>
          )}
        </div>
        <p className={styles.cardSubtitle}>
          Spinners rotate continuously while skeletons and indeterminate progress bars pulse gently.
          Switch Motion to Reduced or None above to preview how they calm down.
        </p>
        {xray ? <MotionXrayBanner specimen={specimen} /> : null}

        <div className={styles.previewWell} data-nosnippet="">
          <span className={styles.previewLabel}>Interactive preview</span>
          <div className={styles.loaderRow}>
            <Spinner size="sm" label="Small loader" />
            <Spinner size="md" label="Medium loader" />
            <Spinner size="lg" label="Large loader" />
          </div>

          <div className={styles.skeletonCard}>
            <Skeleton shape="circle" size="md" label="Loading sample avatar" />
            <div className={styles.skeletonLines}>
              <Skeleton shape="text" size="md" lines={2} width="full" />
            </div>
          </div>

          <Progress label="Sample progress bar" value={null} />
        </div>
      </div>
    </Card>
  );
}
