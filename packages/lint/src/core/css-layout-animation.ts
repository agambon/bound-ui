import type { AtRule, Declaration } from 'postcss';
import valueParser from 'postcss-value-parser';
import { CSS_WIDE_KEYWORDS, meaningfulNodes } from './css-governance.js';
import { hasCssEscapeComment, parseDurationMs } from './css-motion-governance.js';
import { FindingCollector, messages, type TextSpan } from './findings.js';
import { advance } from './positions.js';

const MATH_FUNCTIONS: ReadonlySet<string> = new Set(['calc', 'min', 'max', 'clamp']);

/** CSS properties whose animation or transition triggers layout reflow. */
export const LAYOUT_ANIMATION_PROPERTIES: ReadonlySet<string> = new Set([
  'width',
  'height',
  'min-width',
  'max-width',
  'min-height',
  'max-height',
  'inline-size',
  'block-size',
  'min-inline-size',
  'max-inline-size',
  'min-block-size',
  'max-block-size',
  'top',
  'right',
  'bottom',
  'left',
  'inset',
  'inset-inline',
  'inset-inline-start',
  'inset-inline-end',
  'inset-block',
  'inset-block-start',
  'inset-block-end',
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'margin-inline',
  'margin-inline-start',
  'margin-inline-end',
  'margin-block',
  'margin-block-start',
  'margin-block-end',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'padding-inline',
  'padding-inline-start',
  'padding-inline-end',
  'padding-block',
  'padding-block-start',
  'padding-block-end',
  'border-width',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'border-inline-width',
  'border-inline-start-width',
  'border-inline-end-width',
  'border-block-width',
  'border-block-start-width',
  'border-block-end-width',
  'font-size',
  'font-weight',
  'line-height',
  'letter-spacing',
  'gap',
  'row-gap',
  'column-gap',
  'flex',
  'flex-grow',
  'flex-shrink',
  'flex-basis',
  'grid-template',
  'grid-template-columns',
  'grid-template-rows',
]);

const TRANSLATE_LAYOUT_PROPS: ReadonlySet<string> = new Set([
  'top',
  'right',
  'bottom',
  'left',
  'inset',
  'inset-inline',
  'inset-inline-start',
  'inset-inline-end',
  'inset-block',
  'inset-block-start',
  'inset-block-end',
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'margin-inline',
  'margin-inline-start',
  'margin-inline-end',
  'margin-block',
  'margin-block-start',
  'margin-block-end',
]);

const SCALE_LAYOUT_PROPS: ReadonlySet<string> = new Set([
  'width',
  'height',
  'min-width',
  'max-width',
  'min-height',
  'max-height',
  'inline-size',
  'block-size',
  'min-inline-size',
  'max-inline-size',
  'min-block-size',
  'max-block-size',
]);

export function layoutAnimationSuggestion(property: string): string {
  const lower = property.toLowerCase();
  if (TRANSLATE_LAYOUT_PROPS.has(lower)) return 'transform: translate(...)';
  if (SCALE_LAYOUT_PROPS.has(lower)) return 'transform: scale(...) or clip-path';
  return 'transform or opacity';
}

