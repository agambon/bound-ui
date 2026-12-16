import type valueParser from 'postcss-value-parser';
import { meaningfulNodes, varFirstName } from './css-governance.js';
import { compareCodeUnits } from './findings.js';
import type { LintRuleContext } from './index.js';
import { varFallbackNodes } from './values.js';

export const MOTION_MATH_FUNCTIONS: ReadonlySet<string> = new Set(['calc', 'min', 'max', 'clamp']);

const PLAIN_SIGNED_NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

const INTERACTION_ALLOWLIST_SUFFIXES = ['fast', 'base', 'slow'] as const;

/**
 * Fallback duration values in milliseconds mirroring `@boundui/tokens/manifest` for names-only
 * manifests. A parity test pins this table to the built manifest so the two cannot drift.
 */
export const DEFAULT_DURATION_SUGGESTION_MS: readonly {
  readonly suffix: string;
  readonly ms: number;
}[] = [
  { suffix: 'stagger', ms: 40 },
  { suffix: 'fast', ms: 120 },
  { suffix: 'crossfade', ms: 120 },
  { suffix: 'base', ms: 200 },
  { suffix: 'spring-snappy', ms: 280 },
  { suffix: 'slow', ms: 320 },
  { suffix: 'spring', ms: 330 },
  { suffix: 'spinner', ms: 700 },
  { suffix: 'ambient', ms: 1400 },
];

export interface DurationTokenResolution {
  /** Token name such as `--bound-duration-base`, when a candidate exists. */
  readonly tokenName: string | undefined;
  /** True only for an exact positive ms match against the distinct 3-token interaction allowlist. */
  readonly fixable: boolean;
}

/**
 * Resolves a raw millisecond duration against the token registry. Autofix is enabled ONLY for
 * exact positive ms matches against `<prefix>duration-fast`, `<prefix>duration-base`, and
 * `<prefix>duration-slow` when resolved values are loaded and pairwise distinct.
 */
export function resolveDurationToken(
  ms: number,
  context: LintRuleContext,
): DurationTokenResolution {
  const prefix = `${context.tokenPrefix}duration-`;
  const allowlistNames = new Set<string>(
    INTERACTION_ALLOWLIST_SUFFIXES.map((suffix) => `${prefix}${suffix}`),
  );
  const loaded = context.tokenDurationMs;

  if (loaded && loaded.size > 0 && ms > 0) {
    const allowlistEntries: { readonly name: string; readonly ms: number }[] = [];
    for (const suffix of INTERACTION_ALLOWLIST_SUFFIXES) {
      const name = `${prefix}${suffix}`;
      if (!context.knownTokens.has(name)) continue;
      const value = loaded.get(name);
      if (value !== undefined) allowlistEntries.push({ name, ms: value });
    }
    const distinct =
      new Set(allowlistEntries.map((entry) => entry.ms)).size === allowlistEntries.length;
    if (distinct) {
      const exact = allowlistEntries.find((entry) => entry.ms === ms);
      if (exact) return { tokenName: exact.name, fixable: true };
    }
  }

  const target = Math.abs(ms);
  const candidates: { readonly name: string; readonly ms: number }[] = [];
  if (loaded && loaded.size > 0) {
    for (const [name, value] of loaded) {
      if (!name.startsWith(prefix) || !context.knownTokens.has(name) || value <= 0) continue;
      candidates.push({ name, ms: value });
    }
  } else {
    for (const entry of DEFAULT_DURATION_SUGGESTION_MS) {
      const name = `${prefix}${entry.suffix}`;
      if (context.knownTokens.has(name)) candidates.push({ name, ms: entry.ms });
    }
  }

  let best: { readonly name: string; readonly ms: number; readonly distance: number } | undefined;
  for (const candidate of candidates) {
    const distance = Math.abs(candidate.ms - target);
    if (!best) {
      best = { ...candidate, distance };
      continue;
    }
    if (distance < best.distance) {
      best = { ...candidate, distance };
      continue;
    }
    if (distance === best.distance) {
      const candAllow = allowlistNames.has(candidate.name);
      const bestAllow = allowlistNames.has(best.name);
      if (
        (candAllow && !bestAllow) ||
        (candAllow === bestAllow &&
          (candidate.ms < best.ms ||
            (candidate.ms === best.ms && compareCodeUnits(candidate.name, best.name) < 0)))
      ) {
        best = { ...candidate, distance };
      }
    }
  }
  return { tokenName: best?.name, fixable: false };
}

