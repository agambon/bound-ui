import type { MotionProofMeasurement, MotionTokenKind, TokenName } from './index.js';
import {
  CASCADE_GAPS,
  DEFAULT_MOTION_BOUNDS,
  MAX_SETTLING_MS,
  solveSpring,
  type MotionBounds,
  type SpringParams,
  type SpringSolution,
} from './motion-solver.js';
import {
  flattenNodes,
  getExtensions,
  getModeValue,
  isMonotonicBezier,
  makeProof,
  parseBezier,
  parseDurationMs,
  parseSpringParams,
  toTokenName,
  verifyDurationBounds,
  verifyReducedCompleteness,
  verifySpatialBounds,
  type CubicBezierTuple,
  type JsonObject,
} from './motion-proof-checks.js';

export type { CubicBezierTuple } from './motion-proof-checks.js';

export interface SolvedSpringToken {
  readonly name: TokenName;
  readonly path: string;
  readonly key: string;
  readonly durationToken?: TokenName | undefined;
  readonly params: SpringParams;
  readonly solution: SpringSolution;
  readonly fallbackBezier: CubicBezierTuple;
  readonly reducedBezier: CubicBezierTuple;
  readonly noneBezier: CubicBezierTuple;
}

export interface MotionProofResult {
  readonly proofs: readonly MotionProofMeasurement[];
  readonly springs: ReadonlyMap<TokenName, SolvedSpringToken>;
}

const SPRING_EXTENSION = 'bound.spring';
const SPRING_DURATION_OF_EXTENSION = 'bound.springDurationOf';

/** Classifies a motion token by its DTCG path and whether it carries spring physics. */
export function motionTokenKindOf(dottedPath: string, hasSpring: boolean): MotionTokenKind {
  if (hasSpring) return 'spring';
  if (dottedPath.startsWith('duration.')) return 'duration';
  if (dottedPath.startsWith('ease.')) return 'ease';
  if (dottedPath.startsWith('motion.distance-')) return 'distance';
  if (dottedPath === 'motion.scale-enter') return 'scale';
  if (dottedPath === 'motion.enabled') return 'flag';
  throw new Error(`Unable to classify motion token kind for "${dottedPath}".`);
}

/**
 * Validates all 8 Bound UI motion governance invariants and enforces a strict 1-to-1
 * `bound.springDurationOf` bijection against the analytical ODE solver.
 */
