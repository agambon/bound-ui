import {
  findVhUnits,
  isAllowedZIndexValue,
  isVhGovernedProperty,
  isZIndexCustomProperty,
  vhSuggestion,
  zIndexSuggestion,
} from './css-governance.js';
import {
  PHYSICAL_CSS_PROPERTY_REPLACEMENTS,
  findPhysicalDirectionValue,
  isPhysicalValueProperty,
} from './css-layout-governance.js';
import {
  findLayoutAnimationViolations,
  layoutAnimationSuggestion,
} from './css-layout-animation.js';
import { findArbitraryMotionViolations, isMotionCssProperty } from './css-motion-governance.js';
import {
  findOffScaleFontWeights,
  findTransitionAllViolations,
  isFontWeightCustomProperty,
} from './css-motion-weight.js';
import { hasGovernedAnimationDuration, isInactiveAnimationValue } from './css-reduced-motion.js';
import { messages, type TextSpan } from './findings.js';
import { lengthFix, suggestColorCss } from './fix-tokens.js';
import {
  customPropertyFamily,
  customPropertyMayHoldColor,
  isColorProperty,
  lengthFamily,
} from './properties.js';
import { decodeTailwindArbitrary, lastTopLevelColon, matchingBracket } from './tailwind.js';
import { hasTokenMotionSafeVariant } from './tailwind-motion-governance.js';
import type { EscapeFlags, RunState } from './tsx-ast.js';
import { findColorLiterals, findRawLengths } from './values.js';

const CSS_PROPERTY_NAME_RE = /^(?:--[A-Za-z0-9_-]+|[A-Za-z-]+)$/;

export interface ArbitraryPropertyOptions {
  readonly skipPhysicalDirection?: boolean | undefined;
  readonly hasCenteringTransform?: boolean | undefined;
  readonly hasMotionReduceVariant?: boolean | undefined;
  readonly hasScrollReduceVariant?: boolean | undefined;
  readonly escapes?: EscapeFlags | undefined;
}

/**
 * Evaluates Tailwind arbitrary-property classes such as `[z-index:9999]`, `[color:#f00]`,
 * `[transition:all_.2s]`, `[height:100vh]`, `[margin-left:1rem]`, and `[font-weight:900]`
 * against the same CSS rules used for stylesheets and inline styles.
 */
