import {
  measureSpringTiming,
  type SpringParams,
  type SpringSolution,
  type SpringTiming,
} from './motion-spring.js';
import type {
  MotionBounds,
  MotionGuardrailReport,
  MotionGuardrailTarget,
  MotionReferenceDurations,
} from './motion-solver.js';

export interface NumericGridRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface SpringGridBounds {
  readonly stiffness: NumericGridRange;
  readonly damping: NumericGridRange;
  readonly mass: NumericGridRange;
  readonly stagger: NumericGridRange;
}

export interface RemediationResult {
  readonly params: SpringParams;
  readonly staggerMs: number;
  readonly changed: boolean;
  readonly converged: boolean;
  readonly solution: SpringSolution;
  readonly report: MotionGuardrailReport;
}

/** Default quantization grid for spring remediation (stiffness, damping, mass, stagger). */
export const DEFAULT_SPRING_GRID: SpringGridBounds = {
  stiffness: { min: 50, max: 800, step: 10 },
  damping: { min: 5, max: 80, step: 1 },
  mass: { min: 0.5, max: 3.0, step: 0.1 },
  stagger: { min: 0, max: 120, step: 5 },
};

// Near-fastest 1% settling without exceeding damping bounds.
const OPTIMAL_FAST_ZETA = 0.83;

