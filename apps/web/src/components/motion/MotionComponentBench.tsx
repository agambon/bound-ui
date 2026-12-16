import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertDialog,
  Badge,
  Button,
  Card,
  Dialog,
  Menu,
  Popover,
  Switch,
  Tabs,
  ThemeProvider,
  ToggleGroup,
  Tooltip,
  useToast,
} from '@boundui/ui';
import type { MotionMode } from '@boundui/tokens';
import { BOUND_MOTION_DURATIONS, type SpringSolution } from '@boundui/tokens/motion';
import { Icon } from '../Icon';
import {
  XRAY_SPECIMENS_BY_TIER,
  type MotionEditTier,
  type MotionStudioConfig,
} from './motion-presets';
import { MotionDisclosureCard } from './MotionDisclosureCard';
import { MotionLoadersCard } from './MotionLoadersCard';
import { MotionXrayBanner } from './MotionXrayBanner';
import styles from './MotionComponentBench.module.css';

const SAMPLE_SEGMENT_OPTIONS = [
  { value: 'a', label: 'Option A' },
  { value: 'b', label: 'Option B' },
  { value: 'c', label: 'Option C' },
] as const;

export interface MotionComponentBenchProps {
  readonly activeTier: MotionEditTier;
  readonly onSelectTier: (tier: MotionEditTier) => void;
  readonly config: MotionStudioConfig;
  readonly overlaysSolution: SpringSolution;
  readonly controlsSolution: SpringSolution;
  readonly playbackSpeed: number;
  readonly stageMotion: MotionMode;
  readonly xray: boolean;
}

