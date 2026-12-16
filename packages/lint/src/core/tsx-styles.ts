import { CssSyntaxError, parse as parseCss, type Declaration } from 'postcss';
import type { LintRuleId } from '@boundui/contracts/literals';
import {
  checkVhValue,
  checkZIndexNumeric,
  checkZIndexValue,
  isVhGovernedProperty,
  isZIndexCustomProperty,
} from './css-governance.js';
import {
  checkPhysicalCssDecl,
  checkPhysicalDirectionValue,
  checkPhysicalInlineProp,
  isPhysicalValueProperty,
} from './css-layout-governance.js';
import { checkLayoutAnimationDecl, isAllZeroDurationValue } from './css-layout-animation.js';
import {
  checkArbitraryMotionValue,
  isMotionCssProperty,
  isMotionCustomProperty,
} from './css-motion-governance.js';
import {
  checkFontWeightNumeric,
  checkFontWeightValue,
  checkTransitionValue,
  isFontWeightCustomProperty,
} from './css-motion-weight.js';
import { checkInlineReducedMotion } from './css-reduced-motion.js';
import { messages, subSpan, type TextSpan } from './findings.js';
import { colorFixCss, lengthFix, makePrimaryResolver } from './fix-tokens.js';
import { advance } from './positions.js';
import { camelToKebab, isColorProperty, lengthFamily } from './properties.js';
import {
  collectEscapeFlags,
  endOf,
  isNode,
  nodeArray,
  nodeRange,
  numericLiteral,
  propertyKey,
  startOf,
  staticStringSpan,
  stringSpan,
  unwrap,
  type AstNode,
  type EscapeFlags,
  type RunState,
} from './tsx-ast.js';
import type { SourcePosition } from './types.js';
import {
  findColorLiterals,
  findRawLengths,
  isAllowedLength,
  redundantVarFallbackRange,
} from './values.js';

const INLINE_STYLE_RULES: readonly LintRuleId[] = [
  'bound/no-inline-style-drift',
  'bound/no-protected-token-override',
  'bound/no-arbitrary-z-index',
  'bound/no-raw-vh',
  'bound/no-transition-all',
  'bound/no-off-scale-font-weight',
  'bound/no-physical-direction',
  'bound/no-arbitrary-motion',
  'bound/no-layout-animation',
  'bound/require-reduced-motion',
];

interface InlineMotionSiblings {
  readonly transitionDurationIsZero: boolean;
  readonly animationDurationText: string | undefined;
}

/**
 * Sole owner of `style` attributes: JSX objects (`style={{ ... }}`) and the declaration
 * strings Astro and HTML use (`style="color: red"`). Delegates z-index, vh, transition,
 * font-weight, physical-direction, and motion checks so they report under their specific rule IDs.
 * Unknown `var(--bound-*)` references are reported by the string literal walk, not here.
 */
export function checkInlineStyle(run: RunState, value: AstNode, escapes: EscapeFlags = {}): void {
  const { collector } = run;
  if (!INLINE_STYLE_RULES.some((ruleId) => collector.wants(ruleId))) {
    return;
  }
  const expression = value.type === 'JSXExpressionContainer' ? value['expression'] : value;
  const exprEscapes =
    value.type === 'JSXExpressionContainer' && isNode(expression)
      ? collectEscapeFlags(run, expression, escapes, nodeRange(value)?.[0])
      : escapes;
  const cssText = staticStringSpan(value);
  if (cssText) {
    checkStyleText(run, cssText, exprEscapes);
    return;
  }
  const object = isNode(expression) ? unwrap(expression) : undefined;
  if (object?.type !== 'ObjectExpression') return;

  const properties = nodeArray(object['properties']);
  const siblings = readInlineMotionSiblings(properties);

  let prevPropEnd = nodeRange(object)?.[0];
  for (const property of properties) {
    const propRange = nodeRange(property);
    if (property.type !== 'Property' || property['computed'] === true) {
      prevPropEnd = propRange?.[1] ?? prevPropEnd;
      continue;
    }
    const keyNode = property['key'];
    const key = propertyKey(keyNode);
    if (key === undefined || !isNode(keyNode)) {
      prevPropEnd = propRange?.[1] ?? prevPropEnd;
      continue;
    }
    const propEscapes = collectEscapeFlags(run, property, exprEscapes, prevPropEnd);
    prevPropEnd = propRange?.[1] ?? prevPropEnd;

    const rawValue = property['value'];
    if (key.startsWith('--')) {
      // Custom property keys are always quoted, so the name starts inside the quotes.
      if (checkProtectedOverride(run, key, stringSpan(keyNode)?.pos ?? startOf(keyNode))) {
        continue;
      }
      if (!run.inProtectedSource && isNode(rawValue)) {
        checkCustomPropObjectValue(run, key, rawValue, propEscapes);
      }
      continue;
    }
    const prop = camelToKebab(key);
    if (!run.inProtectedSource && !propEscapes.physical) {
      checkPhysicalInlineProp(collector, key, prop, startOf(keyNode), endOf(keyNode));
    }
    if (isNode(rawValue)) {
      checkStyleObjectValue(
        run,
        key,
        prop,
        rawValue,
        propEscapes,
        siblings,
        nodeRange(keyNode)?.[1],
      );
    }
  }
}

