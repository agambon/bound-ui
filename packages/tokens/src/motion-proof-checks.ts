import type { MotionProofId, MotionProofMeasurement, TokenName } from './index.js';
import {
  FULL_AMBIENT_MIN_MS,
  FULL_SPINNER_MIN_MS,
  REDUCED_CROSSFADE_MAX_MS,
  REDUCED_SPINNER_MIN_MS,
  type MotionBounds,
  type SpringParams,
} from './motion-solver.js';

export type JsonObject = Record<string, unknown>;
export type CubicBezierTuple = readonly [number, number, number, number];

export const MODES_EXTENSION = 'bound.modes';

interface DurationExceptionRule {
  readonly minFullMs?: number;
  readonly maxFullMs?: number;
  readonly minReducedMs?: number;
  readonly maxReducedMs?: number;
  readonly exactReducedMs?: number;
  readonly exactNoneMs: number;
}

export const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function toTokenName(dottedPath: string): TokenName {
  return `--bound-${dottedPath.replace(/\./g, '-')}` as TokenName;
}

export function flattenNodes(
  tree: JsonObject,
  at: readonly string[] = [],
  out = new Map<string, JsonObject>(),
): Map<string, JsonObject> {
  for (const [key, node] of Object.entries(tree)) {
    if (key.startsWith('$') || !isObject(node)) continue;
    if ('$value' in node) out.set([...at, key].join('.'), node);
    else flattenNodes(node, [...at, key], out);
  }
  return out;
}

export function parseDurationMs(value: unknown): number | null {
  if (!isObject(value) || typeof value.value !== 'number' || !Number.isFinite(value.value)) {
    return null;
  }
  if (value.unit === 'ms') return value.value;
  return value.unit === 's' ? value.value * 1000 : null;
}

export function parsePxDimension(value: unknown): number | null {
  if (!isObject(value) || typeof value.value !== 'number' || !Number.isFinite(value.value)) {
    return null;
  }
  return value.unit === 'px' ? value.value : null;
}

export function parseNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function parseBezier(value: unknown): CubicBezierTuple | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  const [x1, y1, x2, y2] = value as unknown[];
  const coords = [x1, y1, x2, y2];
  if (!coords.every((n): n is number => typeof n === 'number' && Number.isFinite(n))) return null;
  return [x1 as number, y1 as number, x2 as number, y2 as number];
}

export function isMonotonicBezier([x1, y1, x2, y2]: CubicBezierTuple): boolean {
  return x1 >= 0 && x1 <= 1 && x2 >= 0 && x2 <= 1 && y1 >= 0 && y1 <= 1 && y2 >= 0 && y2 <= 1;
}

export function parseSpringParams(value: unknown): SpringParams | null {
  if (!isObject(value)) return null;
  const stiffness = parseNumber(value.stiffness);
  const damping = parseNumber(value.damping);
  const mass = parseNumber(value.mass);
  if (stiffness === null || damping === null || mass === null) return null;
  return { stiffness, damping, mass };
}

export const getExtensions = (node: JsonObject): JsonObject =>
  isObject(node.$extensions) ? node.$extensions : {};

export function getModeValue(node: JsonObject, mode: 'reduced' | 'none'): unknown {
  const modes = getExtensions(node)[MODES_EXTENSION];
  return isObject(modes) ? modes[mode] : undefined;
}

export function makeProof(
  id: MotionProofId,
  description: string,
  passed: boolean,
  detail: string,
  tokenPaths: readonly string[],
): MotionProofMeasurement {
  return { id, description, passed, detail, tokens: tokenPaths.map(toTokenName) };
}

/** Explicit exception table for non-zero-in-reduced and continuous ambient duration tokens. */
function buildDurationExceptions(
  bounds: MotionBounds,
): Readonly<Record<string, DurationExceptionRule>> {
  return {
    'duration.crossfade': {
      minFullMs: 0,
      maxFullMs: bounds.maxSettlingMs,
      minReducedMs: 0,
      maxReducedMs: REDUCED_CROSSFADE_MAX_MS,
      exactNoneMs: 0,
    },
    'duration.spinner': {
      minFullMs: FULL_SPINNER_MIN_MS,
      minReducedMs: REDUCED_SPINNER_MIN_MS,
      exactNoneMs: 0,
    },
    'duration.ambient': {
      minFullMs: FULL_AMBIENT_MIN_MS,
      exactReducedMs: 0,
      exactNoneMs: 0,
    },
  };
}

const REQUIRED_INTERACTIVE_DURATIONS: readonly string[] = [
  'duration.fast',
  'duration.base',
  'duration.slow',
  'duration.spring-snappy',
  'duration.spring',
];

/**
 * Default-deny full-mode duration proof: every duration token not listed in the explicit
 * spinner/ambient exception table must stay within `[0, bounds.maxSettlingMs]`, while spinner
 * (`>= 400ms`) and ambient (`>= 800ms`) enforce their calm cycle floors.
 */
