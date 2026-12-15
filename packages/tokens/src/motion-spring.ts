export interface SpringParams {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
}

export interface SpringSolution {
  readonly dampingRatio: number;
  readonly overshootPercent: number;
  readonly t90Ms: number;
  readonly settlingMs: number;
  readonly capped: boolean;
  readonly cssLinear: string;
  readonly stopCount: number;
  readonly rawBytes: number;
  readonly sample: (tSec: number) => number;
}

export interface SpringTiming {
  readonly dampingRatio: number;
  readonly settlingMs: number;
  readonly capped: boolean;
}

const CRITICAL_EPS = 1e-6;
const SETTLE_THRESHOLD = 0.01;
const SCAN_STEP_SEC = 0.0002;
const MAX_SCAN_SEC = 3.0;
export const MAX_SETTLING_MS = 3000;
const LINEAR_SAMPLE_COUNT = 200;
const RDP_EPS = 0.002;

interface SamplePoint {
  readonly u: number;
  readonly y: number;
}

interface OscillatorModel {
  readonly zeta: number;
  readonly isUnderdamped: boolean;
  readonly wd: number;
  readonly decay: number;
  readonly sample: (tSec: number) => number;
}

function assertPositiveFinite(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(
      `Spring parameter "${name}" must be a positive finite number, got ${value}.`,
    );
  }
}

function formatNumber(value: number, decimals: number): string {
  const text = value.toFixed(decimals).replace(/\.?0+$/, '');
  return text === '-0' ? '0' : text;
}

function buildOscillator(params: SpringParams): OscillatorModel {
  const { stiffness: k, damping: c, mass: m } = params;
  assertPositiveFinite('stiffness', k);
  assertPositiveFinite('damping', c);
  assertPositiveFinite('mass', m);

  const w0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  const isCritical = Math.abs(zeta - 1) < CRITICAL_EPS;
  const isUnderdamped = !isCritical && zeta < 1;

  if (isCritical) {
    return {
      zeta,
      isUnderdamped: false,
      wd: 0,
      decay: w0,
      sample: (tSec: number): number => {
        if (tSec <= 0) return 0;
        return 1 - Math.exp(-w0 * tSec) * (1 + w0 * tSec);
      },
    };
  }

  if (isUnderdamped) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const decay = zeta * w0;
    const sinCoeff = decay / wd;
    return {
      zeta,
      isUnderdamped: true,
      wd,
      decay,
      sample: (tSec: number): number => {
        if (tSec <= 0) return 0;
        return 1 - Math.exp(-decay * tSec) * (Math.cos(wd * tSec) + sinCoeff * Math.sin(wd * tSec));
      },
    };
  }

  const s = Math.sqrt(zeta * zeta - 1);
  const alpha1 = w0 * (zeta - s);
  const alpha2 = w0 * (zeta + s);
  const denom = 2 * s;
  const c1 = (zeta + s) / denom;
  const c2 = (zeta - s) / denom;
  return {
    zeta,
    isUnderdamped: false,
    wd: 0,
    decay: alpha1,
    sample: (tSec: number): number => {
      if (tSec <= 0) return 0;
      return 1 - (c1 * Math.exp(-alpha1 * tSec) - c2 * Math.exp(-alpha2 * tSec));
    },
  };
}

function underdampedScanSteps(model: OscillatorModel, maxSteps: number): number {
  const envelopeSec = Math.log(100 / Math.sqrt(1 - model.zeta * model.zeta)) / model.decay;
  if (Number.isFinite(envelopeSec) && envelopeSec > 0) {
    return Math.min(maxSteps, Math.ceil((envelopeSec + SCAN_STEP_SEC * 2) / SCAN_STEP_SEC));
  }
  return maxSteps;
}

function isFutureExtremumUnsettled(model: OscillatorModel): boolean {
  if (!model.isUnderdamped) return false;
  const tExt = Math.ceil((MAX_SCAN_SEC * model.wd) / Math.PI) * (Math.PI / model.wd);
  return Math.exp(-model.decay * tExt) > SETTLE_THRESHOLD;
}

