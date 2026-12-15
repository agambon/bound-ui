import { messages, splitClassTokens, type TextSpan } from './findings.js';
import {
  colorFixCss,
  colorFixUtilityCss,
  nearestScaleToken,
  type ColorFix,
  type LengthFix,
  type ScaleFamily,
} from './fix-tokens.js';
import { camelToKebab } from './properties.js';
import { classifyColorClass, classifySpacingClass, type ParsedUtility } from './tailwind.js';
import { checkArbitraryPropertyClass } from './tailwind-arbitrary-props.js';
import {
  checkTailwindGovernanceToken,
  hasMotionReduceVariant,
  hasScrollReduceVariant,
  isHorizontalCenteringToken,
} from './tailwind-governance.js';
import type { EscapeFlags, RunState } from './tsx-ast.js';
import { findColorLiterals } from './values.js';

export interface CheckClassSpanOptions {
  readonly skipPhysicalDirection?: boolean | undefined;
  readonly escapes?: EscapeFlags | undefined;
}

export function checkClassSpan(
  run: RunState,
  span: TextSpan,
  options: CheckClassSpanOptions = {},
): void {
  const { collector, context } = run;
  const enforcePalette = context.enforceTailwindPaletteBan !== false;
  const isOnScaleStep = (step: string) =>
    context.knownTokens.has(`${context.tokenPrefix}space-${step}`);
  const isOnTextScale = (step: string) =>
    context.knownTokens.has(`${context.tokenPrefix}text-${step}`);

  const tokens = splitClassTokens(span.text);
  const hasCenteringTransform = tokens.some(({ token }) => isHorizontalCenteringToken(token));
  const hasReduce = hasMotionReduceVariant(tokens);
  const hasScrollReduce = hasScrollReduceVariant(tokens);
  const governanceOptions = {
    hasCenteringTransform,
    hasMotionReduceVariant: hasReduce,
    hasScrollReduceVariant: hasScrollReduce,
    skipPhysicalDirection: options.skipPhysicalDirection || options.escapes?.physical,
    escapes: options.escapes,
  };

  for (const { token, index } of tokens) {
    const tokenEnd = index + token.length;

    if (checkArbitraryPropertyClass(run, span, token, index, tokenEnd, governanceOptions)) {
      checkTailwindGovernanceToken(run, span, token, index, tokenEnd, governanceOptions);
      continue;
    }

    if (collector.wants('bound/no-hardcoded-color')) {
      const color = classifyColorClass(token, enforcePalette);
      if (color) {
        const hue = color.kind === 'palette' ? color.hue : undefined;
        const shade = color.kind === 'palette' ? color.shade : undefined;
        const literal = color.kind === 'arbitrary' ? color.matches[0]?.text : undefined;
        const fix: ColorFix =
          color.kind === 'palette' || isSoleArbitraryValue(color.parsed, color.matches)
            ? colorClassFix(color.parsed, literal, hue, shade, run)
            : { replacement: undefined, suggestion: undefined };
        const message =
          color.kind === 'palette'
            ? messages.paletteClass(token, context.tokenPrefix, fix.suggestion)
            : messages.hardcodedColor(
                color.matches[0]?.text ?? token,
                `class "${token}"`,
                context.tokenPrefix,
                fix.suggestion,
              );
        collector.addInSpan(
          'bound/no-hardcoded-color',
          message,
          span,
          index,
          tokenEnd,
          fix.replacement,
          fix.suggestion,
        );
      }
    }

    if (collector.wants('bound/no-off-scale-spacing')) {
      const spacing = classifySpacingClass(token, isOnScaleStep, isOnTextScale);
      if (spacing) {
        const length =
          spacing.kind === 'scale'
            ? { px: spacing.px, unit: 'px' }
            : (spacing.matches[0] ?? { px: undefined, unit: 'px' });
        const fix: LengthFix =
          spacing.kind === 'scale' || isSoleArbitraryValue(spacing.parsed, spacing.matches)
            ? spacingClassFix(spacing.parsed, length, spacing.family, run)
            : { suggestion: undefined, replacement: undefined };
        const message =
          spacing.kind === 'scale'
            ? spacing.family === 'text'
              ? messages.offScaleTextStep(token, context.tokenPrefix, fix.suggestion)
              : messages.offScaleStep(token, context.tokenPrefix, fix.suggestion)
            : messages.offScaleLength(
                spacing.matches[0]?.text ?? token,
                `class "${token}"`,
                context.tokenPrefix,
                spacing.family,
                fix.suggestion,
              );
        collector.addInSpan(
          'bound/no-off-scale-spacing',
          message,
          span,
          index,
          tokenEnd,
          fix.replacement,
          fix.suggestion,
        );
      }
    }

    checkTailwindGovernanceToken(run, span, token, index, tokenEnd, governanceOptions);
  }
}