function readInlineMotionSiblings(properties: readonly AstNode[]): InlineMotionSiblings {
  let transitionDurationIsZero = false;
  let animationDurationText: string | undefined;
  for (const property of properties) {
    if (property.type !== 'Property' || property['computed'] === true) continue;
    const key = propertyKey(property['key']);
    const rawValue = property['value'];
    if (key === undefined || !isNode(rawValue)) continue;
    const prop = key.startsWith('--') ? key.toLowerCase() : camelToKebab(key);
    if (prop === 'transition-duration') {
      const num = numericLiteral(unwrap(rawValue));
      const str = staticStringSpan(rawValue);
      transitionDurationIsZero =
        (num !== undefined && num.value === 0) ||
        (str !== undefined && isAllZeroDurationValue(str.text));
    } else if (prop === 'transition') {
      transitionDurationIsZero = false;
    } else if (prop === 'animation-duration') {
      const str = staticStringSpan(rawValue);
      animationDurationText = str?.text;
    }
  }
  return { transitionDurationIsZero, animationDurationText };
}

/** Parses a `style="..."` declaration list and judges each declaration like an object key. */
function checkStyleText(run: RunState, span: TextSpan, escapes: EscapeFlags): void {
  let root;
  try {
    root = parseCss(span.text);
  } catch (error) {
    // A style string the CSS parser rejects is also dropped by the browser; nothing to judge.
    if (error instanceof CssSyntaxError) return;
    throw error;
  }
  let transitionDurationIsZero = false;
  let animationDurationText: string | undefined;
  root.walkDecls((decl) => {
    const lower = decl.prop.toLowerCase();
    if (lower === 'transition-duration') {
      transitionDurationIsZero = isAllZeroDurationValue(decl.value);
    } else if (lower === 'transition') {
      transitionDurationIsZero = false;
    } else if (lower === 'animation-duration') {
      animationDurationText = decl.value;
    }
  });
  const siblings: InlineMotionSiblings = { transitionDurationIsZero, animationDurationText };
  root.walkDecls((decl) => {
    const offset = decl.source?.start?.offset;
    if (offset === undefined) return;
    const declStart = subSpan(span, offset, decl.prop).pos;
    const valueIndex = offset + decl.prop.length + (decl.raws.between ?? ':').length;
    const valueText =
      decl.raws.value && decl.raws.value.value === decl.value ? decl.raws.value.raw : decl.value;
    const valueSpan = subSpan(span, valueIndex, valueText);
    const prop = decl.prop.toLowerCase();
    if (decl.prop.startsWith('--')) {
      if (checkProtectedOverride(run, decl.prop, declStart)) return;
      if (!run.inProtectedSource) {
        checkCustomPropStyleValue(run, decl.prop, prop, valueSpan, escapes, decl);
      }
      return;
    }
    if (!run.inProtectedSource && !escapes.physical) {
      checkPhysicalCssDecl(run.collector, decl, { ...valueSpan, declStart });
    }
    checkStyleValue(run, decl.prop, prop, valueSpan, escapes, siblings, decl);
  });
}

function checkProtectedOverride(run: RunState, name: string, start: SourcePosition): boolean {
  if (run.inProtectedSource || !run.context.protectedTokens.has(name)) return false;
  run.collector.add(
    'bound/no-protected-token-override',
    messages.protectedOverride(name, run.context.tokenPrefix),
    start,
    advance(start, name),
  );
  return true;
}

