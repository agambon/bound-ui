import type { Declaration, Document, Root } from 'postcss';
import type { LintRuleContext } from './index.js';
import {
  checkVhValue,
  checkZIndexValue,
  isVhGovernedProperty,
  isZIndexCustomProperty,
} from './css-governance.js';
import { checkMediaBreakpoints, checkPhysicalCssDecl } from './css-layout-governance.js';
import { checkKeyframesLayoutAnimation, checkLayoutAnimationDecl } from './css-layout-animation.js';
import { checkArbitraryMotionValue, isMotionCssProperty } from './css-motion-governance.js';
import {
  checkFontWeightValue,
  checkTransitionDurationDecl,
  checkTransitionValue,
  isFontWeightCustomProperty,
  isInExemptFontWeightAtRule,
} from './css-motion-weight.js';
import { checkReducedMotionRoot } from './css-reduced-motion.js';
import { FindingCollector, messages, type TextSpan } from './findings.js';
import { closestKnownToken, colorFixCss, lengthFix, makePrimaryResolver } from './fix-tokens.js';
import { advance, matchesAnyGlob } from './positions.js';
import {
  customPropertyFamily,
  customPropertyMayHoldColor,
  isColorProperty,
  lengthFamily,
} from './properties.js';
import type { EvaluateOptions, LintFinding } from './types.js';
import {
  findColorLiterals,
  findRawLengths,
  findVarReferences,
  redundantFallbackAfterUnknownToken,
  redundantVarFallbackRange,
  type VarReference,
} from './values.js';

/**
 * Runs the CSS rules over a PostCSS root. Stylelint passes its own `postcssRoot`, and
 * lintCss passes a freshly parsed one, so both surfaces share this single evaluator.
 */
export function evaluateCssRoot(
  root: Root | Document,
  context: LintRuleContext,
  options: EvaluateOptions = {},
): LintFinding[] {
  const collector = new FindingCollector(options.rules, context.ruleLevels);
  const inProtectedSource = matchesAnyGlob(options.filePath, context.protectedTokenGlobs);
  root.walkDecls((decl) => {
    const span = valueSpan(decl);
    if (!span) return;
    const prop = decl.prop.toLowerCase();
    const isCustomProperty = decl.prop.startsWith('--');

    checkUnknownTokens(collector, span, context);
    if (inProtectedSource) return;

    if (isCustomProperty && context.protectedTokens.has(decl.prop)) {
      const start = span.declStart;
      collector.add(
        'bound/no-protected-token-override',
        messages.protectedOverride(decl.prop, context.tokenPrefix),
        start,
        advance(start, decl.prop),
      );
      // The override is the violation; its value is not judged a second time.
      return;
    }

    const resolvePrimary = makePrimaryResolver(collector, context);

    // A custom property holding a literal launders it into every var() that reads it,
    // so its value is held to the same color and scale rules as a real property.
    const isColor = isCustomProperty ? customPropertyMayHoldColor(prop) : isColorProperty(prop);
    if (isColor && collector.wants('bound/no-hardcoded-color')) {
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
          'bound/no-hardcoded-color',
          messages.hardcodedColor(
            match.text,
            `"${decl.prop}"`,
            context.tokenPrefix,
            fix.suggestion,
          ),
          span,
          match.index,
          match.endIndex,
          dropRange ? '' : fix.replacement,
          fix.suggestion,
          dropRange,
        );
      }
    }

    const family = isCustomProperty ? customPropertyFamily(prop) : lengthFamily(prop);
    if (family && collector.wants('bound/no-off-scale-spacing')) {
      const lengths = findRawLengths(span.text, { bareViewportUnits: family === 'text' });
      for (const match of lengths) {
        const fix = lengthFix(family, match, context, options.fixScales);
        const dropRange = redundantVarFallbackRange(
          span.text,
          match.index,
          match.endIndex,
          fix.replacement,
          resolvePrimary,
        );
        collector.addInSpan(
          'bound/no-off-scale-spacing',
          messages.offScaleLength(
            match.text,
            `"${decl.prop}"`,
            context.tokenPrefix,
            family,
            fix.suggestion,
          ),
          span,
          match.index,
          match.endIndex,
          dropRange ? '' : fix.replacement,
          fix.suggestion,
          dropRange,
        );
      }
    }

    if (prop === 'z-index' || (isCustomProperty && isZIndexCustomProperty(prop))) {
      checkZIndexValue(collector, decl.prop, span, context);
    }

    if (isVhGovernedProperty(prop, isCustomProperty)) {
      checkVhValue(collector, decl.prop, span, decl);
    }

    if (prop === 'transition' || prop === 'transition-property') {
      checkTransitionValue(collector, prop, decl.prop, span);
    } else if (prop === 'transition-duration') {
      checkTransitionDurationDecl(collector, decl, span);
    }

    if (isMotionCssProperty(prop)) {
      checkArbitraryMotionValue(collector, prop, decl.prop, span, context, decl);
    }

    if (prop === 'transition' || prop === 'transition-property' || prop === 'will-change') {
      checkLayoutAnimationDecl(collector, prop, decl.prop, span, decl);
    }

    if (
      (prop === 'font-weight' ||
        prop === 'font' ||
        (isCustomProperty && isFontWeightCustomProperty(prop))) &&
      !isInExemptFontWeightAtRule(decl)
    ) {
      checkFontWeightValue(collector, prop, decl.prop, span, context);
    }

    if (!isCustomProperty) {
      checkPhysicalCssDecl(collector, decl, span);
    }
  });

  if (!inProtectedSource && collector.wants('bound/no-arbitrary-breakpoint')) {
    root.walkAtRules(/^media$/i, (atRule) => {
      checkMediaBreakpoints(collector, atRule);
    });
  }

  if (!inProtectedSource && collector.wants('bound/no-layout-animation')) {
    root.walkAtRules(/^(?:-\w+-)?keyframes$/i, (atRule) => {
      checkKeyframesLayoutAnimation(collector, atRule);
    });
  }

  if (!inProtectedSource && collector.wants('bound/require-reduced-motion')) {
    checkReducedMotionRoot(collector, root, context);
  }

  return collector.sorted();
}