export function mergeGrid(overrides?: Partial<SpringGridBounds>): SpringGridBounds {
  if (overrides === undefined) return DEFAULT_SPRING_GRID;
  return {
    stiffness: overrides.stiffness ?? DEFAULT_SPRING_GRID.stiffness,
    damping: overrides.damping ?? DEFAULT_SPRING_GRID.damping,
    mass: overrides.mass ?? DEFAULT_SPRING_GRID.mass,
    stagger: overrides.stagger ?? DEFAULT_SPRING_GRID.stagger,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function stepDecimals(step: number): number {
  const text = String(step);
  const dot = text.indexOf('.');
  return dot === -1 ? 0 : text.length - dot - 1;
}

function roundToStep(value: number, decimals: number): number {
  return decimals > 0 ? Number(value.toFixed(decimals)) : value;
}

function snapToStep(value: number, range: NumericGridRange): number {
  const decimals = stepDecimals(range.step);
  const maxSteps = Math.max(0, Math.floor((range.max - range.min) / range.step + 1e-9));
  const steps = clamp(Math.round((value - range.min) / range.step), 0, maxSteps);
  return roundToStep(range.min + steps * range.step, decimals);
}

function roundStepUp(value: number, range: NumericGridRange): number {
  const decimals = stepDecimals(range.step);
  const steps = Math.max(0, Math.ceil((value - range.min) / range.step - 1e-9));
  return roundToStep(range.min + steps * range.step, decimals);
}

function snapStaggerDown(value: number, maxAllowed: number, range: NumericGridRange): number {
  const cap = Math.min(range.max, Math.max(0, maxAllowed));
  const ceiling = Math.min(value, cap);
  if (ceiling <= range.min) return Math.min(range.min, cap);
  const decimals = stepDecimals(range.step);
  const steps = Math.floor((ceiling - range.min) / range.step + 1e-9);
  return roundToStep(range.min + Math.max(0, steps) * range.step, decimals);
}

function isOnGrid(value: number, range: NumericGridRange): boolean {
  if (value < range.min || value > range.max) return false;
  return Math.abs(snapToStep(value, range) - value) < 1e-9;
}

function springFitsWindow(
  timing: SpringTiming,
  minZeta: number,
  minMs: number,
  maxMs: number,
): boolean {
  return (
    !timing.capped &&
    timing.dampingRatio >= minZeta &&
    timing.settlingMs >= minMs &&
    timing.settlingMs <= maxMs
  );
}

function findCompliantOnGrid(
  anchorK: number,
  origK: number,
  origC: number,
  mass: number,
  minZeta: number,
  minMs: number,
  maxMs: number,
  grid: SpringGridBounds,
): { readonly k: number; readonly c: number; readonly timing: SpringTiming } | null {
  const startK = snapToStep(anchorK, grid.stiffness);
  const kOrder: number[] = [startK];
  const kDecimals = stepDecimals(grid.stiffness.step);
  const maxSteps = Math.ceil((grid.stiffness.max - grid.stiffness.min) / grid.stiffness.step);
  for (let step = 1; step <= maxSteps; step += 1) {
    const delta = step * grid.stiffness.step;
    const up = roundToStep(startK + delta, kDecimals);
    if (up <= grid.stiffness.max) kOrder.push(up);
    const down = roundToStep(startK - delta, kDecimals);
    if (down >= grid.stiffness.min) kOrder.push(down);
  }

  const maxC = snapToStep(grid.damping.max, grid.damping);
  for (const candK of kOrder) {
    const minC = roundStepUp(2 * minZeta * Math.sqrt(candK * mass), grid.damping);
    if (minC > maxC) continue;

    const snapC = (val: number): number => clamp(snapToStep(val, grid.damping), minC, maxC);
    const scaledOrigC = origC * Math.sqrt(candK / Math.max(1, origK));
    const candidateCs = new Set<number>([
      snapC(scaledOrigC),
      snapC(2 * OPTIMAL_FAST_ZETA * Math.sqrt(candK * mass)),
      snapC(2 * 0.72 * Math.sqrt(candK * mass)),
      minC,
      snapC(2 * 0.95 * Math.sqrt(candK * mass)),
      snapC(2 * 1.15 * Math.sqrt(candK * mass)),
      maxC,
    ]);

    let best: { readonly k: number; readonly c: number; readonly timing: SpringTiming } | null =
      null;
    let bestDist = Infinity;
    for (const candC of candidateCs) {
      const timing = measureSpringTiming({ stiffness: candK, damping: candC, mass });
      if (!springFitsWindow(timing, minZeta, minMs, maxMs)) continue;
      const dist = Math.abs(candC - origC);
      if (dist < bestDist) {
        bestDist = dist;
        best = { k: candK, c: candC, timing };
      }
    }
    if (best !== null) return best;
  }

  return null;
}

export interface RemediationContext {
  readonly params: SpringParams;
  readonly staggerMs: number;
  readonly bounds: MotionBounds;
  readonly target: MotionGuardrailTarget;
  readonly refs: MotionReferenceDurations;
  readonly grid: SpringGridBounds;
  readonly cascadeGaps: number;
  readonly evaluate: (
    params: SpringParams,
    staggerMs: number,
    bounds: MotionBounds,
    target: MotionGuardrailTarget,
    refs: MotionReferenceDurations,
  ) => MotionGuardrailReport;
}

export function remediateSpringOnGrid(ctx: RemediationContext): RemediationResult {
  const { params, staggerMs, bounds, target, refs, grid, cascadeGaps, evaluate } = ctx;
  let k = Number.isFinite(params.stiffness) && params.stiffness > 0 ? params.stiffness : 380;
  let c = Number.isFinite(params.damping) && params.damping > 0 ? params.damping : 26;
  let m = Number.isFinite(params.mass) && params.mass > 0 ? params.mass : 1;
  const sanitizedStag = Number.isFinite(staggerMs) && staggerMs >= 0 ? staggerMs : 0;

  const initialReport = evaluate(
    { stiffness: k, damping: c, mass: m },
    sanitizedStag,
    bounds,
    target,
    refs,
  );
  const inputWasSanitized =
    k !== params.stiffness ||
    c !== params.damping ||
    m !== params.mass ||
    sanitizedStag !== staggerMs;
  if (initialReport.passed && !inputWasSanitized) {
    return {
      params: { stiffness: k, damping: c, mass: m },
      staggerMs: sanitizedStag,
      changed: false,
      converged: true,
      solution: initialReport.solution,
      report: initialReport,
    };
  }

  const origK = k;
  const origC = c;
  m = snapToStep(m, grid.mass);
  let nextStagger = snapStaggerDown(sanitizedStag, bounds.maxStaggerMs, grid.stagger);

  const minZeta = bounds.minDampingRatio;
  const minTargetMs = target === 'spring' ? refs.springSnappyMs : refs.fastMs;
  const tierMaxMs =
    target === 'spring' ? bounds.maxSettlingMs : Math.min(bounds.maxSettlingMs, refs.springMs);
  const hardMaxMs = Math.min(tierMaxMs, bounds.maxCascadeMs);
  const cascadeRoomMs = bounds.maxCascadeMs - cascadeGaps * nextStagger;
  const canKeepStagger = cascadeRoomMs >= minTargetMs;
  const desiredMaxMs = canKeepStagger ? Math.min(hardMaxMs, cascadeRoomMs) : hardMaxMs;
  const aimCeilingMs = canKeepStagger
    ? Math.min(tierMaxMs * 0.92, cascadeRoomMs)
    : tierMaxMs * 0.92;
  const slowTargetMs = Math.max(
    minTargetMs,
    Math.min(aimCeilingMs, desiredMaxMs - Math.min(20, (desiredMaxMs - minTargetMs) * 0.25)),
  );
  const fastTargetMs = Math.min(
    desiredMaxMs,
    Math.max(minTargetMs, minTargetMs + Math.min(30, (desiredMaxMs - minTargetMs) * 0.35)),
  );

  const springOnGrid =
    isOnGrid(k, grid.stiffness) && isOnGrid(c, grid.damping) && m === params.mass;
  const springAlreadyCompliant =
    springOnGrid && springFitsWindow(initialReport.solution, minZeta, minTargetMs, hardMaxMs);

  let timing: SpringTiming = initialReport.solution;
  if (!springAlreadyCompliant) {
    let zeta = c / (2 * Math.sqrt(k * m));
    if (zeta < minZeta) {
      zeta = minZeta + 0.02;
      c = 2 * zeta * Math.sqrt(k * m);
    }

    timing = measureSpringTiming({ stiffness: k, damping: c, mass: m });
    if ((timing.capped || timing.settlingMs > desiredMaxMs) && zeta > 0.85) {
      zeta = Math.max(minZeta + 0.05, OPTIMAL_FAST_ZETA);
      c = 2 * zeta * Math.sqrt(k * m);
      timing = measureSpringTiming({ stiffness: k, damping: c, mass: m });
    }

    for (let iter = 0; iter < 16; iter += 1) {
      if (timing.capped || timing.settlingMs > desiredMaxMs) {
        const targetSec = Math.max(0.05, slowTargetMs / 1000);
        const w0 = Math.sqrt(k / m);
        // ln(100) ≈ 4.61 settling envelope plus discrete-step safety margin.
        const factor = timing.capped
          ? Math.max(1.5, 5.8 / Math.min(zeta, 1) / targetSec / w0)
          : Math.max(1.06, timing.settlingMs / slowTargetMs);
        const nextK = clamp(k * factor * factor, grid.stiffness.min, grid.stiffness.max);
        if (nextK === k) break;
        k = nextK;
        c = clamp(2 * zeta * Math.sqrt(k * m), grid.damping.min, grid.damping.max);
        timing = measureSpringTiming({ stiffness: k, damping: c, mass: m });
      } else if (timing.settlingMs < minTargetMs) {
        const factor = Math.min(0.94, timing.settlingMs / fastTargetMs);
        const nextK = clamp(k * factor * factor, grid.stiffness.min, grid.stiffness.max);
        if (nextK === k) break;
        k = nextK;
        c = clamp(2 * zeta * Math.sqrt(k * m), grid.damping.min, grid.damping.max);
        timing = measureSpringTiming({ stiffness: k, damping: c, mass: m });
      } else {
        break;
      }
    }

    const maxDampingOnGrid = snapToStep(grid.damping.max, grid.damping);
    k = snapToStep(k, grid.stiffness);
    const minCAtSnapped = roundStepUp(2 * minZeta * Math.sqrt(k * m), grid.damping);
    c = clamp(
      Math.max(snapToStep(c, grid.damping), minCAtSnapped),
      grid.damping.min,
      maxDampingOnGrid,
    );
    timing = measureSpringTiming({ stiffness: k, damping: c, mass: m });

    if (!springFitsWindow(timing, minZeta, minTargetMs, desiredMaxMs)) {
      const hitDesired = findCompliantOnGrid(
        k,
        origK,
        origC,
        m,
        minZeta,
        minTargetMs,
        desiredMaxMs,
        grid,
      );
      if (hitDesired !== null) {
        k = hitDesired.k;
        c = hitDesired.c;
        timing = hitDesired.timing;
      } else if (!springFitsWindow(timing, minZeta, minTargetMs, hardMaxMs)) {
        const hitHard = findCompliantOnGrid(
          k,
          origK,
          origC,
          m,
          minZeta,
          minTargetMs,
          hardMaxMs,
          grid,
        );
        if (hitHard !== null) {
          k = hitHard.k;
          c = hitHard.c;
          timing = hitHard.timing;
        } else {
          const maxMassSteps = Math.ceil((grid.mass.max - grid.mass.min) / grid.mass.step);
          for (let step = 1; step <= maxMassSteps; step += 1) {
            const candidates = [
              snapToStep(m - step * grid.mass.step, grid.mass),
              snapToStep(m + step * grid.mass.step, grid.mass),
            ];
            let found = false;
            for (const candM of new Set(candidates)) {
              const hitMass = findCompliantOnGrid(
                k,
                origK,
                origC,
                candM,
                minZeta,
                minTargetMs,
                hardMaxMs,
                grid,
              );
              if (hitMass !== null) {
                k = hitMass.k;
                c = hitMass.c;
                m = candM;
                timing = hitMass.timing;
                found = true;
                break;
              }
            }
            if (found) break;
          }
        }
      }
    }
  }

  const maxStaggerForCascade = Math.max(
    0,
    Math.floor((bounds.maxCascadeMs - timing.settlingMs) / cascadeGaps),
  );
  if (nextStagger > maxStaggerForCascade) {
    nextStagger = snapStaggerDown(maxStaggerForCascade, bounds.maxStaggerMs, grid.stagger);
  }

  const nextParams: SpringParams = { stiffness: k, damping: c, mass: m };
  const report = evaluate(nextParams, nextStagger, bounds, target, refs);
  const changed =
    nextParams.stiffness !== params.stiffness ||
    nextParams.damping !== params.damping ||
    nextParams.mass !== params.mass ||
    nextStagger !== staggerMs;
  return {
    params: nextParams,
    staggerMs: nextStagger,
    changed,
    converged: report.passed,
    solution: report.solution,
    report,
  };
}
