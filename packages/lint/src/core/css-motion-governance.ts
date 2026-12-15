import type { Declaration, Node } from 'postcss';
import valueParser from 'postcss-value-parser';
import { CSS_WIDE_KEYWORDS, meaningfulNodes, varFirstName } from './css-governance.js';
import {
  hasScaledUpDurationMultiplier,
  isBoundedDurationMin,
  isScalarOperandInDurationMath,
  MOTION_MATH_FUNCTIONS,
  nodeOccupiesTimeSlot,
  resolveDurationToken,
  resolveEasingTokenName,
  splitMotionCommas,
  type DurationTokenResolution,
} from './css-motion-math.js';
import { FindingCollector, messages, type TextSpan } from './findings.js';
import { makePrimaryResolver } from './fix-tokens.js';
import type { LintRuleContext } from './index.js';
import {
  COMPACT_TIME_RE,
  OPAQUE_FUNCTIONS,
  RAW_EASING_FUNCTIONS,
  redundantVarFallbackRange,
  varFallbackNodes,
} from './values.js';

export { resolveDurationToken, resolveEasingTokenName, type DurationTokenResolution };

export type CssEscapeKind = 'physical' | 'motion' | 'layout-animation' | 'reduced-motion';

const DIRECTIVE_SEGMENT_RE = /^\s*(?:motion|layout-animation|reduced-motion|physical):\s*\S+/;

const CSS_ESCAPE_PATTERNS: Readonly<Record<CssEscapeKind, RegExp>> = {
  physical: /^\s*physical:\s*\S+/,
  motion: /^\s*motion:\s*\S+/,
  'layout-animation': /^\s*layout-animation:\s*\S+/,
  'reduced-motion': /^\s*reduced-motion:\s*\S+/,
};

const RAW_EASING_KEYWORDS: ReadonlySet<string> = new Set([
  'ease',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'step-start',
  'step-end',
]);

const DURATION_CSS_PROPERTIES: ReadonlySet<string> = new Set([
  'transition-duration',
  'transition-delay',
  'animation-duration',
  'animation-delay',
]);

const DELAY_ONLY_CSS_PROPERTIES: ReadonlySet<string> = new Set([
  'transition-delay',
  'animation-delay',
]);

const STRICT_DURATION_VAR_PROPS: ReadonlySet<string> = new Set([
  'transition-duration',
  'animation-duration',
]);

const EASING_CSS_PROPERTIES: ReadonlySet<string> = new Set([
  'transition-timing-function',
  'animation-timing-function',
]);

const SHORTHAND_MOTION_PROPERTIES: ReadonlySet<string> = new Set(['transition', 'animation']);

const DURATION_LITERAL_RE = /^([+-]?(?:\d+\.?\d*|\.\d+))(ms|s)$/i;

export type MotionPropertyMode = 'both' | 'duration' | 'ease';

/** Parses a CSS time literal (`120ms`, `0.2s`, `-100ms`) into milliseconds; undefined otherwise. */
export function parseDurationMs(raw: string): number | undefined {
  const match = DURATION_LITERAL_RE.exec(raw.trim());
  if (!match) return undefined;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return undefined;
  const unit = (match[2] as string).toLowerCase();
  const ms = unit === 's' ? amount * 1000 : amount;
  return Math.round(ms * 10000) / 10000;
}

/** Parses a non-negative CSS duration value from a token manifest into milliseconds. */
export function parseNonNegativeDurationMs(raw: string): number | undefined {
  const ms = parseDurationMs(raw);
  return ms !== undefined && ms >= 0 ? ms : undefined;
}

/**
 * True when `commentText` is a lowercase start-anchored directive comment (optionally
 * semicolon-chained with other directives) containing `<kind>: <non-empty reason>`.
 */
export function matchesEscapeDirective(commentText: string, kind: CssEscapeKind): boolean {
  const segments = commentText.split(';');
  const first = segments[0];
  if (first === undefined || !DIRECTIVE_SEGMENT_RE.test(first)) return false;
  const pattern = CSS_ESCAPE_PATTERNS[kind];
  return segments.some((segment) => pattern.test(segment));
}

/** Returns true when a contiguous preceding CSS comment contains `<kind>: <non-empty reason>`. */
export function hasCssEscapeComment(node: Node, kind: CssEscapeKind): boolean {
  let prev = node.prev();
  while (prev && prev.type === 'comment') {
    if (matchesEscapeDirective(prev.text, kind)) return true;
    prev = prev.prev();
  }
  return false;
}

export function isMotionCustomProperty(prop: string): 'duration' | 'ease' | undefined {
  const lower = prop.toLowerCase();
  if (
    lower === '--duration' ||
    lower.endsWith('-duration') ||
    lower === '--delay' ||
    lower.endsWith('-delay')
  ) {
    return 'duration';
  }
  if (
    lower === '--ease' ||
    lower.endsWith('-ease') ||
    lower === '--easing' ||
    lower.endsWith('-easing')
  ) {
    return 'ease';
  }
  return undefined;
}

