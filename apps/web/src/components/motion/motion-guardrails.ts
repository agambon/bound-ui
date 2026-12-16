import type { MotionProofId } from '@boundui/tokens';
import {
  CASCADE_GAPS,
  DEFAULT_MOTION_BOUNDS,
  FULL_AMBIENT_MIN_MS,
  FULL_SPINNER_MIN_MS,
  remediateSpring,
  solveSpring,
  type MotionBounds,
  type SpringParams,
  type SpringSolution,
} from '@boundui/tokens/motion';
import { proveMotionTokens } from '@boundui/tokens/motion-proof';
import { buildStudioMotionTree } from './motion-exports';
import {
  DEFAULT_MOTION_CONFIG,
  DISTANCE_MD_RANGE,
  STAGGER_RANGE,
  STUDIO_SPRING_GRID,
  type MotionStudioConfig,
} from './motion-presets';

export interface StudioGuardrailCheck {
  readonly id: MotionProofId;
  readonly label: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface StudioGuardrailReport {
  readonly passed: boolean;
  readonly overlaysSolution: SpringSolution;
  readonly controlsSolution: SpringSolution;
  readonly cascadeMs: number;
  readonly overlaysDampingFailed: boolean;
  readonly controlsDampingFailed: boolean;
  readonly checks: readonly StudioGuardrailCheck[];
}

const PROOF_LABELS: Readonly<Record<MotionProofId, string>> = {
  'duration-monotonicity': 'Duration tier order',
  'interactive-autofix-distinct': 'Distinct panel durations',
  'interactive-settling-ceiling': 'Interactive speed ceiling & cycle floors',
  'spring-damping-floor': 'Spring damping floor',
  'stagger-cascade-budget': 'List stagger & cascade budget',
  'spatial-displacement-bounds': 'Spatial travel distances',
  'bezier-validity': 'Smooth easing curves',
  'reduced-motion-completeness': 'Reduced-motion collapse',
};

function isPositiveSpring(params: SpringParams): boolean {
  return (
    Number.isFinite(params.stiffness) &&
    params.stiffness > 0 &&
    Number.isFinite(params.damping) &&
    params.damping > 0 &&
    Number.isFinite(params.mass) &&
    params.mass > 0
  );
}

function sanitizeSpring(params: SpringParams, fallback: SpringParams): SpringParams {
  return {
    stiffness:
      Number.isFinite(params.stiffness) && params.stiffness > 0
        ? params.stiffness
        : fallback.stiffness,
    damping:
      Number.isFinite(params.damping) && params.damping > 0 ? params.damping : fallback.damping,
    mass:
      Number.isFinite(params.mass) && params.mass > 0
        ? Number(params.mass.toFixed(1))
        : fallback.mass,
  };
}

/**
 * Evaluates all four motion tiers together by executing the exact build-time `proveMotionTokens`
 * engine against the cloned DTCG motion tree, guaranteeing 100% Studio vs build proof parity.
 */
export function evaluateStudioGuardrails(
  config: MotionStudioConfig,
  bounds: MotionBounds = DEFAULT_MOTION_BOUNDS,
): StudioGuardrailReport {
  const overlaysSolution = solveSpring({
    stiffness: config.overlays.stiffness,
    damping: config.overlays.damping,
    mass: Number(config.overlays.mass.toFixed(1)),
  });
  const controlsSolution = solveSpring({
    stiffness: config.controls.stiffness,
    damping: config.controls.damping,
    mass: Number(config.controls.mass.toFixed(1)),
  });

  const tree = buildStudioMotionTree(config, overlaysSolution, controlsSolution);
  const { proofs } = proveMotionTokens(tree, bounds);

  const checks: readonly StudioGuardrailCheck[] = proofs.map((proof) => ({
    id: proof.id,
    label: PROOF_LABELS[proof.id],
    passed: proof.passed,
    detail: proof.detail,
  }));

  const cascadeMs = config.staggerMs * CASCADE_GAPS + overlaysSolution.settlingMs;

  return {
    passed: checks.every((check) => check.passed),
    overlaysSolution,
    controlsSolution,
    cascadeMs,
    overlaysDampingFailed: overlaysSolution.dampingRatio < bounds.minDampingRatio,
    controlsDampingFailed: controlsSolution.dampingRatio < bounds.minDampingRatio,
    checks,
  };
}

function isSpringValidAlone(
  solution: SpringSolution,
  minMs: number,
  maxMs: number,
  bounds: MotionBounds,
): boolean {
  return (
    !solution.capped &&
    solution.dampingRatio >= bounds.minDampingRatio &&
    solution.settlingMs >= minMs &&
    solution.settlingMs <= maxMs
  );
}

function clampStaggerForOverlays(
  staggerMs: number,
  overlaysSettlingMs: number,
  bounds: MotionBounds,
): number {
  const safe = Number.isFinite(staggerMs) && staggerMs >= 0 ? staggerMs : 0;
  const cascadePerGap = Math.max(
    0,
    Math.floor((bounds.maxCascadeMs - overlaysSettlingMs) / CASCADE_GAPS),
  );
  const maxAllowed = Math.min(bounds.maxStaggerMs, cascadePerGap);
  if (safe <= maxAllowed) return safe;
  return Math.max(0, Math.floor(maxAllowed / STAGGER_RANGE.step) * STAGGER_RANGE.step);
}

function remediateDistances(
  rawSm: number,
  rawMd: number,
  bounds: MotionBounds,
): { readonly distanceSmPx: number; readonly distanceMdPx: number } {
  const safeSm = Number.isFinite(rawSm) ? rawSm : DEFAULT_MOTION_CONFIG.distanceSmPx;
  const safeMd = Number.isFinite(rawMd) ? rawMd : DEFAULT_MOTION_CONFIG.distanceMdPx;
  let distanceSmPx = Math.min(bounds.maxDistanceSmPx, Math.max(0, safeSm));
  let distanceMdPx = Math.min(bounds.maxDistanceMdPx, Math.max(0, safeMd));
  if (distanceSmPx > distanceMdPx) {
    // Keep distanceMdPx on its slider grid when raising it; fall back to lowering distanceSmPx.
    const mdStep = DISTANCE_MD_RANGE.step;
    const raisedMd = Math.min(bounds.maxDistanceMdPx, Math.ceil(distanceSmPx / mdStep) * mdStep);
    if (raisedMd >= distanceSmPx) {
      distanceMdPx = raisedMd;
    } else {
      distanceMdPx = bounds.maxDistanceMdPx;
      distanceSmPx = Math.min(distanceSmPx, distanceMdPx);
    }
  }
  return { distanceSmPx, distanceMdPx };
}

function panelsValid(
  fastMs: number,
  baseMs: number,
  slowMs: number,
  maxFastMs: number,
  maxSlowMs: number,
): boolean {
  if (
    !Number.isFinite(fastMs) ||
    !Number.isFinite(baseMs) ||
    !Number.isFinite(slowMs) ||
    fastMs < 0 ||
    fastMs > maxFastMs ||
    fastMs > baseMs ||
    baseMs > slowMs ||
    slowMs > maxSlowMs
  ) {
    return false;
  }
  const nonZero = [fastMs, baseMs, slowMs].filter((ms) => ms > 0);
  return new Set(nonZero).size === nonZero.length;
}

function remediatePanelDurations(
  rawFast: number,
  rawBase: number,
  rawSlow: number,
  maxFastMs: number,
  maxSlowMs: number,
): { readonly fastMs: number; readonly baseMs: number; readonly slowMs: number } {
  if (panelsValid(rawFast, rawBase, rawSlow, maxFastMs, maxSlowMs)) {
    return { fastMs: rawFast, baseMs: rawBase, slowMs: rawSlow };
  }
  const step = maxSlowMs >= 20 ? 10 : 1;
  const slowCap = Math.max(0, maxSlowMs);
  const baseCap = Math.max(0, slowCap - step);
  const fastCap = Math.max(0, Math.min(maxFastMs, Math.max(0, baseCap - step)));

  const safeFast = Number.isFinite(rawFast) ? rawFast : DEFAULT_MOTION_CONFIG.fastMs;
  const safeBase = Number.isFinite(rawBase) ? rawBase : DEFAULT_MOTION_CONFIG.baseMs;
  const safeSlow = Number.isFinite(rawSlow) ? rawSlow : DEFAULT_MOTION_CONFIG.slowMs;

  const fastMs = Math.min(fastCap, Math.max(0, safeFast));
  let baseMs = Math.min(baseCap, Math.max(0, safeBase));
  let slowMs = Math.min(slowCap, Math.max(0, safeSlow));

  if (fastMs > 0) {
    if (baseMs <= fastMs) baseMs = Math.min(baseCap, fastMs + step);
    if (slowMs <= baseMs) slowMs = Math.min(slowCap, baseMs + step);
  } else if (baseMs > 0 && slowMs <= baseMs) {
    slowMs = Math.min(slowCap, baseMs + step);
  }

  if (baseMs > 0 && baseMs === slowMs) baseMs = 0;
  if (fastMs > 0 && (fastMs === baseMs || fastMs === slowMs)) {
    return { fastMs: 0, baseMs, slowMs };
  }
  return { fastMs, baseMs, slowMs };
}

function remediateSpringsAndStagger(
  overlays: SpringParams,
  controls: SpringParams,
  staggerMs: number,
  fastMs: number,
  bounds: MotionBounds,
): {
  readonly overlays: SpringParams;
  readonly controls: SpringParams;
  readonly staggerMs: number;
} {
  const maxSpringMs = Math.min(bounds.maxSettlingMs, bounds.maxCascadeMs);
  const overlaysSol = solveSpring(overlays);
  const controlsSol = solveSpring(controls);
  const safeStagger = Number.isFinite(staggerMs) && staggerMs >= 0 ? staggerMs : 0;

  // 1. Preserve a valid Overlays spring untouched and fit Controls underneath it.
  if (isSpringValidAlone(overlaysSol, fastMs, maxSpringMs, bounds)) {
    const controlsAttempt = remediateSpring(
      controls,
      0,
      bounds,
      'spring-snappy',
      {
        fastMs,
        springMs: overlaysSol.settlingMs,
      },
      STUDIO_SPRING_GRID,
    );
    if (
      controlsAttempt.converged &&
      !controlsAttempt.solution.capped &&
      controlsAttempt.solution.settlingMs >= fastMs &&
      controlsAttempt.solution.settlingMs <= overlaysSol.settlingMs
    ) {
      return {
        overlays,
        controls: controlsAttempt.params,
        staggerMs: clampStaggerForOverlays(safeStagger, overlaysSol.settlingMs, bounds),
      };
    }
  }

  // 2. Otherwise, if Controls alone is valid, preserve it and fit Overlays above it.
  if (isSpringValidAlone(controlsSol, fastMs, maxSpringMs, bounds)) {
    const overlaysAttempt = remediateSpring(
      overlays,
      safeStagger,
      bounds,
      'spring',
      {
        fastMs,
        springSnappyMs: controlsSol.settlingMs,
      },
      STUDIO_SPRING_GRID,
    );
    if (
      overlaysAttempt.converged &&
      !overlaysAttempt.solution.capped &&
      overlaysAttempt.solution.settlingMs >= controlsSol.settlingMs &&
      overlaysAttempt.solution.settlingMs <= maxSpringMs
    ) {
      return {
        overlays: overlaysAttempt.params,
        controls,
        staggerMs: clampStaggerForOverlays(
          overlaysAttempt.staggerMs,
          overlaysAttempt.solution.settlingMs,
          bounds,
        ),
      };
    }
  }

  // 3. Remediate Controls first (leaving stagger headroom when possible), then Overlays above it.
  const clampedStagger = Math.min(bounds.maxStaggerMs, safeStagger);
  const cascadeBudget = bounds.maxCascadeMs - CASCADE_GAPS * clampedStagger;
  const preferredControlsCeiling =
    cascadeBudget >= fastMs ? Math.min(maxSpringMs, cascadeBudget) : maxSpringMs;

  let fixedControls = remediateSpring(
    controls,
    0,
    bounds,
    'spring-snappy',
    {
      fastMs,
      springMs: preferredControlsCeiling,
    },
    STUDIO_SPRING_GRID,
  );
  if (!fixedControls.converged && preferredControlsCeiling < maxSpringMs) {
    fixedControls = remediateSpring(
      controls,
      0,
      bounds,
      'spring-snappy',
      {
        fastMs,
        springMs: maxSpringMs,
      },
      STUDIO_SPRING_GRID,
    );
  }

  const fixedOverlays = remediateSpring(
    overlays,
    clampedStagger,
    bounds,
    'spring',
    {
      fastMs,
      springSnappyMs: fixedControls.solution.settlingMs,
    },
    STUDIO_SPRING_GRID,
  );

  return {
    overlays: fixedOverlays.params,
    controls: fixedControls.params,
    staggerMs: clampStaggerForOverlays(
      fixedOverlays.staggerMs,
      fixedOverlays.solution.settlingMs,
      bounds,
    ),
  };
}

/** Adjusts all out-of-spec values across the 4-tier config minimally so every build proof passes. */
export function remediateMotionConfig(
  config: MotionStudioConfig,
  bounds: MotionBounds = DEFAULT_MOTION_BOUNDS,
): { readonly config: MotionStudioConfig; readonly report: StudioGuardrailReport } {
  if (isPositiveSpring(config.overlays) && isPositiveSpring(config.controls)) {
    const initialReport = evaluateStudioGuardrails(config, bounds);
    if (initialReport.passed) {
      return { config, report: initialReport };
    }
  }

  const maxSpringMs = Math.min(bounds.maxSettlingMs, bounds.maxCascadeMs);
  const spinnerMs = Math.max(
    FULL_SPINNER_MIN_MS,
    Number.isFinite(config.spinnerMs) ? config.spinnerMs : DEFAULT_MOTION_CONFIG.spinnerMs,
  );
  const ambientMs = Math.max(
    FULL_AMBIENT_MIN_MS,
    Number.isFinite(config.ambientMs) ? config.ambientMs : DEFAULT_MOTION_CONFIG.ambientMs,
  );
  const { distanceSmPx, distanceMdPx } = remediateDistances(
    config.distanceSmPx,
    config.distanceMdPx,
    bounds,
  );
  const overlays = sanitizeSpring(config.overlays, DEFAULT_MOTION_CONFIG.overlays);
  const controls = sanitizeSpring(config.controls, DEFAULT_MOTION_CONFIG.controls);

  const buildCandidate = (
    seedOverlays: SpringParams,
    seedControls: SpringParams,
    maxFastMs: number,
  ) => {
    const { fastMs, baseMs, slowMs } = remediatePanelDurations(
      config.fastMs,
      config.baseMs,
      config.slowMs,
      maxFastMs,
      bounds.maxSettlingMs,
    );
    const solved = remediateSpringsAndStagger(
      seedOverlays,
      seedControls,
      config.staggerMs,
      fastMs,
      bounds,
    );
    const candidate: MotionStudioConfig = {
      overlays: solved.overlays,
      controls: solved.controls,
      fastMs,
      baseMs,
      slowMs,
      staggerMs: solved.staggerMs,
      distanceSmPx,
      distanceMdPx,
      spinnerMs,
      ambientMs,
    };
    return { config: candidate, report: evaluateStudioGuardrails(candidate, bounds) };
  };

  const first = buildCandidate(overlays, controls, maxSpringMs);
  if (first.report.passed) return first;

  // If extreme fastMs left no grid spring room under maxSpringMs, lower fastMs cap and retry.
  const lowerFastCap = Math.min(DEFAULT_MOTION_CONFIG.fastMs, Math.floor(maxSpringMs * 0.5));
  const second = buildCandidate(overlays, controls, lowerFastCap);
  if (second.report.passed) return second;

  // Last-resort fallback from default springs guarantees convergence on extreme corner inputs.
  return buildCandidate(
    DEFAULT_MOTION_CONFIG.overlays,
    DEFAULT_MOTION_CONFIG.controls,
    lowerFastCap,
  );
}
