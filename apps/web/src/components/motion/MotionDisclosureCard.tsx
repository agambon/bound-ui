import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Accordion, Badge, Button, Card, Drawer } from '@boundui/ui';
import { Icon } from '../Icon';
import type { XraySpecimen } from './motion-presets';
import { MotionXrayBanner } from './MotionXrayBanner';
import styles from './MotionComponentBench.module.css';

const CASCADE_ITEMS = [
  { id: '01', name: 'Sample row one' },
  { id: '02', name: 'Sample row two' },
  { id: '03', name: 'Sample row three' },
  { id: '04', name: 'Sample row four' },
  { id: '05', name: 'Sample row five' },
] as const;

export interface MotionDisclosureCardProps {
  readonly isActive: boolean;
  readonly onSelect: () => void;
  readonly baseMs: number;
  readonly staggerMs: number;
  readonly xray: boolean;
  readonly specimen: XraySpecimen;
}

export function MotionDisclosureCard({
  isActive,
  onSelect,
  baseMs,
  staggerMs,
  xray,
  specimen,
}: MotionDisclosureCardProps) {
  const [cascadingReset, setCascadingReset] = useState(false);
  const cascadeRaf1Ref = useRef<number | undefined>(undefined);
  const cascadeRaf2Ref = useRef<number | undefined>(undefined);

  const cancelCascadeRafs = useCallback(() => {
    if (cascadeRaf1Ref.current !== undefined) {
      cancelAnimationFrame(cascadeRaf1Ref.current);
      cascadeRaf1Ref.current = undefined;
    }
    if (cascadeRaf2Ref.current !== undefined) {
      cancelAnimationFrame(cascadeRaf2Ref.current);
      cascadeRaf2Ref.current = undefined;
    }
  }, []);

  useEffect(() => cancelCascadeRafs, [cancelCascadeRafs]);

  const replayCascade = useCallback(() => {
    cancelCascadeRafs();
    setCascadingReset(true);
    cascadeRaf1Ref.current = requestAnimationFrame(() => {
      cascadeRaf1Ref.current = undefined;
      cascadeRaf2Ref.current = requestAnimationFrame(() => {
        cascadeRaf2Ref.current = undefined;
        setCascadingReset(false);
      });
    });
  }, [cancelCascadeRafs]);

  return (
    <Card padding="lg" surface="canvas">
      <div className={styles.cardBody}>
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle}>3. Panels &amp; lists</h2>
          {isActive ? (
            <Badge tone="info">Live with sliders</Badge>
          ) : (
            <Button variant="secondary" size="sm" onClick={onSelect}>
              Edit panels
            </Button>
          )}
        </div>
        <p className={styles.cardSubtitle}>
          Accordions and edge drawers ease smoothly without bouncing past their border. Adjust their
          timing, list stagger, and travel distances in Panels.
        </p>
        {xray ? <MotionXrayBanner specimen={specimen} /> : null}

        <div className={styles.previewWell} data-nosnippet="">
          <span className={styles.previewLabel}>Interactive preview</span>
          <Accordion
            defaultValue={['one']}
            items={[
              {
                value: 'one',
                title: 'Sample section one',
                content:
                  'Panels expand smoothly along height using the base panel duration without springing past their border.',
              },
              {
                value: 'two',
                title: 'Sample section two',
                content:
                  'Toggle headers rapidly to see interrupted openings and closings stay smooth.',
              },
            ]}
          />

          <div className={styles.overlayRow}>
            <Drawer
              title="Sample drawer"
              description="Edge panel preview using the base panel curve."
              trigger="Open Drawer"
              triggerVariant="secondary"
            >
              <p className={styles.drawerCopy}>
                Edge drawers slide in along the inline axis without overshooting the viewport
                border, then return keyboard focus to the trigger when closed.
              </p>
            </Drawer>
          </div>
        </div>

        <div className={styles.subPanel}>
          <div className={styles.subHead}>
            <h3 className={styles.subTitle}>Staggered list entrance</h3>
            <Button variant="secondary" size="sm" onClick={replayCascade}>
              <Icon name="play" />
              Replay list
            </Button>
          </div>
          <ul className={styles.cascadeList}>
            {CASCADE_ITEMS.map((item, index) => {
              const rawDelayMs = index * staggerMs;
              const delayLabel =
                rawDelayMs > baseMs ? `Capped at ${baseMs}ms` : `${Math.min(rawDelayMs, baseMs)}ms`;
              return (
                <li
                  key={item.id}
                  className={styles.cascadeRow}
                  data-cascading={cascadingReset ? 'reset' : undefined}
                  style={{ '--i': index } as CSSProperties}
                >
                  <span className={styles.cascadeMeta}>
                    <span className={styles.cascadeStep}>{item.id}</span>
                    <span>{item.name}</span>
                  </span>
                  <Badge tone="neutral">{delayLabel}</Badge>
                </li>
              );
            })}
          </ul>
          <p className={styles.note}>
            Each row waits by your stagger delay, capped at your Accordion &amp; panel duration (
            {baseMs}ms) so long lists never feel sluggish.
          </p>
        </div>
      </div>
    </Card>
  );
}
