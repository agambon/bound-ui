import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Switch, ThemeProvider } from '@boundui/ui';
import type { MotionMode } from '@boundui/tokens';
import {
  BOUND_MOTION_DURATIONS,
  BOUND_MOTION_EASINGS,
  DEFAULT_MOTION_BOUNDS,
  MAX_SETTLING_MS,
  type MotionGuardrailTarget,
  type SpringSolution,
} from '@boundui/tokens/motion';
import { Icon } from '../Icon';
import styles from './SpringCurveViz.module.css';

export const PLOT_LEFT = 32;
export const PLOT_RIGHT = 344;
export const PLOT_TOP = 18;
export const PLOT_BOTTOM = 148;
const PLOT_WIDTH = PLOT_RIGHT - PLOT_LEFT;
const PLOT_HEIGHT = PLOT_BOTTOM - PLOT_TOP;

const [STD_X1, STD_Y1, STD_X2, STD_Y2] = BOUND_MOTION_EASINGS.standard.bezier;
const BASE_WINDOW_MS = DEFAULT_MOTION_BOUNDS.maxSettlingMs;
const STANDARD_REF_MS = BOUND_MOTION_DURATIONS.base.fullMs;

function fmt(n: number): string {
  return Number(n.toFixed(1)).toString();
}

function cubicCoord(u: number, p1: number, p2: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * u * p1 + 3 * inv * u * u * p2 + u * u * u;
}

export interface CurveGeometry {
  readonly springPath: string;
  readonly bezierPath: string;
  readonly overshootPath: string;
  readonly targetY: number;
  readonly yMax: number;
  readonly windowMs: number;
  readonly settleX: number;
  readonly settleY: number;
  readonly ceilingX: number | null;
  readonly midTickX: number | null;
  readonly toXMs: (ms: number) => number;
  readonly toY: (val: number) => number;
}

export function buildCurveGeometry(solution: SpringSolution): CurveGeometry {
  const steps = 150;
  const settleMs = Math.max(solution.settlingMs, 10);
  // Fixed 0..600ms time axis keeps the curve completely smooth when settlingMs steps across the
  // 1% threshold and makes fast vs slow stiffness changes visually obvious; widens only past 600ms.
  const windowMs = Math.min(Math.max(BASE_WINDOW_MS, settleMs), MAX_SETTLING_MS);
  const samples: { readonly ms: number; readonly v: number }[] = [];
  let peak = 1;

  for (let i = 0; i <= steps; i += 1) {
    const ms = (i / steps) * windowMs;
    const v = i === 0 ? 0 : solution.sample(ms / 1000);
    if (v > peak) peak = v;
    samples.push({ ms, v });
  }

  const yMax = Math.max(1.22, peak + 0.08);
  const toXMs = (ms: number) => PLOT_LEFT + (Math.min(ms, windowMs) / windowMs) * PLOT_WIDTH;
  const toY = (val: number) => PLOT_BOTTOM - (Math.max(0, val) / yMax) * PLOT_HEIGHT;
  const targetY = toY(1);

  const springPath = samples
    .map((pt, index) => `${index === 0 ? 'M' : 'L'} ${fmt(toXMs(pt.ms))} ${fmt(toY(pt.v))}`)
    .join(' ');

  const bezierSteps = 64;
  const bezierParts: string[] = [];
  for (let i = 0; i <= bezierSteps; i += 1) {
    const u = i / bezierSteps;
    const bxMs = cubicCoord(u, STD_X1, STD_X2) * STANDARD_REF_MS;
    const by = cubicCoord(u, STD_Y1, STD_Y2);
    bezierParts.push(`${i === 0 ? 'M' : 'L'} ${fmt(toXMs(bxMs))} ${fmt(toY(by))}`);
  }
  const bezierPath = bezierParts.join(' ');

  // Build closed polygon subpaths for every interval where the curve rises above 1.0.
  const overshootSubpaths: string[] = [];
  let activeSegment: { readonly x: number; readonly y: number }[] = [];
  for (let i = 1; i < samples.length; i += 1) {
    const prev = samples[i - 1]!;
    const curr = samples[i]!;
    if (prev.v <= 1 && curr.v > 1) {
      const frac = (1 - prev.v) / (curr.v - prev.v);
      const crossMs = prev.ms + frac * (curr.ms - prev.ms);
      activeSegment = [
        { x: toXMs(crossMs), y: targetY },
        { x: toXMs(curr.ms), y: toY(curr.v) },
      ];
    } else if (prev.v > 1 && curr.v > 1) {
      activeSegment.push({ x: toXMs(curr.ms), y: toY(curr.v) });
    } else if (prev.v > 1 && curr.v <= 1) {
      const frac = (1 - prev.v) / (curr.v - prev.v);
      const crossMs = prev.ms + frac * (curr.ms - prev.ms);
      activeSegment.push({ x: toXMs(crossMs), y: targetY });
      const d =
        activeSegment
          .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${fmt(pt.x)} ${fmt(pt.y)}`)
          .join(' ') + ' Z';
      overshootSubpaths.push(d);
      activeSegment = [];
    }
  }
  if (activeSegment.length > 1) {
    const last = activeSegment[activeSegment.length - 1]!;
    activeSegment.push({ x: last.x, y: targetY });
    const d =
      activeSegment
        .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${fmt(pt.x)} ${fmt(pt.y)}`)
        .join(' ') + ' Z';
    overshootSubpaths.push(d);
  }

  const clampedSettleMs = Math.min(settleMs, windowMs);
  const settleX = toXMs(clampedSettleMs);
  const settleY = toY(solution.sample(clampedSettleMs / 1000));
  const ceilingX = windowMs > BASE_WINDOW_MS ? toXMs(BASE_WINDOW_MS) : null;
  const midTickX = windowMs === BASE_WINDOW_MS ? toXMs(BASE_WINDOW_MS / 2) : null;

  return {
    springPath,
    bezierPath,
    overshootPath: overshootSubpaths.join(' '),
    targetY,
    yMax,
    windowMs,
    settleX,
    settleY,
    ceilingX,
    midTickX,
    toXMs,
    toY,
  };
}