export function checkSvgColor(run: RunState, span: TextSpan, attribute: string): void {
  const { collector, context } = run;
  if (!collector.wants('bound/no-hardcoded-color')) return;
  const prop = camelToKebab(attribute);
  for (const match of findColorLiterals(span.text)) {
    const fix = colorFixCss(prop, match.text, context);
    collector.addInSpan(
      'bound/no-hardcoded-color',
      messages.hardcodedColor(match.text, `"${attribute}"`, context.tokenPrefix, fix.suggestion),
      span,
      match.index,
      match.endIndex,
      fix.replacement,
      fix.suggestion,
    );
  }
}

/**
 * Class rewrites are only safe when the arbitrary value is exactly one literal; values
 * like `p-[13px_7px]` or gradients are reported without an automatic fix.
 */
function isSoleArbitraryValue(
  parsed: ParsedUtility,
  matches: readonly { readonly text: string }[],
): boolean {
  const content = (parsed.arbitrary ?? '').replace(/^[a-z-]+:/, '').trim();
  return matches.length === 1 && content === matches[0]?.text;
}

function formatColorUtility(parsed: ParsedUtility, css: string | undefined): string | undefined {
  if (css === undefined) return undefined;
  if (css === 'currentColor') return `${parsed.head}${parsed.utility}-current${parsed.tail}`;
  return `${parsed.head}${parsed.utility}-[${css}]${parsed.tail}`;
}

function colorClassFix(
  parsed: ParsedUtility,
  literal: string | undefined,
  hue: string | undefined,
  shade: number | undefined,
  run: RunState,
): ColorFix {
  // Opacity modifiers have no token equivalent, so those classes get no automatic fix.
  if (parsed.tail.startsWith('/')) return { replacement: undefined, suggestion: undefined };
  const fix = colorFixUtilityCss(parsed.utility, literal, hue, shade, run.context);
  return {
    replacement: formatColorUtility(parsed, fix.replacement),
    suggestion: formatColorUtility(parsed, fix.suggestion),
  };
}

/**
 * On-scale class for an off-scale one: `p-[13px]` becomes `p-3`, `rounded-[9px]` becomes
 * `rounded-[var(--bound-radius-lg)]`, and `text-[15px]` becomes
 * `text-[length:var(--bound-text-sm)]` so Tailwind resolves it as font-size rather than color.
 */
function spacingClassFix(
  parsed: ParsedUtility,
  length: { readonly px: number | undefined; readonly unit: string },
  family: ScaleFamily,
  run: RunState,
): LengthFix {
  const token = nearestScaleToken(family, length, run.context, run.options.fixScales);
  if (!token) return { suggestion: undefined, replacement: undefined };
  const value =
    family === 'space'
      ? token.suffix
      : family === 'text'
        ? `[length:var(${token.name})]`
        : `[var(${token.name})]`;
  const suggestion = `${parsed.head}${parsed.utility}-${value}${parsed.tail}`;
  return { suggestion, replacement: token.fixable ? suggestion : undefined };
}