function checkCustomPropObjectValue(
  run: RunState,
  key: string,
  value: AstNode,
  escapes: EscapeFlags,
): void {
  const { collector, context } = run;
  const prop = key.toLowerCase();
  const isZ = isZIndexCustomProperty(prop);
  const isVh = isVhGovernedProperty(prop, true);
  const isWeight = isFontWeightCustomProperty(prop);
  const isMotion = isMotionCustomProperty(prop) !== undefined;
  if (!isZ && !isVh && !isWeight && !isMotion) return;

  for (const leaf of styleValueLeaves(value)) {
    const numeric = numericLiteral(leaf);
    if (numeric !== undefined) {
      if (isZ) {
        checkZIndexNumeric(
          collector,
          key,
          numeric.value,
          startOf(numeric.node),
          endOf(numeric.node),
          context,
        );
      } else if (isWeight) {
        checkFontWeightNumeric(
          collector,
          key,
          numeric.value,
          startOf(numeric.node),
          endOf(numeric.node),
          nodeRange(numeric.node),
          context,
        );
      }
      continue;
    }
    const span = staticStringSpan(leaf);
    if (span) checkCustomPropStyleValue(run, key, prop, span, escapes);
  }
}

function checkCustomPropStyleValue(
  run: RunState,
  displayProp: string,
  prop: string,
  span: TextSpan,
  escapes: EscapeFlags,
  decl?: Declaration,
): void {
  const { collector, context } = run;
  if (isZIndexCustomProperty(prop)) checkZIndexValue(collector, displayProp, span, context);
  if (isVhGovernedProperty(prop, true)) checkVhValue(collector, displayProp, span, decl);
  if (isFontWeightCustomProperty(prop)) {
    checkFontWeightValue(collector, 'font-weight', displayProp, span, context);
  }
  if (!escapes.motion && isMotionCustomProperty(prop) !== undefined) {
    checkArbitraryMotionValue(collector, prop, displayProp, span, context, decl);
  }
}

/** Judges every literal a style object value can produce, including both ternary branches. */
function checkStyleObjectValue(
  run: RunState,
  key: string,
  prop: string,
  value: AstNode,
  escapes: EscapeFlags,
  siblings: InlineMotionSiblings,
  keyEnd?: number,
): void {
  const { collector, context, options } = run;
  const family = lengthFamily(prop);
  const checkDrift =
    collector.wants('bound/no-inline-style-drift') &&
    (family !== undefined || isColorProperty(prop));
  const checkGov =
    !run.inProtectedSource &&
    (prop === 'z-index' ||
      isVhGovernedProperty(prop, false) ||
      prop === 'transition' ||
      prop === 'transition-property' ||
      prop === 'will-change' ||
      prop === 'animation-name' ||
      prop === 'scroll-behavior' ||
      isMotionCssProperty(prop) ||
      prop === 'font-weight' ||
      prop === 'font' ||
      isPhysicalValueProperty(prop));
  if (!checkDrift && !checkGov) return;

  for (const leaf of styleValueLeaves(value)) {
    const numeric = numericLiteral(leaf);
    if (numeric !== undefined) {
      if (!run.inProtectedSource && prop === 'z-index') {
        checkZIndexNumeric(
          collector,
          key,
          numeric.value,
          startOf(numeric.node),
          endOf(numeric.node),
          context,
        );
      } else if (!run.inProtectedSource && prop === 'font-weight') {
        checkFontWeightNumeric(
          collector,
          key,
          numeric.value,
          startOf(numeric.node),
          endOf(numeric.node),
          nodeRange(numeric.node),
          context,
        );
      } else if (checkDrift && family !== undefined && !isAllowedLength(numeric.value, 'px')) {
        const fix = lengthFix(
          family,
          { px: numeric.value, unit: 'px' },
          context,
          options.fixScales,
        );
        const range = nodeRange(numeric.node);
        collector.add(
          'bound/no-inline-style-drift',
          messages.inlineStyle(key, String(numeric.value), context.tokenPrefix, fix.suggestion),
          startOf(numeric.node),
          endOf(numeric.node),
          {
            suggestion: fix.suggestion,
            // A numeric literal becomes a string literal, so the edit adds quotes.
            edits:
              fix.replacement === undefined || range === undefined
                ? undefined
                : [{ start: range[0], end: range[1], text: `'${fix.replacement}'` }],
          },
        );
      }
      continue;
    }
    const span = staticStringSpan(leaf);
    if (span) {
      const leafEscapes = collectEscapeFlags(run, leaf, escapes, keyEnd);
      checkStyleValue(run, key, prop, span, leafEscapes, siblings);
    }
  }
}