export function MotionComponentBench({
  activeTier,
  onSelectTier,
  config,
  overlaysSolution,
  controlsSolution,
  playbackSpeed,
  stageMotion,
  xray,
}: MotionComponentBenchProps) {
  const { toast } = useToast();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const toastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [tabValue, setTabValue] = useState('one');
  const [switchChecked, setSwitchChecked] = useState(true);
  const [segmentValue, setSegmentValue] = useState('b');
  const [menuStatus, setMenuStatus] = useState('No sample menu item chosen yet.');

  // Dedicated in-stage governed toast state so AppShell's ToastProvider is never duplicated.
  const [toastPhase, setToastPhase] = useState<'idle' | 'entering' | 'open' | 'exiting'>('idle');
  const [toastCount, setToastCount] = useState(0);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const toastRaf1Ref = useRef<number | undefined>(undefined);
  const toastRaf2Ref = useRef<number | undefined>(undefined);

  // Propagate all four tuned tiers simultaneously onto the private full-mode cascade channel.
  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const scaleMs = (ms: number) => `${Math.round(ms / playbackSpeed)}ms`;

    const vars: readonly (readonly [string, string])[] = [
      ['--_bound-full-ease-spring', overlaysSolution.cssLinear],
      ['--_bound-full-duration-spring', scaleMs(overlaysSolution.settlingMs)],
      ['--_bound-full-ease-spring-snappy', controlsSolution.cssLinear],
      ['--_bound-full-duration-spring-snappy', scaleMs(controlsSolution.settlingMs)],
      ['--_bound-full-duration-fast', scaleMs(config.fastMs)],
      ['--_bound-full-duration-base', scaleMs(config.baseMs)],
      ['--_bound-full-duration-slow', scaleMs(config.slowMs)],
      ['--_bound-full-duration-crossfade', scaleMs(BOUND_MOTION_DURATIONS.crossfade.fullMs)],
      ['--_bound-full-duration-stagger', scaleMs(config.staggerMs)],
      ['--_bound-full-duration-spinner', scaleMs(config.spinnerMs)],
      ['--_bound-full-duration-ambient', scaleMs(config.ambientMs)],
      ['--_bound-full-motion-distance-sm', `${config.distanceSmPx}px`],
      ['--_bound-full-motion-distance-md', `${config.distanceMdPx}px`],
    ];

    for (const [name, value] of vars) {
      node.style.setProperty(name, value);
    }

    return () => {
      for (const [name] of vars) {
        node.style.removeProperty(name);
      }
    };
  }, [config, overlaysSolution, controlsSolution, playbackSpeed]);

  const cancelToastPending = useCallback(() => {
    if (toastTimerRef.current !== undefined) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = undefined;
    }
    if (toastRaf1Ref.current !== undefined) {
      cancelAnimationFrame(toastRaf1Ref.current);
      toastRaf1Ref.current = undefined;
    }
    if (toastRaf2Ref.current !== undefined) {
      cancelAnimationFrame(toastRaf2Ref.current);
      toastRaf2Ref.current = undefined;
    }
  }, []);

  useEffect(() => cancelToastPending, [cancelToastPending]);

  const triggerStageToast = useCallback(() => {
    cancelToastPending();
    setToastCount((n) => n + 1);
    if (stageMotion !== 'full') {
      setToastPhase('open');
      return;
    }
    setToastPhase('entering');
    toastRaf1Ref.current = requestAnimationFrame(() => {
      toastRaf1Ref.current = undefined;
      toastRaf2Ref.current = requestAnimationFrame(() => {
        toastRaf2Ref.current = undefined;
        setToastPhase('open');
      });
    });
  }, [cancelToastPending, stageMotion]);

  const dismissStageToast = useCallback(() => {
    cancelToastPending();
    // Move keyboard focus back to Trigger Toast before the in-stage toast unmounts.
    toastTriggerRef.current?.focus();
    if (stageMotion === 'none') {
      setToastPhase('idle');
      return;
    }
    setToastPhase('exiting');
    const exitMs = Math.round(config.fastMs / playbackSpeed) + 60;
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = undefined;
      setToastPhase('idle');
    }, exitMs);
  }, [cancelToastPending, config.fastMs, stageMotion, playbackSpeed]);

  const overlaySpec = XRAY_SPECIMENS_BY_TIER.overlays;
  const controlsSpec = XRAY_SPECIMENS_BY_TIER.controls;
  const panelsSpec = XRAY_SPECIMENS_BY_TIER.panels;
  const loadersSpec = XRAY_SPECIMENS_BY_TIER.loaders;

  return (
    <div
      ref={stageRef}
      className={styles.stageScope}
      data-testid="motion-stage"
      data-xray={xray ? 'true' : undefined}
    >
      <ThemeProvider motion={stageMotion}>
        <div className={styles.cards}>
          <div
            className={styles.tierCard}
            data-active-tier={activeTier === 'overlays' ? 'true' : undefined}
          >
            <Card padding="lg" surface="canvas">
              <div className={styles.cardBody}>
                <div className={styles.cardHead}>
                  <h2 className={styles.cardTitle}>1. Overlays &amp; notifications</h2>
                  {activeTier === 'overlays' ? (
                    <Badge tone="info">Live with sliders</Badge>
                  ) : (
                    <Button variant="secondary" size="sm" onClick={() => onSelectTier('overlays')}>
                      Edit overlays
                    </Button>
                  )}
                </div>
                <p className={styles.cardSubtitle}>
                  Dialogs, alerts, and notifications enter with the Overlays spring and exit faster.
                  Menus skip spring bounce so clicks feel immediate.
                </p>
                {xray ? <MotionXrayBanner specimen={overlaySpec} /> : null}

                <div className={styles.previewWell} data-nosnippet="">
                  <span className={styles.previewLabel}>Interactive preview</span>
                  <div className={styles.overlayRow}>
                    <Dialog
                      title="Sample dialog"
                      description="Preview how dialogs enter with the Overlays spring and exit cleanly."
                      trigger="Open Dialog"
                      triggerVariant="secondary"
                      footer={{
                        cancelLabel: 'Cancel',
                        primaryAction: {
                          label: 'Confirm',
                          closesDialog: true,
                          onClick: () =>
                            toast({ title: 'Sample dialog confirmed', tone: 'success' }),
                        },
                      }}
                    >
                      <p className={styles.dialogCopy}>
                        Dialogs slide along the vertical axis with a subtle settle and return
                        keyboard focus to the trigger when closed.
                      </p>
                    </Dialog>

                    <AlertDialog
                      title="Sample confirmation"
                      description="Alert dialogs focus Cancel first and share the same Overlays spring."
                      confirmLabel="Confirm"
                      cancelLabel="Cancel"
                      trigger="Open Alert Dialog"
                      triggerVariant="secondary"
                      onConfirm={() => {
                        toast({ title: 'Sample confirmation acknowledged', tone: 'info' });
                      }}
                    />

                    <Menu
                      trigger="Open Menu"
                      items={[
                        {
                          id: 'first',
                          label: 'First action',
                          onSelect: () => setMenuStatus('Selected: First action.'),
                        },
                        {
                          id: 'second',
                          label: 'Second action',
                          onSelect: () => setMenuStatus('Selected: Second action.'),
                        },
                        {
                          id: 'destructive',
                          label: 'Destructive action',
                          tone: 'danger',
                          separatorBefore: true,
                          onSelect: () => setMenuStatus('Selected: Destructive action.'),
                        },
                      ]}
                    />
                  </div>
                  <p className={styles.note} role="status">
                    {menuStatus}
                  </p>
                </div>

                <div className={styles.subPanel} data-nosnippet="">
                  <div className={styles.subHead}>
                    <h3 className={styles.subTitle}>Notification preview</h3>
                    <Button
                      ref={toastTriggerRef}
                      variant="secondary"
                      size="sm"
                      onClick={triggerStageToast}
                    >
                      <Icon name="play" />
                      Trigger Toast
                    </Button>
                  </div>
                  <div className={styles.toastSlot} role="status" aria-live="polite">
                    {toastPhase !== 'idle' ? (
                      <div className={styles.stageToast} data-state={toastPhase}>
                        <div className={styles.stageToastContent}>
                          <p
                            className={styles.stageToastTitle}
                          >{`Sample toast (#${toastCount})`}</p>
                          <p className={styles.stageToastDesc}>Entered with the Overlays spring.</p>
                        </div>
                        <Button variant="ghost" size="sm" onClick={dismissStageToast}>
                          Dismiss
                        </Button>
                      </div>
                    ) : (
                      <p className={styles.toastPlaceholder}>
                        Click Trigger Toast to preview how notifications enter with the Overlays
                        spring.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          </div>

          <div
            className={styles.tierCard}
            data-active-tier={activeTier === 'controls' ? 'true' : undefined}
          >
            <Card padding="lg" surface="canvas">
              <div className={styles.cardBody}>
                <div className={styles.cardHead}>
                  <h2 className={styles.cardTitle}>2. Controls &amp; switches</h2>
                  {activeTier === 'controls' ? (
                    <Badge tone="info">Live with sliders</Badge>
                  ) : (
                    <Button variant="secondary" size="sm" onClick={() => onSelectTier('controls')}>
                      Edit controls
                    </Button>
                  )}
                </div>
                <p className={styles.cardSubtitle}>
                  Fixed-travel switches and popovers use the faster Controls spring so everyday
                  clicks feel sharp. Variable-width tab and toggle-group indicators stay critically
                  damped (0% overshoot) so wide jumps never cross their container borders.
                </p>
                {xray ? <MotionXrayBanner specimen={controlsSpec} /> : null}

                <div className={styles.previewWell} data-nosnippet="">
                  <span className={styles.previewLabel}>Interactive preview</span>
                  <Tabs
                    value={tabValue}
                    onValueChange={setTabValue}
                    items={[
                      {
                        value: 'one',
                        label: 'Tab one',
                        content: (
                          <p className={styles.tabPanelText}>
                            Tab indicators glide between triggers on critically damped easing (0%
                            overshoot) so wide jumps never punch past the tab list edge.
                          </p>
                        ),
                      },
                      {
                        value: 'two',
                        label: 'Tab two',
                        content: (
                          <p className={styles.tabPanelText}>
                            Switch Playback to 0.25x above to inspect the indicator travel and
                            settling curve in slow motion.
                          </p>
                        ),
                      },
                      {
                        value: 'three',
                        label: 'Tab three',
                        content: (
                          <p className={styles.tabPanelText}>
                            In Reduced or None motion mode, the active indicator jumps straight to
                            the selected tab.
                          </p>
                        ),
                      },
                    ]}
                  />

                  <div className={styles.controlRow}>
                    <Switch
                      label="Sample switch"
                      checked={switchChecked}
                      onCheckedChange={setSwitchChecked}
                    />
                    <ToggleGroup
                      label="Sample options"
                      options={SAMPLE_SEGMENT_OPTIONS}
                      value={segmentValue}
                      onValueChange={setSegmentValue}
                    />
                    <Popover trigger="Sample popover" title="Popover preview">
                      <p className={styles.popoverCopy}>
                        Popovers open with the faster Controls spring so short interactions feel
                        crisp.
                      </p>
                    </Popover>
                    <Tooltip content="Tooltip enters with a small nudge and fades out quickly.">
                      <Button variant="secondary">Hover or focus</Button>
                    </Tooltip>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          <div
            className={styles.tierCard}
            data-active-tier={activeTier === 'panels' ? 'true' : undefined}
          >
            <MotionDisclosureCard
              isActive={activeTier === 'panels'}
              onSelect={() => onSelectTier('panels')}
              baseMs={config.baseMs}
              staggerMs={config.staggerMs}
              xray={xray}
              specimen={panelsSpec}
            />
          </div>

          <div
            className={styles.tierCard}
            data-active-tier={activeTier === 'loaders' ? 'true' : undefined}
          >
            <MotionLoadersCard
              isActive={activeTier === 'loaders'}
              onSelect={() => onSelectTier('loaders')}
              xray={xray}
              specimen={loadersSpec}
            />
          </div>
        </div>
      </ThemeProvider>
    </div>
  );
}