export interface SpringCurveVizProps {
  readonly target: MotionGuardrailTarget;
  readonly solution: SpringSolution;
  readonly playbackSpeed: number;
  readonly stageMotion: MotionMode;
  readonly dampingFailed: boolean;
}

export function SpringCurveViz({
  target,
  solution,
  playbackSpeed,
  stageMotion,
  dampingFailed,
}: SpringCurveVizProps) {
  const raceScopeRef = useRef<HTMLDivElement | null>(null);
  const replayRaf1Ref = useRef<number | undefined>(undefined);
  const replayRaf2Ref = useRef<number | undefined>(undefined);
  const [autoPulse, setAutoPulse] = useState(false);
  const [raceAtEnd, setRaceAtEnd] = useState(false);
  const [raceReset, setRaceReset] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const [playheadNorm, setPlayheadNorm] = useState<number | null>(null);
  const fullMotion = stageMotion === 'full';
  const effectiveAutoPulse = fullMotion && autoPulse;

  const geometry = useMemo(() => buildCurveGeometry(solution), [solution]);

  // Apply live tuned spring curve and playback multiplier to the active target's private channel.
  useEffect(() => {
    const node = raceScopeRef.current;
    if (!node) return;
    const durationMs = Math.round(solution.settlingMs / playbackSpeed);
    const standardMs = Math.round(STANDARD_REF_MS / playbackSpeed);
    const easeVar =
      target === 'spring-snappy' ? '--_bound-full-ease-spring-snappy' : '--_bound-full-ease-spring';
    const durationVar =
      target === 'spring-snappy'
        ? '--_bound-full-duration-spring-snappy'
        : '--_bound-full-duration-spring';
    node.style.setProperty(easeVar, solution.cssLinear);
    node.style.setProperty(durationVar, `${durationMs}ms`);
    node.style.setProperty('--_bound-full-duration-base', `${standardMs}ms`);
    return () => {
      node.style.removeProperty(easeVar);
      node.style.removeProperty(durationVar);
      node.style.removeProperty('--_bound-full-duration-base');
    };
  }, [target, solution, playbackSpeed]);

  const cancelReplayRafs = useCallback(() => {
    if (replayRaf1Ref.current !== undefined) {
      cancelAnimationFrame(replayRaf1Ref.current);
      replayRaf1Ref.current = undefined;
    }
    if (replayRaf2Ref.current !== undefined) {
      cancelAnimationFrame(replayRaf2Ref.current);
      replayRaf2Ref.current = undefined;
    }
  }, []);

  useEffect(() => cancelReplayRafs, [cancelReplayRafs]);

  const triggerReplay = useCallback(() => {
    cancelReplayRafs();
    setReplayNonce((n) => n + 1);
    if (!fullMotion) {
      setRaceReset(false);
      setRaceAtEnd((prev) => !prev);
      return;
    }
    setRaceReset(true);
    setRaceAtEnd(false);
    replayRaf1Ref.current = requestAnimationFrame(() => {
      replayRaf1Ref.current = undefined;
      setRaceReset(false);
      replayRaf2Ref.current = requestAnimationFrame(() => {
        replayRaf2Ref.current = undefined;
        setRaceAtEnd(true);
      });
    });
  }, [cancelReplayRafs, fullMotion]);

  // Live rAF playhead dot along x(t); strictly disabled whenever stageMotion is not full.
  useEffect(() => {
    if (!fullMotion || replayNonce === 0) {
      setPlayheadNorm(null);
      return;
    }
    const durationMs = Math.max(solution.settlingMs / playbackSpeed, 16);
    const start = performance.now();
    let frameId = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      setPlayheadNorm(progress);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [fullMotion, replayNonce, solution.settlingMs, playbackSpeed]);

  // Optional Auto-pulse interval; defaults to OFF and auto-pauses outside full motion.
  useEffect(() => {
    if (!effectiveAutoPulse) return;
    const intervalMs = Math.max(Math.round(solution.settlingMs / playbackSpeed) + 700, 1100);
    triggerReplay();
    const timer = window.setInterval(() => {
      triggerReplay();
    }, intervalMs);
    return () => {
      cancelReplayRafs();
      window.clearInterval(timer);
    };
  }, [effectiveAutoPulse, solution.settlingMs, playbackSpeed, triggerReplay, cancelReplayRafs]);

  const settleMs = Math.max(solution.settlingMs, 10);
  const playheadPos =
    fullMotion && playheadNorm !== null
      ? {
          x: geometry.toXMs(playheadNorm * settleMs),
          y: geometry.toY(
            playheadNorm >= 1 ? 1 : solution.sample((playheadNorm * settleMs) / 1000),
          ),
        }
      : null;

  const settlingDisplay = solution.capped
    ? `> ${MAX_SETTLING_MS}ms (capped)`
    : `${solution.settlingMs}ms`;

  return (
    <div className={styles.viz}>
      <div className={styles.plotFrame}>
        <svg
          className={styles.svg}
          viewBox="0 0 360 168"
          role="img"
          aria-label={`Damped spring step response: settling ${settlingDisplay}, damping ratio ${solution.dampingRatio.toFixed(2)}, overshoot ${solution.overshootPercent.toFixed(1)} percent`}
        >
          <line
            x1={PLOT_LEFT}
            y1={PLOT_BOTTOM}
            x2={PLOT_RIGHT}
            y2={PLOT_BOTTOM}
            className={styles.gridLine}
          />
          <line
            x1={PLOT_LEFT}
            y1={PLOT_TOP}
            x2={PLOT_LEFT}
            y2={PLOT_BOTTOM}
            className={styles.gridLine}
          />
          <line
            x1={PLOT_LEFT}
            y1={geometry.targetY}
            x2={PLOT_RIGHT}
            y2={geometry.targetY}
            className={styles.targetLine}
          />
          {geometry.midTickX !== null ? (
            <>
              <line
                x1={geometry.midTickX}
                y1={PLOT_TOP}
                x2={geometry.midTickX}
                y2={PLOT_BOTTOM}
                className={styles.gridLine}
              />
              <text x={geometry.midTickX} y="162" textAnchor="middle" className={styles.axisLabel}>
                {`${BASE_WINDOW_MS / 2}ms`}
              </text>
            </>
          ) : null}
          {geometry.ceilingX !== null ? (
            <>
              <line
                x1={geometry.ceilingX}
                y1={PLOT_TOP}
                x2={geometry.ceilingX}
                y2={PLOT_BOTTOM}
                className={styles.ceilingLine}
              />
              <text
                x={Math.max(PLOT_LEFT + 44, geometry.ceilingX - 4)}
                y={PLOT_TOP + 10}
                textAnchor="end"
                className={styles.ceilingLabel}
              >
                {`${BASE_WINDOW_MS}ms max`}
              </text>
            </>
          ) : null}
          <line
            x1={geometry.settleX}
            y1={geometry.settleY}
            x2={geometry.settleX}
            y2={PLOT_BOTTOM}
            className={styles.settleGuide}
          />
          <text x="6" y={geometry.targetY + 3} className={styles.axisLabel}>
            1.0
          </text>
          <text x="14" y={PLOT_BOTTOM + 3} className={styles.axisLabel}>
            0
          </text>
          <text x={PLOT_LEFT} y="162" className={styles.axisLabel}>
            0ms
          </text>
          <text x={PLOT_RIGHT} y="162" textAnchor="end" className={styles.axisLabel}>
            {solution.capped ? `${MAX_SETTLING_MS}ms+` : `${geometry.windowMs}ms`}
          </text>

          {geometry.overshootPath ? (
            <path
              d={geometry.overshootPath}
              className={dampingFailed ? styles.overshootDanger : styles.overshootCompliant}
            />
          ) : null}

          <path d={geometry.bezierPath} className={styles.bezierTrace} />
          <path
            d={geometry.springPath}
            className={dampingFailed ? styles.springPathDanger : styles.springPath}
          />
          <circle
            cx={geometry.settleX}
            cy={geometry.settleY}
            r="3.25"
            className={
              dampingFailed || solution.settlingMs > BASE_WINDOW_MS
                ? styles.settleMarkerDanger
                : styles.settleMarker
            }
          />

          {playheadPos ? (
            <circle
              cx={playheadPos.x}
              cy={playheadPos.y}
              r="4.5"
              className={dampingFailed ? styles.playheadDanger : styles.playhead}
            />
          ) : null}
        </svg>

        <div className={styles.legend} aria-hidden="true">
          <span className={styles.legendItem}>
            <span className={styles.swatchSpring} />
            Your spring
          </span>
          <span className={styles.legendItem}>
            <span className={styles.swatchBezier} />
            {`Standard ease (${STANDARD_REF_MS}ms)`}
          </span>
          <span className={styles.legendItem}>
            <span
              className={dampingFailed ? styles.swatchOvershootDanger : styles.swatchOvershoot}
            />
            Bounce
          </span>
        </div>
      </div>

      <div ref={raceScopeRef} className={styles.tracksScope}>
        <ThemeProvider motion={stageMotion}>
          <div className={styles.tracksStack}>
            <div className={styles.raceBox}>
              <div className={styles.raceControls}>
                <Button variant="secondary" size="sm" onClick={() => triggerReplay()}>
                  <Icon name="play" />
                  Replay
                </Button>
                <Switch
                  label="Auto-pulse"
                  checked={effectiveAutoPulse}
                  disabled={!fullMotion}
                  onCheckedChange={setAutoPulse}
                />
              </div>
              <div className={styles.raceLanes}>
                <div className={styles.lane}>
                  <div className={styles.laneLabel}>
                    <span>Your spring</span>
                    <span className={styles.laneToken}>
                      {target === 'spring-snappy'
                        ? '--bound-ease-spring-snappy'
                        : '--bound-ease-spring'}
                    </span>
                  </div>
                  <div className={styles.track} aria-hidden="true">
                    <span className={styles.finishMark} />
                    <div
                      className={styles.carrierSpring}
                      data-target={target}
                      data-at-end={raceAtEnd || undefined}
                      data-reset={raceReset || undefined}
                    >
                      <span className={styles.puckSpring} />
                    </div>
                  </div>
                </div>
                <div className={styles.lane}>
                  <div className={styles.laneLabel}>
                    <span>{`Standard ease (${STANDARD_REF_MS}ms, no bounce)`}</span>
                    <span className={styles.laneToken}>--bound-ease-standard</span>
                  </div>
                  <div className={styles.track} aria-hidden="true">
                    <span className={styles.finishMark} />
                    <div
                      className={styles.carrierStandard}
                      data-target={target}
                      data-at-end={raceAtEnd || undefined}
                      data-reset={raceReset || undefined}
                    >
                      <span className={styles.puckStandard} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.reversalBox}>
              <div className={styles.reversalHead}>
                <h3 className={styles.reversalTitle}>Mid-motion reversal</h3>
                <Button variant="secondary" size="sm" onClick={() => setFlipped((f) => !f)}>
                  Flip
                </Button>
              </div>
              <div
                className={styles.interruptTrack}
                data-testid="interrupt-track"
                aria-hidden="true"
              >
                <span className={styles.interruptMarkerStart} />
                <span className={styles.interruptMarkerEnd} />
                <div
                  className={styles.interruptCarrier}
                  data-target={target}
                  data-flipped={flipped ? 'true' : 'false'}
                >
                  <span className={styles.interruptPuck} data-testid="interrupt-puck" />
                </div>
              </div>
              <p className={styles.reversalNote}>
                Click Flip repeatedly before the dot lands. CSS linear() curves reverse cleanly from
                mid-flight with zero animation JS, though they restart rather than carrying extra
                momentum.
              </p>
            </div>
          </div>
        </ThemeProvider>
      </div>

      <dl className={styles.telemetry} data-testid="motion-telemetry" aria-label="Spring telemetry">
        <div className={styles.metric}>
          <dt>Settle time</dt>
          <dd>{settlingDisplay}</dd>
        </div>
        <div className={styles.metric}>
          <dt>Feels done (90%)</dt>
          <dd>{solution.t90Ms}ms</dd>
        </div>
        <div className={styles.metric}>
          <dt>Damping (zeta)</dt>
          <dd>{solution.dampingRatio.toFixed(3)}</dd>
        </div>
        <div className={styles.metric}>
          <dt>Bounce (overshoot)</dt>
          <dd>{solution.overshootPercent.toFixed(2)}%</dd>
        </div>
        <div className={`${styles.metric} ${styles.metricWide}`}>
          <dt>CSS linear() size</dt>
          <dd>{`${solution.stopCount} stops, ${solution.rawBytes} B`}</dd>
        </div>
      </dl>
    </div>
  );
}