function splitTopLevelCommas(nodes: readonly valueParser.Node[]): valueParser.Node[][] {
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

/** True when every comma-separated value in a `transition-duration` string is explicit zero time. */
export function isAllZeroDurationValue(text: string): boolean {
  const segments = splitTopLevelCommas(valueParser(text).nodes);
  if (segments.length === 0) return false;
  let sawTime = false;
  for (const seg of segments) {
    if (seg.length !== 1 || seg[0]?.type !== 'word') return false;
    const ms = parseDurationMs(seg[0].value);
    if (ms !== 0) return false;
    sawTime = true;
  }
  return sawTime;
}

function hasZeroTransitionDurationSibling(decl: Declaration): boolean {
  const siblings = decl.parent?.nodes ?? [];
  const lowerProp = decl.prop.toLowerCase();
  const declIndex = siblings.indexOf(decl);
  let lastDuration: Declaration | undefined;
  let lastDurationIndex = -1;
  for (let i = 0; i < siblings.length; i += 1) {
    const node = siblings[i];
    if (node?.type === 'decl' && node.prop.toLowerCase() === 'transition-duration') {
      lastDuration = node;
      lastDurationIndex = i;
    }
  }
  if (!lastDuration || !isAllZeroDurationValue(lastDuration.value)) return false;
  if (lowerProp === 'transition' && declIndex !== -1 && lastDurationIndex < declIndex) {
    return false;
  }
  return true;
}

function isTransitionSegmentZeroDuration(segment: readonly valueParser.Node[]): boolean {
  for (const node of segment) {
    if (node.type === 'word') {
      const ms = parseDurationMs(node.value);
      if (ms !== undefined) return ms === 0;
    } else if (node.type === 'function') {
      const fn = node.value.toLowerCase();
      if (fn === 'var' || MATH_FUNCTIONS.has(fn)) {
        // A var() or calc() appearing before any time literal can supply the duration slot.
        return false;
      }
    }
  }
  return false;
}

export interface LayoutAnimationViolation {
  readonly index: number;
  readonly endIndex: number;
  readonly property: string;
}

/** Finds layout-reflow properties listed in `transition`, `transition-property`, or `will-change`. */
export function findLayoutAnimationViolations(
  prop: string,
  text: string,
): LayoutAnimationViolation[] {
  const lowerProp = prop.toLowerCase();
  if (
    lowerProp !== 'transition' &&
    lowerProp !== 'transition-property' &&
    lowerProp !== 'will-change'
  ) {
    return [];
  }
  const out: LayoutAnimationViolation[] = [];
  const segments = splitTopLevelCommas(valueParser(text).nodes);
  for (const seg of segments) {
    if (seg.length === 0) continue;
    if (
      seg.length === 1 &&
      seg[0]?.type === 'word' &&
      (CSS_WIDE_KEYWORDS.has(seg[0].value.toLowerCase()) || seg[0].value.toLowerCase() === 'none')
    ) {
      continue;
    }
    if (lowerProp === 'transition') {
      const hasNone = seg.some(
        (node) => node.type === 'word' && node.value.toLowerCase() === 'none',
      );
      if (hasNone || isTransitionSegmentZeroDuration(seg)) continue;
    }
    for (const node of seg) {
      if (node.type !== 'word') continue;
      const lower = node.value.toLowerCase();
      if (LAYOUT_ANIMATION_PROPERTIES.has(lower)) {
        out.push({
          index: node.sourceIndex,
          endIndex: node.sourceEndIndex,
          property: node.value,
        });
      }
    }
  }
  return out;
}

export function checkLayoutAnimationDecl(
  collector: FindingCollector,
  prop: string,
  displayProp: string,
  span: TextSpan,
  decl?: Declaration,
  siblingDurationIsZero = false,
): void {
  if (!collector.wants('bound/no-layout-animation')) return;
  if (decl && hasCssEscapeComment(decl, 'layout-animation')) return;
  const lowerProp = prop.toLowerCase();
  if (
    (lowerProp === 'transition' || lowerProp === 'transition-property') &&
    (siblingDurationIsZero || (decl !== undefined && hasZeroTransitionDurationSibling(decl)))
  ) {
    return;
  }
  for (const violation of findLayoutAnimationViolations(lowerProp, span.text)) {
    const alternative = layoutAnimationSuggestion(violation.property);
    collector.addInSpan(
      'bound/no-layout-animation',
      messages.layoutAnimation(violation.property, `"${displayProp}"`, alternative),
      span,
      violation.index,
      violation.endIndex,
      undefined,
      alternative,
    );
  }
}

/** Flags layout-property declarations inside `@keyframes` blocks unless escaped. */
export function checkKeyframesLayoutAnimation(collector: FindingCollector, atRule: AtRule): void {
  if (!collector.wants('bound/no-layout-animation')) return;
  if (hasCssEscapeComment(atRule, 'layout-animation')) return;
  const name = atRule.params.trim();
  const where = name.length > 0 ? `@keyframes ${name}` : '@keyframes';
  atRule.walkDecls((decl) => {
    const prop = decl.prop.toLowerCase();
    if (!LAYOUT_ANIMATION_PROPERTIES.has(prop)) return;
    if (hasCssEscapeComment(decl, 'layout-animation')) return;
    const start = decl.source?.start;
    if (!start) return;
    const declStart = { line: start.line, column: start.column };
    const alternative = layoutAnimationSuggestion(prop);
    collector.add(
      'bound/no-layout-animation',
      messages.layoutAnimation(decl.prop, where, alternative),
      declStart,
      advance(declStart, decl.prop),
      { suggestion: alternative },
    );
  });
}
