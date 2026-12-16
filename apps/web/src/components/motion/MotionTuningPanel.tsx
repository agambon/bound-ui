import { useMemo, type RefObject } from 'react';
import { Alert, Badge, Button, Card, Link, Slider, ToggleGroup } from '@boundui/ui';
import { MAX_SETTLING_MS, type SpringParams, type SpringSolution } from '@boundui/tokens/motion';
import { Icon } from '../Icon';
import { PLOT_BOTTOM, PLOT_LEFT, PLOT_RIGHT, PLOT_TOP, buildCurveGeometry } from './SpringCurveViz';
import type { StudioGuardrailReport } from './motion-guardrails';
import {
  AMBIENT_RANGE,
  BASE_RANGE,
  DAMPING_RANGE,
  DISTANCE_MD_RANGE,
  DISTANCE_SM_RANGE,
  FAST_RANGE,
  MASS_RANGE,
  SLOW_RANGE,
  SPINNER_RANGE,
  STAGGER_RANGE,
  STIFFNESS_RANGE,
  modifiedTiers,
  type MotionEditTier,
  type MotionStudioConfig,
  type SpringTier,
} from './motion-presets';
import styles from './MotionWorkbench.module.css';

const TIER_OPTIONS = [
  { value: 'overlays', label: 'Overlays' },
  { value: 'controls', label: 'Controls' },
  { value: 'panels', label: 'Panels' },
  { value: 'loaders', label: 'Loaders' },
] as const;

const TIER_HELP: Readonly<Record<MotionEditTier, string>> = {
  overlays: '1. Overlays & notifications: Dialog, AlertDialog, Toast, and list slide-ins.',
  controls: '2. Controls & switches: Tabs indicator, Switch, Popover, and disclosure icons.',
  panels: '3. Panels & lists: Hover/exit, Accordion height, Drawer slide, stagger, and lift.',
  loaders: '4. Loaders & ambient: Spinner rotation, Skeleton pulse, and indeterminate bar.',
};

const TIER_LABEL: Readonly<Record<MotionEditTier, string>> = {
  overlays: 'Overlays',
  controls: 'Controls',
  panels: 'Panels',
  loaders: 'Loaders',
};

function isEditTier(value: string): value is MotionEditTier {
  return value === 'overlays' || value === 'controls' || value === 'panels' || value === 'loaders';
}

const MINI_VIEW_BOX = `${PLOT_LEFT - 8} ${PLOT_TOP - 6} ${PLOT_RIGHT - PLOT_LEFT + 14} ${PLOT_BOTTOM - PLOT_TOP + 14}`;

function SpringMiniPreview({
  solution,
  dampingFailed,
}: {
  readonly solution: SpringSolution;
  readonly dampingFailed: boolean;
}) {
  const geometry = useMemo(() => buildCurveGeometry(solution), [solution]);
  const settleLabel = solution.capped ? `> ${MAX_SETTLING_MS}ms` : `${solution.settlingMs}ms`;

  return (
    <div className={styles.miniCurveBox}>
      <svg className={styles.miniSvg} viewBox={MINI_VIEW_BOX} aria-hidden="true" focusable="false">
        <line
          x1={PLOT_LEFT}
          y1={PLOT_BOTTOM}
          x2={PLOT_RIGHT}
          y2={PLOT_BOTTOM}
          className={styles.miniGrid}
        />
        <line
          x1={PLOT_LEFT}
          y1={geometry.targetY}
          x2={PLOT_RIGHT}
          y2={geometry.targetY}
          className={styles.miniTarget}
        />
        {geometry.overshootPath ? (
          <path
            d={geometry.overshootPath}
            className={dampingFailed ? styles.miniOvershootDanger : styles.miniOvershoot}
          />
        ) : null}
        <path d={geometry.bezierPath} className={styles.miniBezier} />
        <path
          d={geometry.springPath}
          className={dampingFailed ? styles.miniSpringDanger : styles.miniSpring}
        />
      </svg>
      <dl className={styles.miniMetrics} aria-label="Active spring summary">
        <div className={styles.miniMetric}>
          <dt>Settle</dt>
          <dd>{settleLabel}</dd>
        </div>
        <div className={styles.miniMetric}>
          <dt>Ratio (zeta)</dt>
          <dd>{solution.dampingRatio.toFixed(2)}</dd>
        </div>
        <div className={styles.miniMetric}>
          <dt>Bounce</dt>
          <dd>{`${solution.overshootPercent.toFixed(1)}%`}</dd>
        </div>
      </dl>
    </div>
  );
}