export interface UnknownTokenScanOptions {
  /**
   * The span is a template chunk followed by `${...}`, so a reference that runs to its
   * last character (`var(--bound-space-${step})`) is completed at runtime, not misspelled.
   */
  readonly continuesIntoExpression?: boolean | undefined;
}

/** Shared by CSS and TSX so `var(--bound-*)` typos are reported identically everywhere. */
export function checkUnknownTokens(
  collector: FindingCollector,
  span: TextSpan,
  context: LintRuleContext,
  options: UnknownTokenScanOptions = {},
): void {
  if (!collector.wants('bound/no-unknown-token')) return;
  for (const ref of findVarReferences(span.text)) {
    if (options.continuesIntoExpression && ref.endIndex === span.text.length) continue;
    reportUnknownToken(collector, span, ref, context);
  }
}

/** Reports one token reference when it uses the registry prefix but is not registered. */
export function reportUnknownToken(
  collector: FindingCollector,
  span: TextSpan,
  ref: VarReference,
  context: LintRuleContext,
): void {
  if (!ref.name.startsWith(context.tokenPrefix) || context.knownTokens.has(ref.name)) return;
  const suggestion = closestKnownToken(ref.name, context);
  const collapseRange =
    suggestion === undefined
      ? undefined
      : redundantFallbackAfterUnknownToken(span.text, ref.index, ref.endIndex, suggestion);
  collector.addInSpan(
    'bound/no-unknown-token',
    messages.unknownToken(ref.name, suggestion),
    span,
    ref.index,
    ref.endIndex,
    suggestion,
    suggestion,
    collapseRange,
  );
}

/**
 * Locates the declaration value in source. Matches PostCSS's own condition: only use
 * `raws.value.raw` when `raws.value.value === decl.value`, so stale raws after an
 * earlier mutation are never read.
 */
function valueSpan(decl: Declaration): (TextSpan & { readonly declStart: TextSpan['pos'] }) | null {
  const start = decl.source?.start;
  if (!start) return null;
  const between = decl.raws.between ?? ':';
  const text =
    decl.raws.value && decl.raws.value.value === decl.value ? decl.raws.value.raw : decl.value;
  const declStart = { line: start.line, column: start.column };
  return {
    text,
    offset:
      start.offset === undefined ? undefined : start.offset + decl.prop.length + between.length,
    pos: advance(declStart, decl.prop + between),
    declStart,
  };
}