/** Shared by style objects and style strings: literal colors, raw scale lengths, and governance rules. */
function checkStyleValue(
  run: RunState,
  key: string,
  prop: string,
  span: TextSpan,
  escapes: EscapeFlags,
  siblings: InlineMotionSiblings,
  decl?: Declaration,
): void {
  const { collector, context, options } = run;
  if (collector.wants('bound/no-inline-style-drift')) {
    const resolvePrimary = makePrimaryResolver(collector, context);
    if (isColorProperty(prop)) {
      for (const match of findColorLiterals(span.text)) {
        const fix = colorFixCss(prop, match.text, context);
        const dropRange = redundantVarFallbackRange(
          span.text,
          match.index,
          match.endIndex,
          fix.replacement,
          resolvePrimary,
        );
        collector.addInSpan(
          'bound/no-inline-style-drift',
          messages.inlineStyle(key, `"${match.text}"`, context.tokenPrefix, fix.suggestion),
          span,
          match.index,
          match.endIndex,
          dropRange ? '' : fix.replacement,
          fix.suggestion,
          dropRange,
        );
      }
    }
    const family = lengthFamily(prop);
    if (family !== undefined) {
      for (const match of findRawLengths(span.text, { bareViewportUnits: family === 'text' })) {
        const fix = lengthFix(family, match, context, options.fixScales);
        const dropRange = redundantVarFallbackRange(
          span.text,
          match.index,
          match.endIndex,
          fix.replacement,
          resolvePrimary,
        );
        collector.addInSpan(
          'bound/no-inline-style-drift',
          messages.inlineStyle(key, `"${match.text}"`, context.tokenPrefix, fix.suggestion),
          span,
          match.index,
          match.endIndex,
          dropRange ? '' : fix.replacement,
          fix.suggestion,
          dropRange,
        );
      }
    }
  }

  if (run.inProtectedSource) return;
  if (prop === 'z-index') checkZIndexValue(collector, key, span, context);
  if (isVhGovernedProperty(prop, false)) checkVhValue(collector, key, span, decl);
  if (prop === 'transition' || prop === 'transition-property') {
    checkTransitionValue(collector, prop, key, span);
  }
  if (isMotionCssProperty(prop) && !escapes.motion) {
    checkArbitraryMotionValue(collector, prop, key, span, context, decl);
  }
  if (
    (prop === 'transition' || prop === 'transition-property' || prop === 'will-change') &&
    !escapes.layoutAnimation
  ) {
    checkLayoutAnimationDecl(collector, prop, key, span, decl, siblings.transitionDurationIsZero);
  }
  if (
    (prop === 'animation' || prop === 'animation-name' || prop === 'scroll-behavior') &&
    !escapes.reducedMotion
  ) {
    checkInlineReducedMotion(
      collector,
      prop,
      key,
      span,
      context,
      siblings.animationDurationText,
      decl,
    );
  }
  if (prop === 'font-weight' || prop === 'font') {
    checkFontWeightValue(collector, prop, key, span, context);
  }
  // Inline style strings already checked physical values via checkPhysicalCssDecl (with comment escape).
  if (decl === undefined && !escapes.physical && isPhysicalValueProperty(prop)) {
    checkPhysicalDirectionValue(collector, prop, key, span);
  }
}

/**
 * Values a style expression can evaluate to: both branches of `a ? x : y` and both
 * operands of `a && x`, `a || x`, and `a ?? x`. Tests of conditionals are not values.
 */
function styleValueLeaves(node: AstNode): AstNode[] {
  const leaves: AstNode[] = [];
  const stack: AstNode[] = [node];
  while (stack.length > 0) {
    const current = unwrap(stack.pop() as AstNode);
    const branches =
      current.type === 'ConditionalExpression'
        ? [current['alternate'], current['consequent']]
        : current.type === 'LogicalExpression'
          ? [current['right'], current['left']]
          : undefined;
    if (branches === undefined) leaves.push(current);
    else for (const branch of branches) if (isNode(branch)) stack.push(branch);
  }
  return leaves;
}
