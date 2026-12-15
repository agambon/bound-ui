import type { AtRule, Declaration, Node } from 'postcss';
import valueParser from 'postcss-value-parser';
import { CSS_WIDE_KEYWORDS, meaningfulNodes, varFirstName } from './css-governance.js';
import { FindingCollector, messages, type TextSpan } from './findings.js';
import type { LintRuleContext } from './index.js';
import type { SourcePosition } from './types.js';
import { PLAIN_NUMBER_RE } from './values.js';

export {
  checkTransitionDurationDecl,
  checkTransitionValue,
  findTransitionAllViolations,
  type TransitionViolation,
} from './css-transition.js';

const EXEMPT_WEIGHT_ATRULES: ReadonlySet<string> = new Set([
  'font-face',
  'property',
  'font-palette-values',
]);

const FONT_SIZE_KEYWORDS: ReadonlySet<string> = new Set([
  'xx-small',
  'x-small',
  'small',
  'medium',
  'large',
  'x-large',
  'xx-large',
  'xxx-large',
  'smaller',
  'larger',
]);

export const WEIGHT_SCALE: readonly {
  readonly value: number;
  readonly suffix: string;
  readonly tailwind: string;
}[] = [
  { value: 400, suffix: 'regular', tailwind: 'font-normal' },
  { value: 500, suffix: 'medium', tailwind: 'font-medium' },
  { value: 600, suffix: 'semibold', tailwind: 'font-semibold' },
  { value: 700, suffix: 'bold', tailwind: 'font-bold' },
];

const EXACT_WEIGHT_ENTRIES: Readonly<
  Record<string, { readonly suffix: string; readonly value: number }>
> = {
  '400': { suffix: 'regular', value: 400 },
  normal: { suffix: 'regular', value: 400 },
  '500': { suffix: 'medium', value: 500 },
  '600': { suffix: 'semibold', value: 600 },
  '700': { suffix: 'bold', value: 700 },
  bold: { suffix: 'bold', value: 700 },
};

export function isFontWeightCustomProperty(prop: string): boolean {
  const lower = prop.toLowerCase();
  return lower === '--font-weight' || lower.endsWith('-font-weight');
}

export function isInExemptFontWeightAtRule(decl: Declaration): boolean {
  let parent: Node | undefined = decl.parent;
  while (parent) {
    if (
      parent.type === 'atrule' &&
      EXEMPT_WEIGHT_ATRULES.has((parent as AtRule).name.toLowerCase())
    ) {
      return true;
    }
    parent = parent.parent;
  }
  return false;
}

export interface FontWeightFix {
  readonly replacement: string | undefined;
  readonly suggestion: string | undefined;
}

export function resolveFontWeightFix(raw: string, context: LintRuleContext): FontWeightFix {
  const lower = raw.trim().toLowerCase();
  const numeric = PLAIN_NUMBER_RE.test(lower) ? Number(lower) : undefined;
  const exactKey = numeric !== undefined && Number.isInteger(numeric) ? String(numeric) : lower;
  const exact = EXACT_WEIGHT_ENTRIES[exactKey];
  if (exact !== undefined) {
    const tokenName = `${context.tokenPrefix}weight-${exact.suffix}`;
    if (context.knownTokens.has(tokenName)) {
      const resolved = context.tokenWeight?.get(tokenName);
      if (resolved === undefined || resolved === exact.value) {
        const ref = `var(${tokenName})`;
        return { replacement: ref, suggestion: ref };
      }
    }
  }
  const target = numeric ?? (exactKey === 'normal' ? 400 : exactKey === 'bold' ? 700 : undefined);
  if (target === undefined || !Number.isFinite(target)) {
    return { replacement: undefined, suggestion: undefined };
  }
  let best: { name: string; distance: number; value: number } | undefined;
  for (const entry of WEIGHT_SCALE) {
    const name = `${context.tokenPrefix}weight-${entry.suffix}`;
    if (!context.knownTokens.has(name)) continue;
    const tokenValue = context.tokenWeight?.get(name) ?? entry.value;
    const distance = Math.abs(tokenValue - target);
    if (
      !best ||
      distance < best.distance ||
      (distance === best.distance && tokenValue < best.value)
    ) {
      best = { name, distance, value: tokenValue };
    }
  }
  return {
    replacement: undefined,
    suggestion: best ? `var(${best.name})` : undefined,
  };
}

