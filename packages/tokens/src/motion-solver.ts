import {
  DEFAULT_SPRING_GRID,
  mergeGrid,
  remediateSpringOnGrid,
  type NumericGridRange,
  type RemediationResult,
  type SpringGridBounds,
} from './motion-remediate.js';
import {
  MAX_SETTLING_MS,
  solveSpring,
  type SpringParams,
  type SpringSolution,
} from './motion-spring.js';

export * from './motion-runtime.js';
export {
  DEFAULT_SPRING_GRID,
  type NumericGridRange,
  type RemediationResult,
  type SpringGridBounds,
};
export {
  MAX_SETTLING_MS,
  solveSpring,
  type SpringParams,
  type SpringSolution,
} from './motion-spring.js';

export interface MotionBounds {
  readonly maxSettlingMs: number;
  readonly minDampingRatio: number;
  readonly maxStaggerMs: number;
  readonly maxCascadeMs: number;
  readonly maxDistanceSmPx: number;
  readonly maxDistanceMdPx: number;
  readonly minScaleEnter: number;
}

export type MotionGuardrailTarget = 'spring' | 'spring-snappy';

export interface MotionReferenceDurations {
  readonly fastMs: number;
  readonly springSnappyMs: number;
  readonly springMs: number;
}

export type MotionGuardrailId =
  | 'settling-ceiling'
  | 'damping-floor'
  | 'stagger-ceiling'
  | 'cascade-budget'
  | 'monotonic-ordering';

export interface MotionGuardrailCheck {
  readonly id: MotionGuardrailId;
  readonly label: string;
  readonly passed: boolean;
  readonly actual: number;
  readonly limit: number;
  readonly unit: 'ms' | 'ratio';
  readonly detail: string;
}

export interface MotionGuardrailReport {
  readonly passed: boolean;
  readonly solution: SpringSolution;
  readonly staggerMs: number;
  readonly cascadeMs: number;
  readonly bounds: MotionBounds;
  readonly checks: readonly MotionGuardrailCheck[];
}

/** Bound UI house ergonomic motion bounds. */
export const DEFAULT_MOTION_BOUNDS: MotionBounds = {
  maxSettlingMs: 600,
  minDampingRatio: 0.6,
  maxStaggerMs: 80,
  maxCascadeMs: 600,
  maxDistanceSmPx: 8,
  maxDistanceMdPx: 24,
  minScaleEnter: 0.9,
};

/** Calm cycle floors and reduced-mode bounds shared by build proofs and the Motion Studio. */
export const FULL_SPINNER_MIN_MS = 400;
export const REDUCED_SPINNER_MIN_MS = 1500;
export const FULL_AMBIENT_MIN_MS = 800;
export const REDUCED_CROSSFADE_MAX_MS = 150;

/** Default shipped duration references used for monotonic tier ordering checks. */
export const DEFAULT_MOTION_REFERENCES: MotionReferenceDurations = {
  fastMs: 120,
  springSnappyMs: 280,
  springMs: 330,
};

/** Number of stagger intervals between 5 cascading items. */
export const CASCADE_GAPS = 4;

function mergeBounds(overrides?: Partial<MotionBounds>): MotionBounds {
  if (overrides === undefined) return DEFAULT_MOTION_BOUNDS;
  return {
    maxSettlingMs: overrides.maxSettlingMs ?? DEFAULT_MOTION_BOUNDS.maxSettlingMs,
    minDampingRatio: overrides.minDampingRatio ?? DEFAULT_MOTION_BOUNDS.minDampingRatio,
    maxStaggerMs: overrides.maxStaggerMs ?? DEFAULT_MOTION_BOUNDS.maxStaggerMs,
    maxCascadeMs: overrides.maxCascadeMs ?? DEFAULT_MOTION_BOUNDS.maxCascadeMs,
    maxDistanceSmPx: overrides.maxDistanceSmPx ?? DEFAULT_MOTION_BOUNDS.maxDistanceSmPx,
    maxDistanceMdPx: overrides.maxDistanceMdPx ?? DEFAULT_MOTION_BOUNDS.maxDistanceMdPx,
    minScaleEnter: overrides.minScaleEnter ?? DEFAULT_MOTION_BOUNDS.minScaleEnter,
  };
}

function mergeRefs(overrides?: Partial<MotionReferenceDurations>): MotionReferenceDurations {
  if (overrides === undefined) return DEFAULT_MOTION_REFERENCES;
  return {
    fastMs: overrides.fastMs ?? DEFAULT_MOTION_REFERENCES.fastMs,
    springSnappyMs: overrides.springSnappyMs ?? DEFAULT_MOTION_REFERENCES.springSnappyMs,
    springMs: overrides.springMs ?? DEFAULT_MOTION_REFERENCES.springMs,
  };
}