/** Picks a governed `<prefix>ease-*` token name as a suggestion for a raw timing function. */
export function resolveEasingTokenName(raw: string, context: LintRuleContext): string | undefined {
  const lower = raw.trim().toLowerCase();
  const pick = (...suffixes: string[]): string | undefined => {
    for (const suffix of suffixes) {
      const candidate = `${context.tokenPrefix}ease-${suffix}`;
      if (context.knownTokens.has(candidate)) return candidate;
    }
    return undefined;
  };
  if (lower === 'ease-out') return pick('enter', 'standard');
  if (lower === 'ease-in') return pick('exit', 'standard');
  if (lower === 'ease-in-out') return pick('in-out', 'standard');
  if (lower.startsWith('linear(')) return pick('spring', 'standard');
  if (lower.startsWith('cubic-bezier(')) {
    const nums = lower
      .slice('cubic-bezier('.length, -1)
      .split(',')
      .map((part) => Number(part.trim()));
    if (nums.length === 4 && nums.every(Number.isFinite)) {
      const key = nums.join(',');
      if (key === '0,0,0.2,1') return pick('enter', 'standard');
      if (key === '0.4,0,1,1') return pick('exit', 'standard');
      if (key === '0.42,0,0.58,1') return pick('in-out', 'standard');
    }
  }
  return pick('standard', 'enter', 'exit');
}

/** Splits value-parser nodes on top-level commas, returning meaningful nodes per segment. */
export function splitMotionCommas(nodes: readonly valueParser.Node[]): valueParser.Node[][] {
  const segments: valueParser.Node[][] = [];
  let current: valueParser.Node[] = [];
  for (const node of nodes) {
    if (node.type === 'div' && node.value === ',') {
      segments.push(meaningfulNodes(current));
      current = [];
    } else {
      current.push(node);
    }
  }
  segments.push(meaningfulNodes(current));
  return segments;
}

function isSoleDurationVarArg(arg: readonly valueParser.Node[], durationPrefix: string): boolean {
  if (arg.length !== 1) return false;
  const only = arg[0];
  if (only?.type !== 'function' || only.value.toLowerCase() !== 'var') return false;
  const name = varFirstName(only);
  return name !== undefined && name.startsWith(durationPrefix);
}

/**
 * True when a `min(...)` or `clamp(...)` expression caps its result with a direct
 * `<prefix>duration-*` token argument, keeping scaled stagger cascades bounded.
 */
export function isBoundedDurationMin(
  fnNode: valueParser.FunctionNode,
  durationPrefix: string,
): boolean {
  const fn = fnNode.value.toLowerCase();
  if (fn === 'min') {
    const args = splitMotionCommas(fnNode.nodes);
    return args.some((arg) => isSoleDurationVarArg(arg, durationPrefix));
  }
  if (fn === 'clamp') {
    const args = splitMotionCommas(fnNode.nodes);
    return (
      args.length === 3 && args[2] !== undefined && isSoleDurationVarArg(args[2], durationPrefix)
    );
  }
  return false;
}