export interface FontWeightViolation {
  readonly start: number;
  readonly end: number;
  readonly literal: string;
  readonly fix: FontWeightFix;
}

export function findOffScaleFontWeights(
  prop: string,
  text: string,
  context: LintRuleContext,
): FontWeightViolation[] {
  const out: FontWeightViolation[] = [];
  const nodes = meaningfulNodes(valueParser(text).nodes);
  if (nodes.length === 0) return out;

  if (prop === 'font') {
    for (const node of nodes) {
      if (node.type === 'div' && node.value === '/') break;
      if (node.type === 'function') {
        const fn = node.value.toLowerCase();
        if (fn === 'var') {
          const name = varFirstName(node);
          if (name && name.startsWith(`${context.tokenPrefix}weight-`)) continue;
        }
        break;
      }
      if (node.type !== 'word') continue;
      const lower = node.value.toLowerCase();
      if (FONT_SIZE_KEYWORDS.has(lower)) break;
      const unitParsed = valueParser.unit(node.value);
      if (unitParsed && unitParsed.unit !== '') {
        if (unitParsed.unit.toLowerCase() === 'deg' || unitParsed.unit.toLowerCase() === 'rad') {
          continue;
        }
        break;
      }
      if (lower === 'bold' || isNumericWeight(lower)) {
        out.push({
          start: node.sourceIndex,
          end: node.sourceEndIndex,
          literal: node.value,
          fix: resolveFontWeightFix(node.value, context),
        });
      }
    }
    return out;
  }

  if (
    nodes.length === 1 &&
    nodes[0]?.type === 'function' &&
    nodes[0].value.toLowerCase() === 'var'
  ) {
    const name = varFirstName(nodes[0]);
    if (name && name.startsWith(`${context.tokenPrefix}weight-`)) return out;
    out.push({
      start: nodes[0].sourceIndex,
      end: nodes[0].sourceEndIndex,
      literal: text.trim(),
      fix: { replacement: undefined, suggestion: `${context.tokenPrefix}weight-*` },
    });
    return out;
  }

  for (const node of nodes) {
    if (node.type !== 'word') continue;
    const lower = node.value.toLowerCase();
    if (CSS_WIDE_KEYWORDS.has(lower) || lower === 'bolder' || lower === 'lighter') continue;
    if (lower !== 'normal' && lower !== 'bold' && !isNumericWeight(lower)) continue;
    out.push({
      start: node.sourceIndex,
      end: node.sourceEndIndex,
      literal: node.value,
      fix: resolveFontWeightFix(node.value, context),
    });
  }
  return out;
}

export function checkFontWeightValue(
  collector: FindingCollector,
  prop: string,
  displayProp: string,
  span: TextSpan,
  context: LintRuleContext,
): void {
  if (!collector.wants('bound/no-off-scale-font-weight')) return;
  for (const violation of findOffScaleFontWeights(prop, span.text, context)) {
    const isUnknownVar = violation.fix.suggestion === `${context.tokenPrefix}weight-*`;
    collector.addInSpan(
      'bound/no-off-scale-font-weight',
      messages.offScaleFontWeight(
        violation.literal,
        `"${displayProp}"`,
        context.tokenPrefix,
        isUnknownVar ? undefined : violation.fix.suggestion,
      ),
      span,
      violation.start,
      violation.end,
      violation.fix.replacement,
      violation.fix.suggestion,
    );
  }
}

export function checkFontWeightNumeric(
  collector: FindingCollector,
  displayProp: string,
  value: number,
  start: SourcePosition,
  end: SourcePosition,
  range: readonly [number, number] | undefined,
  context: LintRuleContext,
): void {
  if (!collector.wants('bound/no-off-scale-font-weight')) return;
  const fix = resolveFontWeightFix(String(value), context);
  collector.add(
    'bound/no-off-scale-font-weight',
    messages.offScaleFontWeight(
      String(value),
      `"${displayProp}"`,
      context.tokenPrefix,
      fix.suggestion,
    ),
    start,
    end,
    {
      suggestion: fix.suggestion,
      edits:
        fix.replacement === undefined || range === undefined
          ? undefined
          : [{ start: range[0], end: range[1], text: `'${fix.replacement}'` }],
    },
  );
}

function isNumericWeight(word: string): boolean {
  if (!PLAIN_NUMBER_RE.test(word)) return false;
  const value = Number(word);
  return Number.isFinite(value) && value >= 1 && value <= 1000;
}