export function verifyDurationBounds(
  nodes: ReadonlyMap<string, JsonObject>,
  bounds: MotionBounds,
): MotionProofMeasurement {
  const exceptions = buildDurationExceptions(bounds);
  const errors: string[] = [];
  const checkedPaths = new Set<string>(REQUIRED_INTERACTIVE_DURATIONS);
  let maxInteractive = 0;

  for (const requiredPath of REQUIRED_INTERACTIVE_DURATIONS) {
    if (!nodes.has(requiredPath)) {
      errors.push(`${requiredPath} is missing`);
    }
  }

  for (const [tokenPath, node] of nodes) {
    if (!tokenPath.startsWith('duration.') && node.$type !== 'duration') continue;
    checkedPaths.add(tokenPath);
    const fullMs = parseDurationMs(node.$value);
    if (fullMs === null || fullMs < 0) {
      errors.push(`${tokenPath} must declare a non-negative duration`);
      continue;
    }

    const rule = exceptions[tokenPath];
    if (rule !== undefined) {
      if (rule.minFullMs !== undefined && fullMs < rule.minFullMs) {
        errors.push(`${tokenPath}=${fullMs}ms < ${rule.minFullMs}ms floor`);
      }
      if (rule.maxFullMs !== undefined && fullMs > rule.maxFullMs) {
        errors.push(`${tokenPath}=${fullMs}ms > ${rule.maxFullMs}ms ceiling`);
      }
      if (rule.maxFullMs !== undefined && fullMs > maxInteractive) {
        maxInteractive = fullMs;
      }
    } else {
      if (fullMs > bounds.maxSettlingMs) {
        errors.push(`${tokenPath}=${fullMs}ms > ${bounds.maxSettlingMs}ms ceiling`);
      }
      if (fullMs > maxInteractive) {
        maxInteractive = fullMs;
      }
    }
  }

  return makeProof(
    'interactive-settling-ceiling',
    `All non-ambient durations stay at or below ${bounds.maxSettlingMs}ms, while spinner (>= ${FULL_SPINNER_MIN_MS}ms) and ambient (>= ${FULL_AMBIENT_MIN_MS}ms) enforce calm cycle floors.`,
    errors.length === 0,
    errors.length === 0
      ? `Peak bounded duration is ${maxInteractive}ms (ceiling ${bounds.maxSettlingMs}ms); continuous cycle floors verified.`
      : errors.join('; '),
    [...checkedPaths],
  );
}

/**
 * Default-deny spatial displacement proof: every `motion.distance-*` token must use `px` and stay
 * within bounds (`distance-sm <= maxDistanceSmPx`, all others `<= maxDistanceMdPx`), and
 * `motion.scale-enter` must stay within `[minScaleEnter, 1.0]`.
 */
export function verifySpatialBounds(
  nodes: ReadonlyMap<string, JsonObject>,
  bounds: MotionBounds,
): MotionProofMeasurement {
  const errors: string[] = [];
  const distancePaths: string[] = [];

  for (const [tokenPath, node] of nodes) {
    if (!tokenPath.startsWith('motion.distance-')) continue;
    distancePaths.push(tokenPath);
    const px = parsePxDimension(node.$value);
    if (px === null || px < 0) {
      errors.push(`${tokenPath} must be a non-negative px dimension`);
      continue;
    }
    const maxPx =
      tokenPath === 'motion.distance-sm' ? bounds.maxDistanceSmPx : bounds.maxDistanceMdPx;
    if (px > maxPx) {
      errors.push(`${tokenPath}=${px}px exceeds ${maxPx}px limit`);
    }
  }

  const distSm = parsePxDimension(nodes.get('motion.distance-sm')?.$value);
  const distMd = parsePxDimension(nodes.get('motion.distance-md')?.$value);
  const scaleEnter = parseNumber(nodes.get('motion.scale-enter')?.$value);

  if (distSm === null) errors.push('motion.distance-sm is missing or not in px');
  if (distMd === null) errors.push('motion.distance-md is missing or not in px');
  if (distSm !== null && distMd !== null && distSm > distMd) {
    errors.push(`motion.distance-sm (${distSm}px) exceeds motion.distance-md (${distMd}px)`);
  }
  if (scaleEnter === null || scaleEnter < bounds.minScaleEnter || scaleEnter > 1) {
    errors.push(
      `motion.scale-enter (${String(scaleEnter)}) must stay in [${bounds.minScaleEnter.toFixed(2)}, 1.0]`,
    );
  }

  const tokenPaths = [
    ...new Set([
      'motion.distance-sm',
      'motion.distance-md',
      ...distancePaths,
      'motion.scale-enter',
    ]),
  ];
  return makeProof(
    'spatial-displacement-bounds',
    `Every motion.distance-* token stays bounded in px (distance-sm <= ${bounds.maxDistanceSmPx}px, all others <= ${bounds.maxDistanceMdPx}px) and scale-enter stays in [${bounds.minScaleEnter.toFixed(2)}, 1.0].`,
    errors.length === 0,
    errors.length === 0
      ? `Verified ${distancePaths.length} distance tokens (distance-sm=${distSm}px, distance-md=${distMd}px) and scale-enter=${scaleEnter}.`
      : errors.join('; '),
    tokenPaths,
  );
}