function evaluateMonotonicCheck(
  solution: SpringSolution,
  target: MotionGuardrailTarget,
  refs: MotionReferenceDurations,
): MotionGuardrailCheck {
  if (target === 'spring') {
    const passed = solution.settlingMs >= refs.springSnappyMs;
    return {
      id: 'monotonic-ordering',
      label: 'Monotonic tier ordering',
      passed,
      actual: solution.settlingMs,
      limit: refs.springSnappyMs,
      unit: 'ms',
      detail: passed
        ? `${solution.settlingMs}ms >= ${refs.springSnappyMs}ms (spring-snappy).`
        : `${solution.settlingMs}ms < ${refs.springSnappyMs}ms (faster than spring-snappy).`,
    };
  }

  const tooFast = solution.settlingMs < refs.fastMs;
  const tooSlow = solution.capped || solution.settlingMs > refs.springMs;
  const passed = !tooFast && !tooSlow;
  let detail: string;
  if (tooFast) {
    detail = `${solution.settlingMs}ms < ${refs.fastMs}ms (faster than duration.fast).`;
  } else if (tooSlow) {
    detail = `${solution.settlingMs}ms > ${refs.springMs}ms (slower than duration.spring).`;
  } else {
    detail = `${solution.settlingMs}ms within [${refs.fastMs}ms, ${refs.springMs}ms] (fast to spring).`;
  }

  return {
    id: 'monotonic-ordering',
    label: 'Monotonic tier ordering',
    passed,
    actual: solution.settlingMs,
    limit: tooFast ? refs.fastMs : refs.springMs,
    unit: 'ms',
    detail,
  };
}

/** Evaluates a spring and stagger configuration against Bound UI ergonomic guardrails. */
export function evaluateMotionGuardrails(
  params: SpringParams,
  staggerMs: number,
  bounds?: Partial<MotionBounds>,
  target: MotionGuardrailTarget = 'spring',
  refs?: Partial<MotionReferenceDurations>,
): MotionGuardrailReport {
  const effectiveBounds = mergeBounds(bounds);
  const effectiveRefs = mergeRefs(refs);
  const solution = solveSpring(params);
  const settlingPassed = !solution.capped && solution.settlingMs <= effectiveBounds.maxSettlingMs;
  const dampingPassed = solution.dampingRatio >= effectiveBounds.minDampingRatio;
  const staggerFinite = Number.isFinite(staggerMs);
  const staggerPassed =
    staggerFinite && staggerMs >= 0 && staggerMs <= effectiveBounds.maxStaggerMs;
  const cascadeMs = staggerFinite ? staggerMs * CASCADE_GAPS + solution.settlingMs : Infinity;
  const cascadePassed =
    !solution.capped &&
    staggerFinite &&
    staggerMs >= 0 &&
    cascadeMs <= effectiveBounds.maxCascadeMs;

  const checks: readonly MotionGuardrailCheck[] = [
    {
      id: 'settling-ceiling',
      label: 'Settling time ceiling',
      passed: settlingPassed,
      actual: solution.settlingMs,
      limit: effectiveBounds.maxSettlingMs,
      unit: 'ms',
      detail: solution.capped
        ? `Exceeds ${MAX_SETTLING_MS}ms cap (limit ${effectiveBounds.maxSettlingMs}ms).`
        : `${solution.settlingMs}ms (limit ${effectiveBounds.maxSettlingMs}ms).`,
    },
    {
      id: 'damping-floor',
      label: 'Damping ratio floor',
      passed: dampingPassed,
      actual: Number(solution.dampingRatio.toFixed(4)),
      limit: effectiveBounds.minDampingRatio,
      unit: 'ratio',
      detail: `zeta ${solution.dampingRatio.toFixed(3)} (minimum ${effectiveBounds.minDampingRatio.toFixed(2)}).`,
    },
    {
      id: 'stagger-ceiling',
      label: 'Per-item stagger ceiling',
      passed: staggerPassed,
      actual: staggerMs,
      limit: effectiveBounds.maxStaggerMs,
      unit: 'ms',
      detail: `${staggerMs}ms (limit ${effectiveBounds.maxStaggerMs}ms).`,
    },
    {
      id: 'cascade-budget',
      label: '5-item cascade budget',
      passed: cascadePassed,
      actual: cascadeMs,
      limit: effectiveBounds.maxCascadeMs,
      unit: 'ms',
      detail: solution.capped
        ? `Exceeds ${MAX_SETTLING_MS}ms cap (5-item budget ${effectiveBounds.maxCascadeMs}ms).`
        : `${cascadeMs}ms total for 5 items (limit ${effectiveBounds.maxCascadeMs}ms).`,
    },
    evaluateMonotonicCheck(solution, target, effectiveRefs),
  ];

  return {
    passed: checks.every((check) => check.passed),
    solution,
    staggerMs,
    cascadeMs,
    bounds: effectiveBounds,
    checks,
  };
}

/**
 * Adjusts out-of-spec spring physics and stagger delay minimally so the returned configuration
 * snaps onto the configured spring parameter grid and passes every check in `evaluateMotionGuardrails`.
 */
export function remediateSpring(
  params: SpringParams,
  staggerMs: number,
  bounds?: Partial<MotionBounds>,
  target: MotionGuardrailTarget = 'spring',
  refs?: Partial<MotionReferenceDurations>,
  grid?: Partial<SpringGridBounds>,
): RemediationResult {
  return remediateSpringOnGrid({
    params,
    staggerMs,
    bounds: mergeBounds(bounds),
    target,
    refs: mergeRefs(refs),
    grid: mergeGrid(grid),
    cascadeGaps: CASCADE_GAPS,
    evaluate: evaluateMotionGuardrails,
  });
}
