import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Link, Select, ToggleGroup, useToast } from '@boundui/ui';
import { isMotionMode, useResolvedMotion } from '@boundui/ui/theme';
import {
  DEFAULT_MOTION_BOUNDS,
  FULL_AMBIENT_MIN_MS,
  FULL_SPINNER_MIN_MS,
  type SpringParams,
} from '@boundui/tokens/motion';
import { useCopyToClipboard } from '../../lib/clipboard';
import { MOTION_OPTIONS, useSiteSyncedState } from '../../lib/stage-controls';
import { trackEvent } from '../../lib/track-event';
import { Icon } from '../Icon';
import { MotionComponentBench } from './MotionComponentBench';
import { MotionExportDialog } from './MotionExportDialog';
import { MotionTuningPanel } from './MotionTuningPanel';
import { SpringCurveViz } from './SpringCurveViz';
import { evaluateStudioGuardrails, remediateMotionConfig } from './motion-guardrails';
import {
  DEFAULT_MOTION_CONFIG,
  MOTION_FEEL_PROFILES,
  PLAYBACK_SPEEDS,
  buildMotionConfigSearch,
  matchingFeelProfileId,
  readMotionConfigFromSearch,
  type FeelProfileId,
  type MotionEditTier,
  type MotionStudioConfig,
  type PlaybackSpeedValue,
  type SpringTier,
} from './motion-presets';
import styles from './MotionWorkbench.module.css';

const PLAYBACK_OPTIONS = PLAYBACK_SPEEDS.map((entry) => ({
  value: entry.value,
  label: entry.label,
}));

const PROFILE_OPTIONS = MOTION_FEEL_PROFILES.map((profile) => ({
  value: profile.id,
  label: profile.label,
}));

const CURVE_TIER_OPTIONS = [
  { value: 'overlays', label: 'Overlays' },
  { value: 'controls', label: 'Controls' },
] as const;

function isPlaybackValue(value: string): value is PlaybackSpeedValue {
  return PLAYBACK_SPEEDS.some((entry) => entry.value === value);
}

function isFeelProfileId(value: string): value is FeelProfileId {
  return MOTION_FEEL_PROFILES.some((profile) => profile.id === value);
}