export function motionPropertyMode(
  prop: string,
  isCustomProperty: boolean,
): MotionPropertyMode | undefined {
  const lower = prop.toLowerCase();
  if (isCustomProperty) return isMotionCustomProperty(lower);
  if (SHORTHAND_MOTION_PROPERTIES.has(lower)) return 'both';
  if (DURATION_CSS_PROPERTIES.has(lower)) return 'duration';
  if (EASING_CSS_PROPERTIES.has(lower)) return 'ease';
  return undefined;
}

export function isMotionCssProperty(prop: string): boolean {
  return motionPropertyMode(prop, prop.startsWith('--')) !== undefined;
}

export interface ArbitraryMotionViolation {
  readonly kind: 'duration' | 'ease';
  readonly index: number;
  readonly endIndex: number;
  readonly literal: string;
  readonly replacement: string | undefined;
  readonly suggestion: string | undefined;
}

function isDelayOnlyCustomProperty(prop: string): boolean {
  const lower = prop.toLowerCase();
  return lower === '--delay' || lower.endsWith('-delay');
}

function isDurationCustomPropName(prop: string): boolean {
  return isMotionCustomProperty(prop) === 'duration';
}

interface MotionWalkState {
  readonly checkDurations: boolean;
  readonly checkEasings: boolean;
  readonly allowAutofix: boolean;
  readonly inMath: boolean;
  readonly inBoundedMin: boolean;
  readonly inScalarFactor: boolean;
  readonly strictVarKind: 'duration' | 'ease' | undefined;
}

/** Finds non-zero raw time literals, raw timing functions, and bypasses in a motion CSS value. */
export function findArbitraryMotionViolations(
  prop: string,
  text: string,
  context: LintRuleContext,
  isCustomProperty = prop.startsWith('--'),
): ArbitraryMotionViolation[] {
  const mode = motionPropertyMode(prop, isCustomProperty);
  if (!mode) return [];
  const lower = prop.toLowerCase();
  const checkDurations = mode === 'both' || mode === 'duration';
  const checkEasings = mode === 'both' || mode === 'ease';
  const isShorthand = !isCustomProperty && SHORTHAND_MOTION_PROPERTIES.has(lower);
  const strictVarKind = isCustomProperty
    ? undefined
    : STRICT_DURATION_VAR_PROPS.has(lower)
      ? 'duration'
      : EASING_CSS_PROPERTIES.has(lower)
        ? 'ease'
        : undefined;
  const defaultAllowAutofix = isCustomProperty
    ? !isDelayOnlyCustomProperty(lower)
    : !DELAY_ONLY_CSS_PROPERTIES.has(lower);
  const out: ArbitraryMotionViolation[] = [];

  for (const segment of splitMotionCommas(valueParser(text).nodes)) {
    if (isShorthand) {
      let timeSlotIndex = 0;
      for (const node of segment) {
        const occupiesTime = nodeOccupiesTimeSlot(
          node,
          context,
          parseDurationMs,
          isDurationCustomPropName,
        );
        walkMotionNodes(
          [node],
          text,
          context,
          {
            checkDurations,
            checkEasings,
            allowAutofix: timeSlotIndex === 0,
            inMath: false,
            inBoundedMin: false,
            inScalarFactor: false,
            strictVarKind,
          },
          out,
        );
        if (occupiesTime) timeSlotIndex += 1;
      }
    } else {
      walkMotionNodes(
        segment,
        text,
        context,
        {
          checkDurations,
          checkEasings,
          allowAutofix: defaultAllowAutofix,
          inMath: false,
          inBoundedMin: false,
          inScalarFactor: false,
          strictVarKind,
        },
        out,
      );
    }
  }
  return out;
}