/**
 * Default-deny reduced and none motion proof: every duration token not explicitly exempted collapses
 * to 0ms in both reduced and none modes, every motion.distance-* collapses to 0px, scale-enter locks
 * to 1, motion.enabled locks to 0, and every easing provides monotonic cubicBezier fallbacks.
 */
export function verifyReducedCompleteness(
  nodes: ReadonlyMap<string, JsonObject>,
  bounds: MotionBounds,
): MotionProofMeasurement {
  const exceptions = buildDurationExceptions(bounds);
  const allMotionPaths = [...nodes.keys()];
  const reducedErrors: string[] = [];

  for (const [tokenPath, node] of nodes) {
    const reduced = getModeValue(node, 'reduced');
    const none = getModeValue(node, 'none');
    if (reduced === undefined) {
      reducedErrors.push(`${tokenPath} missing bound.modes.reduced`);
      continue;
    }
    if (none === undefined) {
      reducedErrors.push(`${tokenPath} missing bound.modes.none`);
      continue;
    }

    if (tokenPath.startsWith('duration.') || node.$type === 'duration') {
      const rule = exceptions[tokenPath];
      if (rule !== undefined) {
        const rMs = parseDurationMs(reduced);
        if (rule.exactReducedMs !== undefined) {
          if (rMs !== rule.exactReducedMs) {
            reducedErrors.push(`${tokenPath} reduced must be ${rule.exactReducedMs}ms`);
          }
        } else if (
          rMs === null ||
          (rule.minReducedMs !== undefined && rMs < rule.minReducedMs) ||
          (rule.maxReducedMs !== undefined && rMs > rule.maxReducedMs)
        ) {
          const rangeText =
            rule.maxReducedMs !== undefined
              ? `in [${rule.minReducedMs ?? 0}, ${rule.maxReducedMs}ms]`
              : `>= ${rule.minReducedMs ?? 0}ms`;
          reducedErrors.push(`${tokenPath} reduced must be ${rangeText}`);
        }
        if (parseDurationMs(none) !== rule.exactNoneMs) {
          reducedErrors.push(`${tokenPath} none must be ${rule.exactNoneMs}ms`);
        }
      } else {
        if (parseDurationMs(reduced) !== 0) reducedErrors.push(`${tokenPath} reduced must be 0ms`);
        if (parseDurationMs(none) !== 0) reducedErrors.push(`${tokenPath} none must be 0ms`);
      }
    } else if (tokenPath.startsWith('motion.distance-')) {
      if (parsePxDimension(reduced) !== 0) reducedErrors.push(`${tokenPath} reduced must be 0px`);
      if (parsePxDimension(none) !== 0) reducedErrors.push(`${tokenPath} none must be 0px`);
    } else if (tokenPath === 'motion.scale-enter') {
      if (parseNumber(reduced) !== 1) reducedErrors.push(`${tokenPath} reduced must be 1`);
      if (parseNumber(none) !== 1) reducedErrors.push(`${tokenPath} none must be 1`);
    } else if (tokenPath === 'motion.enabled') {
      if (parseNumber(reduced) !== 0) reducedErrors.push(`${tokenPath} reduced must be 0`);
      if (parseNumber(none) !== 0) reducedErrors.push(`${tokenPath} none must be 0`);
    } else if (tokenPath.startsWith('ease.') || node.$type === 'cubicBezier') {
      const rTuple = parseBezier(reduced);
      const nTuple = parseBezier(none);
      if (rTuple === null || !isMonotonicBezier(rTuple)) {
        reducedErrors.push(`${tokenPath} reduced must be a monotonic cubicBezier in [0, 1]`);
      }
      if (nTuple === null || !isMonotonicBezier(nTuple)) {
        reducedErrors.push(`${tokenPath} none must be a monotonic cubicBezier in [0, 1]`);
      }
    } else {
      reducedErrors.push(`${tokenPath} has no explicit default-deny reduced-motion rule`);
    }
  }

  return makeProof(
    'reduced-motion-completeness',
    'Every motion token defines valid reduced and none modes with default-deny zeroed durations, collapsed spatial motion, calm spinner slowdown, and monotonic fallbacks.',
    reducedErrors.length === 0,
    reducedErrors.length === 0
      ? `All ${allMotionPaths.length} motion tokens define valid reduced and none modes.`
      : reducedErrors.join('; '),
    allMotionPaths,
  );
}