export interface MotionTuningPanelProps {
  readonly headingRef?: RefObject<HTMLHeadingElement | null> | undefined;
  readonly activeTier: MotionEditTier;
  readonly onSelectTier: (tier: MotionEditTier) => void;
  readonly config: MotionStudioConfig;
  readonly report: StudioGuardrailReport;
  readonly onUpdateSpring: (tier: SpringTier, patch: Partial<SpringParams>) => void;
  readonly onUpdateConfig: (patch: Partial<MotionStudioConfig>) => void;
  readonly onRemediate: () => void;
  readonly onResetDefaults: () => void;
}

export function MotionTuningPanel({
  headingRef,
  activeTier,
  onSelectTier,
  config,
  report,
  onUpdateSpring,
  onUpdateConfig,
  onRemediate,
  onResetDefaults,
}: MotionTuningPanelProps) {
  const springTier: SpringTier | null =
    activeTier === 'overlays' || activeTier === 'controls' ? activeTier : null;
  const activeSpring = springTier ? config[springTier] : null;
  const activeSolution =
    springTier === 'controls' ? report.controlsSolution : report.overlaysSolution;
  const activeDampingFailed =
    springTier === 'controls' ? report.controlsDampingFailed : report.overlaysDampingFailed;

  const changed = modifiedTiers(config);
  const totalCount = report.checks.length;
  const passingCount = report.checks.filter((check) => check.passed).length;
  const failingCount = totalCount - passingCount;

  const statusNote =
    changed.length > 0
      ? `Edited: ${changed.map((tier) => TIER_LABEL[tier]).join(', ')}`
      : 'All groups at defaults';

  return (
    <Card padding="md" surface="canvas">
      <div className={styles.panelBody}>
        <div className={styles.panelHead}>
          <h2 ref={headingRef} tabIndex={-1} className={styles.panelTitle}>
            Motion tuning
          </h2>
          <Badge tone={report.passed ? 'success' : 'danger'}>
            {report.passed
              ? `${passingCount}/${totalCount} proofs pass`
              : `${failingCount} of ${totalCount} failing`}
          </Badge>
        </div>

        <div className={styles.targetField}>
          <span className={styles.fieldLabel} aria-hidden="true">
            Editing
          </span>
          <ToggleGroup
            label="Editing motion group"
            size="sm"
            options={TIER_OPTIONS}
            value={activeTier}
            onValueChange={(next) => isEditTier(next) && onSelectTier(next)}
          />
          <p className={styles.presetDesc}>{TIER_HELP[activeTier]}</p>
        </div>

        {springTier && activeSpring ? (
          <>
            <div className={styles.sliders}>
              <Slider
                label="Stiffness (speed)"
                min={STIFFNESS_RANGE.min}
                max={STIFFNESS_RANGE.max}
                step={STIFFNESS_RANGE.step}
                value={activeSpring.stiffness}
                onValueChange={(stiffness) => onUpdateSpring(springTier, { stiffness })}
                formatValue={(v) => `${Math.round(v)}`}
              />
              <Slider
                label="Damping (braking)"
                min={DAMPING_RANGE.min}
                max={DAMPING_RANGE.max}
                step={DAMPING_RANGE.step}
                value={activeSpring.damping}
                onValueChange={(damping) => onUpdateSpring(springTier, { damping })}
                formatValue={(v) => `${Math.round(v)}`}
              />
              <Slider
                label="Mass (weight)"
                min={MASS_RANGE.min}
                max={MASS_RANGE.max}
                step={MASS_RANGE.step}
                value={activeSpring.mass}
                onValueChange={(mass) =>
                  onUpdateSpring(springTier, { mass: Number(mass.toFixed(1)) })
                }
                formatValue={(v) => `${v.toFixed(1)} kg`}
              />
            </div>
            <SpringMiniPreview solution={activeSolution} dampingFailed={activeDampingFailed} />
          </>
        ) : null}

        {activeTier === 'panels' ? (
          <div className={styles.sliders}>
            <Slider
              label="Hover & exit (fast)"
              min={FAST_RANGE.min}
              max={FAST_RANGE.max}
              step={FAST_RANGE.step}
              value={config.fastMs}
              onValueChange={(fastMs) => onUpdateConfig({ fastMs: Math.round(fastMs) })}
              formatValue={(v) => `${Math.round(v)}ms`}
            />
            <Slider
              label="Accordion & panel (base)"
              min={BASE_RANGE.min}
              max={BASE_RANGE.max}
              step={BASE_RANGE.step}
              value={config.baseMs}
              onValueChange={(baseMs) => onUpdateConfig({ baseMs: Math.round(baseMs) })}
              formatValue={(v) => `${Math.round(v)}ms`}
            />
            <Slider
              label="Drawer slide (slow)"
              min={SLOW_RANGE.min}
              max={SLOW_RANGE.max}
              step={SLOW_RANGE.step}
              value={config.slowMs}
              onValueChange={(slowMs) => onUpdateConfig({ slowMs: Math.round(slowMs) })}
              formatValue={(v) => `${Math.round(v)}ms`}
            />
            <Slider
              label="List stagger delay"
              min={STAGGER_RANGE.min}
              max={STAGGER_RANGE.max}
              step={STAGGER_RANGE.step}
              value={config.staggerMs}
              onValueChange={(staggerMs) => onUpdateConfig({ staggerMs: Math.round(staggerMs) })}
              formatValue={(v) => `${Math.round(v)}ms`}
            />
            <Slider
              label="Overlay & list lift"
              min={DISTANCE_MD_RANGE.min}
              max={DISTANCE_MD_RANGE.max}
              step={DISTANCE_MD_RANGE.step}
              value={config.distanceMdPx}
              onValueChange={(distanceMdPx) =>
                onUpdateConfig({ distanceMdPx: Math.round(distanceMdPx) })
              }
              formatValue={(v) => `${Math.round(v)}px`}
            />
            <Slider
              label="Tooltip nudge"
              min={DISTANCE_SM_RANGE.min}
              max={DISTANCE_SM_RANGE.max}
              step={DISTANCE_SM_RANGE.step}
              value={config.distanceSmPx}
              onValueChange={(distanceSmPx) =>
                onUpdateConfig({ distanceSmPx: Math.round(distanceSmPx) })
              }
              formatValue={(v) => `${Math.round(v)}px`}
            />
          </div>
        ) : null}

        {activeTier === 'loaders' ? (
          <>
            <div className={styles.sliders}>
              <Slider
                label="Spinner cycle"
                min={SPINNER_RANGE.min}
                max={SPINNER_RANGE.max}
                step={SPINNER_RANGE.step}
                value={config.spinnerMs}
                onValueChange={(spinnerMs) => onUpdateConfig({ spinnerMs: Math.round(spinnerMs) })}
                formatValue={(v) => `${Math.round(v)}ms`}
              />
              <Slider
                label="Skeleton & progress cycle"
                min={AMBIENT_RANGE.min}
                max={AMBIENT_RANGE.max}
                step={AMBIENT_RANGE.step}
                value={config.ambientMs}
                onValueChange={(ambientMs) => onUpdateConfig({ ambientMs: Math.round(ambientMs) })}
                formatValue={(v) => `${Math.round(v)}ms`}
              />
            </div>
            <p className={styles.presetDesc}>
              In Reduced mode, Spinner automatically slows to 2000ms while Skeleton and
              indeterminate Progress stop moving. In None mode, all loaders halt.
            </p>
          </>
        ) : null}

        {report.passed ? (
          <div className={styles.guardrailCompact}>
            <span className={styles.guardrailCompactText}>
              {`${passingCount}/${totalCount} build proofs pass`}
            </span>
            <Link href="#motion-guardrails">View proofs</Link>
          </div>
        ) : (
          <Alert tone="danger" title="Out of bounds for token builds">
            <div className={styles.remediateBlock}>
              <p>
                {`${failingCount} of ${totalCount} build proofs failing. Adjust sliders or fix automatically.`}
              </p>
              <div className={styles.remediateAction} data-testid="motion-remediate-inline">
                <Button variant="primary" size="sm" onClick={onRemediate}>
                  <Icon name="wand" />
                  Fix automatically
                </Button>
              </div>
            </div>
          </Alert>
        )}

        <div className={styles.resetRow}>
          <span className={styles.resetNote}>{statusNote}</span>
          <Button variant="secondary" size="sm" onClick={onResetDefaults}>
            <Icon name="reset" />
            Reset all
          </Button>
        </div>
      </div>
    </Card>
  );
}