function walkMotionNodes(
  nodes: readonly valueParser.Node[],
  source: string,
  context: LintRuleContext,
  state: MotionWalkState,
  out: ArbitraryMotionViolation[],
): void {
  const durationPrefix = `${context.tokenPrefix}duration-`;
  for (const node of nodes) {
    if (node.type === 'word') {
      if (node.value.startsWith('--')) continue;
      const lower = node.value.toLowerCase();
      if (CSS_WIDE_KEYWORDS.has(lower) || lower === 'none' || lower === 'linear') continue;

      if (state.checkDurations) {
        const ms = parseDurationMs(node.value);
        if (ms !== undefined) {
          if (ms !== 0) {
            const resolved = resolveDurationToken(ms, context);
            const ref = resolved.tokenName ? `var(${resolved.tokenName})` : undefined;
            out.push({
              kind: 'duration',
              index: node.sourceIndex,
              endIndex: node.sourceEndIndex,
              literal: source.slice(node.sourceIndex, node.sourceEndIndex),
              replacement: state.allowAutofix && resolved.fixable ? ref : undefined,
              suggestion: ref,
            });
          }
          continue;
        }
        if (state.inMath) {
          for (const match of node.value.matchAll(COMPACT_TIME_RE)) {
            const compactMs = parseDurationMs(match[0]);
            if (compactMs === undefined || compactMs === 0) continue;
            const resolved = resolveDurationToken(compactMs, context);
            const ref = resolved.tokenName ? `var(${resolved.tokenName})` : undefined;
            const start = node.sourceIndex + match.index;
            out.push({
              kind: 'duration',
              index: start,
              endIndex: start + match[0].length,
              literal: match[0],
              replacement: state.allowAutofix && resolved.fixable ? ref : undefined,
              suggestion: ref,
            });
          }
        }
      }

      if (state.checkEasings && RAW_EASING_KEYWORDS.has(lower)) {
        const tokenName = resolveEasingTokenName(node.value, context);
        out.push({
          kind: 'ease',
          index: node.sourceIndex,
          endIndex: node.sourceEndIndex,
          literal: source.slice(node.sourceIndex, node.sourceEndIndex),
          replacement: undefined,
          suggestion: tokenName ? `var(${tokenName})` : undefined,
        });
      }
    } else if (node.type === 'function') {
      const fn = node.value.toLowerCase();
      if (fn === 'var') {
        const varName = varFirstName(node);
        if (
          state.strictVarKind !== undefined &&
          varName !== undefined &&
          !varName.startsWith(context.tokenPrefix) &&
          !(state.inMath && state.inScalarFactor)
        ) {
          out.push({
            kind: state.strictVarKind,
            index: node.sourceIndex,
            endIndex: node.sourceEndIndex,
            literal: source.slice(node.sourceIndex, node.sourceEndIndex),
            replacement: undefined,
            suggestion: undefined,
          });
          continue;
        }
        walkMotionNodes(varFallbackNodes(node), source, context, state, out);
      } else if (OPAQUE_FUNCTIONS.has(fn)) {
        continue;
      } else if (state.checkEasings && RAW_EASING_FUNCTIONS.has(fn)) {
        const literal = source.slice(node.sourceIndex, node.sourceEndIndex);
        const tokenName = resolveEasingTokenName(literal, context);
        out.push({
          kind: 'ease',
          index: node.sourceIndex,
          endIndex: node.sourceEndIndex,
          literal,
          replacement: undefined,
          suggestion: tokenName ? `var(${tokenName})` : undefined,
        });
      } else {
        const entersMath = MOTION_MATH_FUNCTIONS.has(fn);
        const nextInMath = state.inMath || entersMath;
        const nextBoundedMin =
          state.inBoundedMin ||
          (state.checkDurations && isBoundedDurationMin(node, durationPrefix));
        if (
          state.checkDurations &&
          (entersMath || (state.inMath && fn === '')) &&
          !nextBoundedMin &&
          hasScaledUpDurationMultiplier(node.nodes, durationPrefix)
        ) {
          out.push({
            kind: 'duration',
            index: node.sourceIndex,
            endIndex: node.sourceEndIndex,
            literal: source.slice(node.sourceIndex, node.sourceEndIndex),
            replacement: undefined,
            suggestion: undefined,
          });
        }
        if (nextInMath) {
          const meaningful = meaningfulNodes(node.nodes);
          for (let i = 0; i < meaningful.length; i += 1) {
            const child = meaningful[i]!;
            const childScalar =
              state.inScalarFactor || isScalarOperandInDurationMath(meaningful, i, durationPrefix);
            walkMotionNodes(
              [child],
              source,
              context,
              {
                ...state,
                inMath: true,
                inBoundedMin: nextBoundedMin,
                inScalarFactor: childScalar,
              },
              out,
            );
          }
        } else {
          walkMotionNodes(
            node.nodes,
            source,
            context,
            { ...state, inMath: false, inBoundedMin: nextBoundedMin },
            out,
          );
        }
      }
    }
  }
}

export function checkArbitraryMotionValue(
  collector: FindingCollector,
  prop: string,
  displayProp: string,
  span: TextSpan,
  context: LintRuleContext,
  decl?: Declaration,
): void {
  if (!collector.wants('bound/no-arbitrary-motion')) return;
  if (decl && hasCssEscapeComment(decl, 'motion')) return;
  const resolvePrimary = makePrimaryResolver(collector, context);
  for (const violation of findArbitraryMotionViolations(
    prop,
    span.text,
    context,
    displayProp.startsWith('--'),
  )) {
    const dropRange = redundantVarFallbackRange(
      span.text,
      violation.index,
      violation.endIndex,
      violation.replacement,
      resolvePrimary,
    );
    const message =
      violation.kind === 'duration'
        ? messages.arbitraryMotionDuration(
            violation.literal,
            `"${displayProp}"`,
            context.tokenPrefix,
            violation.suggestion,
          )
        : messages.arbitraryMotionEasing(
            violation.literal,
            `"${displayProp}"`,
            context.tokenPrefix,
            violation.suggestion,
          );
    collector.addInSpan(
      'bound/no-arbitrary-motion',
      message,
      span,
      violation.index,
      violation.endIndex,
      dropRange ? '' : violation.replacement,
      violation.suggestion,
      dropRange,
    );
  }
}