/**
 * Fast exact settling-time probe without CSS `linear()` compilation. Uses O(1) capped detection,
 * binary search for monotonic curves, and backward envelope scanning for underdamped curves so
 * remediation search matches `solveSpring` bit-for-bit at minimal CPU cost.
 */
export function measureSpringTiming(params: SpringParams): SpringTiming {
  const model = buildOscillator(params);
  const maxSteps = Math.round(MAX_SCAN_SEC / SCAN_STEP_SEC);

  if (
    isFutureExtremumUnsettled(model) ||
    Math.abs(model.sample(MAX_SCAN_SEC) - 1) > SETTLE_THRESHOLD
  ) {
    return { dampingRatio: model.zeta, settlingMs: MAX_SETTLING_MS, capped: true };
  }

  let lastUnsettledStep = 0;
  if (!model.isUnderdamped) {
    let lo = 0;
    let hi = maxSteps;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (Math.abs(model.sample(mid * SCAN_STEP_SEC) - 1) > SETTLE_THRESHOLD) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    lastUnsettledStep = lo;
  } else {
    const scanSteps = underdampedScanSteps(model, maxSteps);
    for (let i = scanSteps; i >= 0; i -= 1) {
      if (Math.abs(model.sample(i * SCAN_STEP_SEC) - 1) > SETTLE_THRESHOLD) {
        lastUnsettledStep = i;
        break;
      }
    }
  }

  const lastUnsettledSec = lastUnsettledStep * SCAN_STEP_SEC;
  const capped = lastUnsettledSec >= MAX_SCAN_SEC - SCAN_STEP_SEC * 0.5;
  const settlingMs = capped
    ? MAX_SETTLING_MS
    : Math.max(10, Math.round((lastUnsettledSec * 1000) / 10) * 10);
  return { dampingRatio: model.zeta, settlingMs, capped };
}

/**
 * Compiles an analytical spring response over `[0, settlingSec]` into a compact CSS `linear()`
 * timing function via vertical-error Ramer-Douglas-Peucker simplification while locking endpoints
 * and all local extrema.
 */
function compileCssLinear(
  sample: (tSec: number) => number,
  settlingSec: number,
): { readonly cssLinear: string; readonly stopCount: number; readonly rawBytes: number } {
  const points: SamplePoint[] = [];
  const lastIndex = LINEAR_SAMPLE_COUNT - 1;
  for (let i = 0; i < LINEAR_SAMPLE_COUNT; i += 1) {
    const u = i / lastIndex;
    const y = i === 0 ? 0 : i === lastIndex ? 1 : sample(u * settlingSec);
    points.push({ u, y });
  }

  const locked: number[] = [0];
  for (let i = 1; i < lastIndex; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];
    if (prev === undefined || curr === undefined || next === undefined) continue;
    const isPeak = curr.y > prev.y && curr.y >= next.y;
    const isTrough = curr.y < prev.y && curr.y <= next.y;
    if (
      (isPeak || isTrough) &&
      (Math.abs(curr.y - prev.y) > 1e-7 || Math.abs(curr.y - next.y) > 1e-7)
    ) {
      locked.push(i);
    }
  }
  locked.push(lastIndex);

  const keep = new Set<number>(locked);

  function simplifySegment(startIdx: number, endIdx: number): void {
    if (endIdx - startIdx <= 1) return;
    const startPt = points[startIdx];
    const endPt = points[endIdx];
    if (startPt === undefined || endPt === undefined) return;
    const spanU = endPt.u - startPt.u;
    if (spanU <= 0) return;

    let maxErr = -1;
    let splitIdx = -1;
    for (let i = startIdx + 1; i < endIdx; i += 1) {
      const pt = points[i];
      if (pt === undefined) continue;
      const frac = (pt.u - startPt.u) / spanU;
      const interp = startPt.y + frac * (endPt.y - startPt.y);
      const err = Math.abs(pt.y - interp);
      if (err > maxErr) {
        maxErr = err;
        splitIdx = i;
      }
    }
    if (maxErr > RDP_EPS && splitIdx !== -1) {
      keep.add(splitIdx);
      simplifySegment(startIdx, splitIdx);
      simplifySegment(splitIdx, endIdx);
    }
  }

  for (let i = 0; i < locked.length - 1; i += 1) {
    const a = locked[i];
    const b = locked[i + 1];
    if (a !== undefined && b !== undefined) {
      simplifySegment(a, b);
    }
  }

  const sortedIndices = [...keep].sort((a, b) => a - b);
  const stops: string[] = ['0'];
  let prevPct = '0';
  for (let i = 1; i < sortedIndices.length - 1; i += 1) {
    const idx = sortedIndices[i];
    if (idx === undefined) continue;
    const pt = points[idx];
    if (pt === undefined) continue;
    const pct = formatNumber(pt.u * 100, 1);
    if (pct === '0' || pct === '100' || pct === prevPct) continue;
    prevPct = pct;
    stops.push(`${formatNumber(pt.y, 4)} ${pct}%`);
  }
  stops.push('1');

  const cssLinear = `linear(${stops.join(', ')})`;
  return {
    cssLinear,
    stopCount: stops.length,
    rawBytes: cssLinear.length,
  };
}