export function MotionWorkbench() {
  const { toast } = useToast();
  const copyToClipboard = useCopyToClipboard();
  const siteMotion = useResolvedMotion();
  const tuningHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const guardrailsHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const [activeTier, setActiveTier] = useState<MotionEditTier>('overlays');
  const [lastSpringTier, setLastSpringTier] = useState<SpringTier>('overlays');
  const [config, setConfig] = useState<MotionStudioConfig>(DEFAULT_MOTION_CONFIG);
  const [playback, setPlayback] = useState<PlaybackSpeedValue>('1');
  const [stageMotion, setStageMotion] = useSiteSyncedState(siteMotion);
  const [xray, setXray] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Hydrate shareable query params cleanly after mount.
  useEffect(() => {
    const parsed = readMotionConfigFromSearch(window.location.search);
    if (parsed) setConfig(parsed);
  }, []);

  const playbackMultiplier =
    PLAYBACK_SPEEDS.find((entry) => entry.value === playback)?.multiplier ?? 1;

  const report = useMemo(() => evaluateStudioGuardrails(config), [config]);

  const handleSelectTier = (next: MotionEditTier) => {
    setActiveTier(next);
    if (next === 'overlays' || next === 'controls') {
      setLastSpringTier(next);
    }
  };

  const handleSelectProfile = (profileId: FeelProfileId) => {
    const found = MOTION_FEEL_PROFILES.find((profile) => profile.id === profileId);
    if (!found) return;
    setConfig(found.config);
  };

  const handleUpdateSpring = (tier: SpringTier, patch: Partial<SpringParams>) => {
    setConfig((curr) => ({
      ...curr,
      [tier]: { ...curr[tier], ...patch },
    }));
  };

  const handleUpdateConfig = (patch: Partial<MotionStudioConfig>) => {
    setConfig((curr) => ({ ...curr, ...patch }));
  };

  const resetToSystem = () => {
    setConfig(DEFAULT_MOTION_CONFIG);
    setPlayback('1');
    setStageMotion(siteMotion);
    toast({ title: 'Reset all motion settings to defaults', tone: 'info' });
  };

  const handleRemediate = (source: 'inline' | 'guardrails') => {
    const fixed = remediateMotionConfig(config);
    setConfig(fixed.config);
    trackEvent('motion_remediate');
    if (fixed.report.passed) {
      toast({
        title: 'Adjusted to pass guardrails',
        description: `Overlays ${fixed.report.overlaysSolution.settlingMs}ms, Controls ${fixed.report.controlsSolution.settlingMs}ms, stagger ${fixed.config.staggerMs}ms.`,
        tone: 'success',
      });
    } else {
      toast({
        title: 'Could not reach full compliance automatically',
        description: 'Review the failing check below and adjust the sliders.',
        tone: 'warning',
      });
    }
    requestAnimationFrame(() => {
      if (source === 'inline') {
        tuningHeadingRef.current?.focus({ preventScroll: true });
      } else {
        guardrailsHeadingRef.current?.focus();
      }
    });
  };

  const copyShareLink = () => {
    const search = buildMotionConfigSearch(config);
    const shareUrl = `${window.location.origin}${window.location.pathname}${search}`;
    window.history.replaceState(window.history.state, '', search);
    trackEvent('motion_copy_link');
    void copyToClipboard(shareUrl, {
      successTitle: 'Copied shareable motion link',
      errorTitle: 'Copy failed',
      errorDescription: 'The URL has been updated in your address bar for manual copying.',
    });
  };

  const onStageMotionChange = (value: string) => {
    if (isMotionMode(value)) {
      setStageMotion(value);
    }
  };

  const activeProfileId = matchingFeelProfileId(config);
  const activeProfile = MOTION_FEEL_PROFILES.find((profile) => profile.id === activeProfileId);

  const plottedTarget = lastSpringTier === 'controls' ? 'spring-snappy' : 'spring';
  const plottedSolution =
    lastSpringTier === 'controls' ? report.controlsSolution : report.overlaysSolution;
  const plottedDampingFailed =
    lastSpringTier === 'controls' ? report.controlsDampingFailed : report.overlaysDampingFailed;

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.pageIntro}>
          <h1 className={styles.title}>Motion Choreography</h1>
          <p className={styles.lead}>
            Pick a whole-system preset or tune all four motion tiers live on real components.
            Springs compile into native CSS <code>linear()</code> curves, and every change verifies
            against build-time guardrails.{' '}
            <Link href="/create/">Combine with colors and type in Create</Link> or{' '}
            <Link href="/docs/#motion">read the motion rules</Link>.
          </p>
        </div>
        <div className={styles.headActions}>
          <Button variant="secondary" onClick={copyShareLink}>
            <Icon name="link" />
            Copy Link
          </Button>
          <span data-testid="motion-export">
            <Button variant="primary" onClick={() => setExportOpen(true)}>
              <Icon name="download" />
              Export Tokens
            </Button>
          </span>
        </div>
      </header>

      <div className={styles.toolbar} role="region" aria-label="Whole-system motion controls">
        <div className={styles.toolbarRow}>
          <div className={styles.toolbarGroup}>
            <div className={styles.toolbarItem}>
              <span className={styles.toolbarLabel} aria-hidden="true">
                System preset
              </span>
              <div className={styles.presetSelectWrap}>
                <Select
                  label="System preset"
                  labelHidden
                  options={PROFILE_OPTIONS}
                  value={activeProfileId === 'custom' ? null : activeProfileId}
                  placeholder="Custom tuning"
                  onValueChange={(value) => isFeelProfileId(value) && handleSelectProfile(value)}
                />
              </div>
            </div>
            <div className={styles.toolbarItem}>
              <span className={styles.toolbarLabel} aria-hidden="true">
                Playback
              </span>
              <ToggleGroup
                label="Playback speed"
                size="sm"
                options={PLAYBACK_OPTIONS}
                value={playback}
                onValueChange={(next) => isPlaybackValue(next) && setPlayback(next)}
              />
            </div>
            <div className={styles.toolbarItem}>
              <span className={styles.toolbarLabel} aria-hidden="true">
                Motion
              </span>
              <ToggleGroup
                label="Stage motion mode"
                size="sm"
                options={MOTION_OPTIONS}
                value={stageMotion}
                onValueChange={onStageMotionChange}
              />
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            ariaPressed={xray}
            onClick={() => setXray((active) => !active)}
          >
            <Icon name="xray" />
            Show tokens
          </Button>
        </div>
        <p className={styles.toolbarSummary}>
          {activeProfile
            ? activeProfile.description
            : 'Custom tuning across groups. Your edits stay saved as you switch tabs below.'}
        </p>
      </div>

      <div className={styles.layout}>
        <div className={styles.labColumn}>
          <MotionTuningPanel
            headingRef={tuningHeadingRef}
            activeTier={activeTier}
            onSelectTier={handleSelectTier}
            config={config}
            report={report}
            onUpdateSpring={handleUpdateSpring}
            onUpdateConfig={handleUpdateConfig}
            onRemediate={() => handleRemediate('inline')}
            onResetDefaults={resetToSystem}
          />
        </div>

        <div className={styles.benchColumn}>
          <MotionComponentBench
            activeTier={activeTier}
            onSelectTier={handleSelectTier}
            config={config}
            overlaysSolution={report.overlaysSolution}
            controlsSolution={report.controlsSolution}
            playbackSpeed={playbackMultiplier}
            stageMotion={stageMotion}
            xray={xray}
          />
        </div>
      </div>

      <section className={styles.deepDeck} aria-label="Curve comparison and build guardrails">
        <Card padding="lg" surface="canvas">
          <div className={styles.panelBody}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Curve, race tracks, and reversal</h2>
              <ToggleGroup
                label="Plotted spring tier"
                size="sm"
                options={CURVE_TIER_OPTIONS}
                value={lastSpringTier}
                onValueChange={(value) => {
                  if (value === 'overlays' || value === 'controls') setLastSpringTier(value);
                }}
              />
            </div>
            <SpringCurveViz
              target={plottedTarget}
              solution={plottedSolution}
              playbackSpeed={playbackMultiplier}
              stageMotion={stageMotion}
              dampingFailed={plottedDampingFailed}
            />
          </div>
        </Card>

        <Card padding="lg" surface="canvas">
          <div id="motion-guardrails" className={styles.panelBody} data-testid="motion-guardrails">
            <div className={styles.panelHead}>
              <h2 ref={guardrailsHeadingRef} tabIndex={-1} className={styles.panelTitle}>
                Motion guardrails
              </h2>
              <Badge tone={report.passed ? 'success' : 'danger'}>
                {report.passed ? 'All checks pass' : 'Check failed'}
              </Badge>
            </div>

            <ul className={styles.guardrailList} aria-label="Live motion guardrails">
              {report.checks.map((check) => (
                <li key={check.id} className={styles.guardrailRow}>
                  <div className={styles.guardrailInfo}>
                    <span className={styles.guardrailName}>{check.label}</span>
                    <span className={styles.guardrailDetail}>{check.detail}</span>
                  </div>
                  <Badge tone={check.passed ? 'success' : 'danger'}>
                    {check.passed ? 'Pass' : 'Fail'}
                  </Badge>
                </li>
              ))}
            </ul>

            {!report.passed ? (
              <Alert tone="danger" title="Out of bounds for token builds">
                <div className={styles.remediateBlock}>
                  <p>
                    {`Token builds halt when interactive durations exceed ${DEFAULT_MOTION_BOUNDS.maxSettlingMs}ms, spinner drops below ${FULL_SPINNER_MIN_MS}ms or ambient below ${FULL_AMBIENT_MIN_MS}ms, spring damping falls below ${DEFAULT_MOTION_BOUNDS.minDampingRatio.toFixed(2)}, duration tiers lose ordering, stagger exceeds ${DEFAULT_MOTION_BOUNDS.maxStaggerMs}ms or a 5-item cascade exceeds ${DEFAULT_MOTION_BOUNDS.maxCascadeMs}ms, or travel distances exceed ${DEFAULT_MOTION_BOUNDS.maxDistanceSmPx}px and ${DEFAULT_MOTION_BOUNDS.maxDistanceMdPx}px.`}
                  </p>
                  <div className={styles.remediateAction} data-testid="motion-remediate">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleRemediate('guardrails')}
                    >
                      <Icon name="wand" />
                      Fix automatically
                    </Button>
                  </div>
                </div>
              </Alert>
            ) : null}
          </div>
        </Card>
      </section>

      <MotionExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        config={config}
        overlaysSolution={report.overlaysSolution}
        controlsSolution={report.controlsSolution}
        report={report}
      />
    </div>
  );
}