function evalConstantFactor(node: valueParser.Node): number | undefined {
  if (node.type === 'word' && PLAIN_SIGNED_NUMBER_RE.test(node.value)) {
    const parsed = Number(node.value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (node.type === 'function' && (node.value === '' || node.value.toLowerCase() === 'calc')) {
    const inner = meaningfulNodes(node.nodes);
    if (inner.length === 1 && inner[0] !== undefined) {
      return evalConstantFactor(inner[0]);
    }
  }
  return undefined;
}

function splitAdditiveTerms(arg: readonly valueParser.Node[]): valueParser.Node[][] {
  const terms: valueParser.Node[][] = [];
  let current: valueParser.Node[] = [];
  for (const node of arg) {
    if (node.type === 'word' && (node.value === '+' || node.value === '-')) {
      if (current.length > 0) terms.push(current);
      current = [];
    } else {
      current.push(node);
    }
  }
  if (current.length > 0) terms.push(current);
  return terms;
}

/** True when any `var(...)` primary name in `nodes` starts with `durationPrefix`. */
export function nodesReferenceDurationToken(
  nodes: readonly valueParser.Node[],
  durationPrefix: string,
): boolean {
  for (const node of nodes) {
    if (node.type !== 'function') continue;
    const fn = node.value.toLowerCase();
    if (fn === 'var') {
      const name = varFirstName(node);
      if (name !== undefined && name.startsWith(durationPrefix)) return true;
    } else if (fn === '' || MOTION_MATH_FUNCTIONS.has(fn)) {
      if (nodesReferenceDurationToken(node.nodes, durationPrefix)) return true;
    }
  }
  return false;
}

/**
 * True when a math expression scales a `<prefix>duration-*` token up via a literal
 * multiplier strictly greater than 1 (or divides by a literal strictly between 0 and 1).
 */
export function hasScaledUpDurationMultiplier(
  fnNodes: readonly valueParser.Node[],
  durationPrefix: string,
): boolean {
  for (const arg of splitMotionCommas(fnNodes)) {
    for (const term of splitAdditiveTerms(arg)) {
      if (!nodesReferenceDurationToken(term, durationPrefix)) continue;
      for (let i = 0; i < term.length; i += 1) {
        const node = term[i];
        if (node?.type !== 'word') continue;
        if (node.value === '*') {
          const left = term[i - 1] ? evalConstantFactor(term[i - 1]!) : undefined;
          const right = term[i + 1] ? evalConstantFactor(term[i + 1]!) : undefined;
          if ((left !== undefined && left > 1) || (right !== undefined && right > 1)) {
            return true;
          }
        } else if (node.value === '/') {
          const right = term[i + 1] ? evalConstantFactor(term[i + 1]!) : undefined;
          if (right !== undefined && right > 0 && right < 1) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

/**
 * True when `meaningful[index]` is a multiplicative or divisive scalar operand in a math
 * term that already references a `<prefix>duration-*` token (such as `var(--i, 0)`).
 */
export function isScalarOperandInDurationMath(
  meaningful: readonly valueParser.Node[],
  index: number,
  durationPrefix: string,
): boolean {
  const prev = meaningful[index - 1];
  const next = meaningful[index + 1];
  const isMulOrDiv =
    (prev?.type === 'word' && (prev.value === '*' || prev.value === '/')) ||
    (next?.type === 'word' && next.value === '*');
  if (!isMulOrDiv) return false;

  let start = index;
  while (start > 0) {
    const cur = meaningful[start - 1];
    if (
      (cur?.type === 'div' && cur.value === ',') ||
      (cur?.type === 'word' && (cur.value === '+' || cur.value === '-'))
    ) {
      break;
    }
    start -= 1;
  }
  let end = index + 1;
  while (end < meaningful.length) {
    const cur = meaningful[end];
    if (
      (cur?.type === 'div' && cur.value === ',') ||
      (cur?.type === 'word' && (cur.value === '+' || cur.value === '-'))
    ) {
      break;
    }
    end += 1;
  }
  return nodesReferenceDurationToken(meaningful.slice(start, end), durationPrefix);
}

/**
 * True when a top-level `transition` or `animation` shorthand node occupies a `<time>` slot
 * so subsequent time literals in the same segment are recognized as delays rather than durations.
 */
export function nodeOccupiesTimeSlot(
  node: valueParser.Node,
  context: LintRuleContext,
  parseTime: (raw: string) => number | undefined,
  isDurationCustomProp: (prop: string) => boolean,
): boolean {
  if (node.type === 'word') return parseTime(node.value) !== undefined;
  if (node.type !== 'function') return false;
  const fn = node.value.toLowerCase();
  const durationPrefix = `${context.tokenPrefix}duration-`;
  if (fn === 'var') {
    const name = varFirstName(node);
    if (name !== undefined && (name.startsWith(durationPrefix) || isDurationCustomProp(name))) {
      return true;
    }
    return varFallbackNodes(node).some((child) =>
      nodeOccupiesTimeSlot(child, context, parseTime, isDurationCustomProp),
    );
  }
  if (MOTION_MATH_FUNCTIONS.has(fn)) {
    return node.nodes.some((child) =>
      nodeOccupiesTimeSlot(child, context, parseTime, isDurationCustomProp),
    );
  }
  return false;
}