/**
 * Exact closed-form step response solver for a 1D damped harmonic oscillator starting at
 * `x(0) = 0, v(0) = 0` toward target `1`.
 */
export function solveSpring(params: SpringParams): SpringSolution {
  const model = buildOscillator(params);
  const { zeta, isUnderdamped, sample } = model;

  const overshootPercent = isUnderdamped
    ? 100 * Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta))
    : 0;

  // Underdamped envelope `exp(-zeta*w0*t) / sqrt(1-zeta^2)` upper-bounds displacement error,
  // so scanning past the envelope crossing cannot find any later unsettled point.
  const maxSteps = Math.round(MAX_SCAN_SEC / SCAN_STEP_SEC);
  const scanSteps = isUnderdamped ? underdampedScanSteps(model, maxSteps) : maxSteps;

  let lastUnsettledSec = 0;
  let t90Ms: number | null = null;
  for (let i = 0; i <= scanSteps; i += 1) {
    const t = i * SCAN_STEP_SEC;
    const x = sample(t);
    if (t90Ms === null && x >= 0.9) {
      t90Ms = Math.round(t * 1000);
    }
    if (Math.abs(x - 1) > SETTLE_THRESHOLD) {
      lastUnsettledSec = t;
    } else if (!isUnderdamped && t90Ms !== null) {
      // Critically damped and overdamped step responses are strictly monotonic.
      break;
    }
  }

  // For underdamped springs, extrema occur at integer multiples of pi / wd with exact error
  // exp(-decay * tExt). Check the first extremum at or after MAX_SCAN_SEC so a zero crossing
  // right at t = 3.0s cannot mask a subsequent unsettled lobe.
  const capped =
    Math.abs(sample(MAX_SCAN_SEC) - 1) > SETTLE_THRESHOLD ||
    lastUnsettledSec >= MAX_SCAN_SEC - SCAN_STEP_SEC * 0.5 ||
    isFutureExtremumUnsettled(model);
  const settlingMs = capped
    ? MAX_SETTLING_MS
    : Math.max(10, Math.round((lastUnsettledSec * 1000) / 10) * 10);
  const resolvedT90Ms = t90Ms ?? MAX_SETTLING_MS;

  const { cssLinear, stopCount, rawBytes } = compileCssLinear(sample, settlingMs / 1000);

  return {
    dampingRatio: zeta,
    overshootPercent,
    t90Ms: resolvedT90Ms,
    settlingMs,
    capped,
    cssLinear,
    stopCount,
    rawBytes,
    sample,
  };
}