export function proveMotionTokens(
  rawMotionTree: JsonObject,
  bounds: MotionBounds = DEFAULT_MOTION_BOUNDS,
): MotionProofResult {
  const nodes = flattenNodes(rawMotionTree);
  const durationMs = (tokenPath: string): number | null => {
    const node = nodes.get(tokenPath);
    return node === undefined ? null : parseDurationMs(node.$value);
  };

  const springsByPath = new Map<string, SolvedSpringToken>();
  const springInvalidReasons: string[] = [];
  const springPaths: string[] = [];

  for (const [tokenPath, node] of nodes) {
    const ext = getExtensions(node);
    if (!(SPRING_EXTENSION in ext)) continue;
    springPaths.push(tokenPath);
    const params = parseSpringParams(ext[SPRING_EXTENSION]);
    if (params === null || params.stiffness <= 0 || params.damping <= 0 || params.mass <= 0) {
      springInvalidReasons.push(`${tokenPath} has non-positive or malformed bound.spring params.`);
      continue;
    }
    const fallbackBezier = parseBezier(node.$value);
    const reducedBezier = parseBezier(getModeValue(node, 'reduced'));
    const noneBezier = parseBezier(getModeValue(node, 'none'));
    if (fallbackBezier === null || reducedBezier === null || noneBezier === null) {
      springInvalidReasons.push(`${tokenPath} must declare valid 4-number cubicBezier values.`);
      continue;
    }
    springsByPath.set(tokenPath, {
      name: toTokenName(tokenPath),
      path: tokenPath,
      key: tokenPath.replace(/^ease\./, ''),
      params,
      solution: solveSpring(params),
      fallbackBezier,
      reducedBezier,
      noneBezier,
    });
  }

  // Enforce strict 1-to-1 bijection between bound.spring tokens and bound.springDurationOf locks.
  const durationPathBySpring = new Map<string, string>();
  const durationTokenBySpring = new Map<string, TokenName>();
  for (const [tokenPath, node] of nodes) {
    const ext = getExtensions(node);
    if (!(SPRING_DURATION_OF_EXTENSION in ext)) continue;
    const targetPath = ext[SPRING_DURATION_OF_EXTENSION];
    if (typeof targetPath !== 'string' || targetPath.length === 0) {
      throw new Error(
        `${tokenPath} declares invalid ${SPRING_DURATION_OF_EXTENSION}: expected a spring token path.`,
      );
    }
    const targetNode = nodes.get(targetPath);
    if (targetNode === undefined) {
      throw new Error(
        `${tokenPath} declares ${SPRING_DURATION_OF_EXTENSION} "${targetPath}", which does not exist in motion.tokens.json.`,
      );
    }
    if (!(SPRING_EXTENSION in getExtensions(targetNode))) {
      throw new Error(
        `${tokenPath} declares ${SPRING_DURATION_OF_EXTENSION} "${targetPath}", but "${targetPath}" does not declare ${SPRING_EXTENSION}.`,
      );
    }
    const existingDuration = durationPathBySpring.get(targetPath);
    if (existingDuration !== undefined) {
      throw new Error(
        `${targetPath} is referenced by multiple ${SPRING_DURATION_OF_EXTENSION} tokens (${existingDuration} and ${tokenPath}); each spring must map 1-to-1 to a single duration token.`,
      );
    }
    const solved = springsByPath.get(targetPath);
    if (solved === undefined) {
      throw new Error(
        `${tokenPath} references spring "${targetPath}", which failed spring parameter parsing.`,
      );
    }
    const committedMs = parseDurationMs(node.$value);
    if (committedMs === null) {
      throw new Error(`${tokenPath} must declare a valid DTCG duration $value.`);
    }
    if (committedMs !== solved.solution.settlingMs) {
      throw new Error(
        `${tokenPath} is locked to ${targetPath} (${SPRING_DURATION_OF_EXTENSION}), whose analytical 1% settling time is ${solved.solution.settlingMs}ms, but committed $value is ${committedMs}ms. Update ${tokenPath} in motion.tokens.json to ${solved.solution.settlingMs}ms.`,
      );
    }
    durationPathBySpring.set(targetPath, tokenPath);
    durationTokenBySpring.set(targetPath, toTokenName(tokenPath));
  }

  for (const springPath of springPaths) {
    if (!durationTokenBySpring.has(springPath)) {
      throw new Error(
        `${springPath} declares ${SPRING_EXTENSION}, but no duration token references it via ${SPRING_DURATION_OF_EXTENSION}.`,
      );
    }
  }

  const springs = new Map<TokenName, SolvedSpringToken>();
  for (const [tokenPath, solved] of springsByPath) {
    const durationToken = durationTokenBySpring.get(tokenPath);
    springs.set(solved.name, {
      ...solved,
      ...(durationToken === undefined ? {} : { durationToken }),
    });
  }

  const fast = durationMs('duration.fast');
  const base = durationMs('duration.base');
  const slow = durationMs('duration.slow');
  const springSnappy = durationMs('duration.spring-snappy');
  const springDur = durationMs('duration.spring');
  const stagger = durationMs('duration.stagger');

  const interactivePaths = [
    'duration.fast',
    'duration.base',
    'duration.slow',
    'duration.spring-snappy',
    'duration.spring',
  ];
  const allMonotonicDefined =
    fast !== null && base !== null && slow !== null && springSnappy !== null && springDur !== null;
  const monotonicOk =
    allMonotonicDefined &&
    fast >= 0 &&
    fast <= base &&
    base <= slow &&
    fast <= springSnappy &&
    springSnappy <= springDur;

  const autofixValues = [fast, base, slow];
  const autofixDefined = autofixValues.every((v): v is number => v !== null);
  const nonZeroAutofix = autofixValues.filter((v): v is number => v !== null && v > 0);
  const autofixDistinct = autofixDefined && new Set(nonZeroAutofix).size === nonZeroAutofix.length;

  const underdampedFailures: string[] = [...springInvalidReasons];
  let minZeta = Infinity;
  let maxOvershoot = 0;
  for (const [tokenPath, solved] of springsByPath) {
    if (solved.solution.dampingRatio < minZeta) minZeta = solved.solution.dampingRatio;
    if (solved.solution.overshootPercent > maxOvershoot) {
      maxOvershoot = solved.solution.overshootPercent;
    }
    if (solved.solution.dampingRatio < bounds.minDampingRatio) {
      underdampedFailures.push(
        `${tokenPath} zeta=${solved.solution.dampingRatio.toFixed(4)} < ${bounds.minDampingRatio.toFixed(2)}`,
      );
    }
    if (solved.solution.capped) {
      underdampedFailures.push(`${tokenPath} settling exceeded ${MAX_SETTLING_MS}ms cap`);
    }
  }
  const springFloorOk = springPaths.length > 0 && underdampedFailures.length === 0;

  const cascadeMs =
    stagger !== null && springDur !== null ? stagger * CASCADE_GAPS + springDur : null;
  const staggerOk =
    stagger !== null &&
    stagger >= 0 &&
    stagger <= bounds.maxStaggerMs &&
    cascadeMs !== null &&
    cascadeMs <= bounds.maxCascadeMs;

  const bezierPaths: string[] = [];
  const bezierErrors: string[] = [];
  for (const [tokenPath, node] of nodes) {
    if (node.$type !== 'cubicBezier') continue;
    bezierPaths.push(tokenPath);
    const tuple = parseBezier(node.$value);
    if (tuple === null) {
      bezierErrors.push(`${tokenPath} is not a 4-number cubicBezier tuple`);
    } else if (!isMonotonicBezier(tuple)) {
      bezierErrors.push(`${tokenPath} [${tuple.join(', ')}] has coordinates outside [0, 1]`);
    }
  }
  const bezierOk = bezierPaths.length > 0 && bezierErrors.length === 0;

  const proofs: MotionProofMeasurement[] = [
    makeProof(
      'duration-monotonicity',
      'Interactive durations are non-negative and monotonically ordered (0 <= fast <= base <= slow and fast <= spring-snappy <= spring).',
      monotonicOk,
      allMonotonicDefined
        ? `fast=${fast}ms, base=${base}ms, slow=${slow}ms, spring-snappy=${springSnappy}ms, spring=${springDur}ms.`
        : 'One or more required interactive duration tokens are missing or invalid.',
      interactivePaths,
    ),
    makeProof(
      'interactive-autofix-distinct',
      'Non-zero autofix allowlist durations (fast, base, slow) are pairwise distinct for deterministic lint autofix.',
      autofixDistinct,
      autofixDefined
        ? `Allowlist values: fast=${fast}ms, base=${base}ms, slow=${slow}ms.`
        : 'Missing fast, base, or slow duration token.',
      ['duration.fast', 'duration.base', 'duration.slow'],
    ),
    verifyDurationBounds(nodes, bounds),
    makeProof(
      'spring-damping-floor',
      `Every spring uses positive parameters and maintains damping ratio zeta >= ${bounds.minDampingRatio.toFixed(2)}.`,
      springFloorOk,
      springFloorOk
        ? `${springPaths.length} springs verified; minimum zeta=${minZeta.toFixed(4)}, max overshoot=${maxOvershoot.toFixed(2)}%.`
        : springPaths.length === 0
          ? 'No spring tokens found in motion.tokens.json.'
          : underdampedFailures.join('; '),
      springPaths.length > 0 ? springPaths : ['ease.spring'],
    ),
    makeProof(
      'stagger-cascade-budget',
      `Per-item stagger stays at or below ${bounds.maxStaggerMs}ms and a 5-item spring cascade stays within ${bounds.maxCascadeMs}ms.`,
      staggerOk,
      stagger !== null && cascadeMs !== null
        ? `stagger=${stagger}ms (limit ${bounds.maxStaggerMs}ms), 5-item cascade=${cascadeMs}ms (limit ${bounds.maxCascadeMs}ms).`
        : 'Missing duration.stagger or duration.spring.',
      ['duration.stagger', 'duration.spring'],
    ),
    verifySpatialBounds(nodes, bounds),
    makeProof(
      'bezier-validity',
      'All cubic-bezier easings and spring fallback curves stay strictly within [0, 1] for x1, y1, x2, y2.',
      bezierOk,
      bezierOk
        ? `${bezierPaths.length} cubic-bezier tokens verified monotonic in [0, 1].`
        : bezierErrors.join('; ') || 'No cubicBezier tokens found.',
      bezierPaths.length > 0 ? bezierPaths : ['ease.standard'],
    ),
    verifyReducedCompleteness(nodes, bounds),
  ];

  return { proofs, springs };
}