export function checkArbitraryPropertyClass(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
  options: ArbitraryPropertyOptions = {},
): boolean {
  const parsed = parseArbitraryPropertyToken(token);
  if (!parsed) return false;

  const { collector, context } = run;
  const { rawProp, prop, value, isCustomProperty } = parsed;
  const where = `class "${token}"`;

  if (isCustomProperty && context.protectedTokens.has(rawProp)) {
    if (collector.wants('bound/no-protected-token-override')) {
      collector.addInSpan(
        'bound/no-protected-token-override',
        messages.protectedOverride(rawProp, context.tokenPrefix),
        span,
        index,
        tokenEnd,
        undefined,
      );
    }
    return true;
  }

  const isColor = isCustomProperty ? customPropertyMayHoldColor(prop) : isColorProperty(prop);
  if (isColor && collector.wants('bound/no-hardcoded-color')) {
    for (const match of findColorLiterals(value)) {
      const suggestion = suggestColorCss(prop, match.text, context);
      collector.addInSpan(
        'bound/no-hardcoded-color',
        messages.hardcodedColor(match.text, where, context.tokenPrefix, suggestion),
        span,
        index,
        tokenEnd,
        undefined,
        suggestion,
      );
    }
  }

  const family = isCustomProperty ? customPropertyFamily(prop) : lengthFamily(prop);
  if (family && collector.wants('bound/no-off-scale-spacing')) {
    for (const match of findRawLengths(value, { bareViewportUnits: family === 'text' })) {
      const fix = lengthFix(family, match, context, run.options.fixScales);
      collector.addInSpan(
        'bound/no-off-scale-spacing',
        messages.offScaleLength(match.text, where, context.tokenPrefix, family, fix.suggestion),
        span,
        index,
        tokenEnd,
        undefined,
        fix.suggestion,
      );
    }
  }

  if (
    (prop === 'z-index' || (isCustomProperty && isZIndexCustomProperty(prop))) &&
    collector.wants('bound/no-arbitrary-z-index') &&
    !isAllowedZIndexValue(value, context.tokenPrefix, isCustomProperty)
  ) {
    collector.addInSpan(
      'bound/no-arbitrary-z-index',
      messages.arbitraryZIndex(value.trim(), where, context.tokenPrefix),
      span,
      index,
      tokenEnd,
      undefined,
      zIndexSuggestion(context.tokenPrefix),
    );
  }

  if (isVhGovernedProperty(prop, isCustomProperty) && collector.wants('bound/no-raw-vh')) {
    for (const match of findVhUnits(value)) {
      collector.addInSpan(
        'bound/no-raw-vh',
        messages.rawVh(match.text, where),
        span,
        index,
        tokenEnd,
        undefined,
        vhSuggestion(match.text),
      );
    }
  }

  if (
    (prop === 'transition' || prop === 'transition-property') &&
    collector.wants('bound/no-transition-all')
  ) {
    for (const violation of findTransitionAllViolations(prop, value)) {
      collector.addInSpan(
        'bound/no-transition-all',
        messages.transitionAll(where, violation.omitted),
        span,
        index,
        tokenEnd,
        undefined,
      );
    }
  }

  if (
    (prop === 'font-weight' ||
      prop === 'font' ||
      (isCustomProperty && isFontWeightCustomProperty(prop))) &&
    collector.wants('bound/no-off-scale-font-weight')
  ) {
    const mode = isCustomProperty ? 'font-weight' : prop;
    for (const violation of findOffScaleFontWeights(mode, value, context)) {
      const isUnknownVar = violation.fix.suggestion === `${context.tokenPrefix}weight-*`;
      collector.addInSpan(
        'bound/no-off-scale-font-weight',
        messages.offScaleFontWeight(
          violation.literal,
          where,
          context.tokenPrefix,
          isUnknownVar ? undefined : violation.fix.suggestion,
        ),
        span,
        index,
        tokenEnd,
        undefined,
        violation.fix.suggestion,
      );
    }
  }

  if (
    !isCustomProperty &&
    !options.skipPhysicalDirection &&
    !options.escapes?.physical &&
    collector.wants('bound/no-physical-direction')
  ) {
    const logicalProp = PHYSICAL_CSS_PROPERTY_REPLACEMENTS[prop];
    if (logicalProp !== undefined) {
      const exemptCentering =
        options.hasCenteringTransform === true &&
        (prop === 'left' || prop === 'right') &&
        value.trim() === '50%';
      if (!exemptCentering) {
        collector.addInSpan(
          'bound/no-physical-direction',
          messages.physicalDirection(rawProp, where, logicalProp),
          span,
          index,
          tokenEnd,
          undefined,
          logicalProp,
        );
      }
    } else if (isPhysicalValueProperty(prop)) {
      const match = findPhysicalDirectionValue(prop, value);
      if (match) {
        collector.addInSpan(
          'bound/no-physical-direction',
          messages.physicalDirection(match.value, where, match.logical),
          span,
          index,
          tokenEnd,
          undefined,
          match.logical,
        );
      }
    }
  }

  if (
    isMotionCssProperty(prop) &&
    !options.escapes?.motion &&
    collector.wants('bound/no-arbitrary-motion')
  ) {
    for (const violation of findArbitraryMotionViolations(prop, value, context, isCustomProperty)) {
      const message =
        violation.kind === 'duration'
          ? messages.arbitraryMotionDuration(
              violation.literal,
              where,
              context.tokenPrefix,
              violation.suggestion,
            )
          : messages.arbitraryMotionEasing(
              violation.literal,
              where,
              context.tokenPrefix,
              violation.suggestion,
            );
      collector.addInSpan(
        'bound/no-arbitrary-motion',
        message,
        span,
        index,
        tokenEnd,
        undefined,
        violation.suggestion,
      );
    }
  }

  if (
    (prop === 'transition' || prop === 'transition-property' || prop === 'will-change') &&
    !options.escapes?.layoutAnimation &&
    collector.wants('bound/no-layout-animation')
  ) {
    for (const violation of findLayoutAnimationViolations(prop, value)) {
      const alternative = layoutAnimationSuggestion(violation.property);
      collector.addInSpan(
        'bound/no-layout-animation',
        messages.layoutAnimation(violation.property, where, alternative),
        span,
        index,
        tokenEnd,
        undefined,
        alternative,
      );
    }
  }

  if (
    (prop === 'animation' || prop === 'animation-name') &&
    !options.escapes?.reducedMotion &&
    collector.wants('bound/require-reduced-motion') &&
    !isInactiveAnimationValue(prop, value) &&
    !hasTokenMotionSafeVariant(token) &&
    !options.hasMotionReduceVariant &&
    !(prop === 'animation' && hasGovernedAnimationDuration('animation', value, context))
  ) {
    collector.addInSpan(
      'bound/require-reduced-motion',
      messages.requireReducedMotionTailwind(token),
      span,
      index,
      tokenEnd,
      undefined,
      `motion-safe:${token}`,
    );
  }

  if (
    prop === 'scroll-behavior' &&
    !options.escapes?.reducedMotion &&
    collector.wants('bound/require-reduced-motion') &&
    value.trim().toLowerCase() === 'smooth' &&
    !hasTokenMotionSafeVariant(token) &&
    !options.hasScrollReduceVariant
  ) {
    collector.addInSpan(
      'bound/require-reduced-motion',
      messages.requireReducedMotionScrollTailwind(token),
      span,
      index,
      tokenEnd,
      undefined,
      `motion-safe:${token}`,
    );
  }

  return true;
}

interface ParsedArbitraryProperty {
  readonly rawProp: string;
  readonly prop: string;
  readonly value: string;
  readonly isCustomProperty: boolean;
}

function parseArbitraryPropertyToken(token: string): ParsedArbitraryProperty | null {
  const variantEnd = lastTopLevelColon(token) + 1;
  let base = token.slice(variantEnd);
  if (base.startsWith('!')) base = base.slice(1);
  if (base.endsWith('!')) base = base.slice(0, -1);
  if (!base.startsWith('[') || !base.endsWith(']')) return null;
  if (matchingBracket(base) !== base.length - 1) return null;

  const inner = base.slice(1, -1);
  const colon = inner.indexOf(':');
  if (colon <= 0) return null;
  const rawProp = inner.slice(0, colon).trim();
  if (!CSS_PROPERTY_NAME_RE.test(rawProp)) return null;

  const value = decodeTailwindArbitrary(inner.slice(colon + 1));
  return {
    rawProp,
    prop: rawProp.toLowerCase(),
    value,
    isCustomProperty: rawProp.startsWith('--'),
  };
}
