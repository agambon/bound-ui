import { BREAKPOINT_NAMES } from '@boundui/contracts/literals';
import {
  findArbitraryMediaWidths,
  isCanonicalRemBreakpoint,
  nearestBreakpoint,
} from './css-layout-governance.js';
import { messages, type TextSpan } from './findings.js';
import {
  PALETTE_VALUE_RE,
  TAILWIND_PALETTE_HUES,
  decodeTailwindArbitrary,
  lastTopLevelColon,
  parseUtility,
  type ParsedUtility,
} from './tailwind.js';
import type { RunState } from './tsx-ast.js';
import { PLAIN_NUMBER_RE } from './values.js';

const PHYSICAL_PREFIX_MAP: Readonly<Record<string, string>> = {
  'rounded-tl': 'rounded-ss',
  'rounded-tr': 'rounded-se',
  'rounded-bl': 'rounded-es',
  'rounded-br': 'rounded-ee',
  'rounded-l': 'rounded-s',
  'rounded-r': 'rounded-e',
  'border-l': 'border-s',
  'border-r': 'border-e',
  'scroll-ml': 'scroll-ms',
  'scroll-mr': 'scroll-me',
  'scroll-pl': 'scroll-ps',
  'scroll-pr': 'scroll-pe',
  right: 'end',
  left: 'start',
  ml: 'ms',
  mr: 'me',
  pl: 'ps',
  pr: 'pe',
};

const PHYSICAL_PREFIX_UTILITIES: readonly string[] = Object.keys(PHYSICAL_PREFIX_MAP).sort(
  (a, b) => b.length - a.length,
);

const BARE_PHYSICAL_MAP: Readonly<Record<string, string>> = {
  'text-left': 'text-start',
  'text-right': 'text-end',
  'float-left': 'float-start',
  'float-right': 'float-end',
  'clear-left': 'clear-start',
  'clear-right': 'clear-end',
  'border-l': 'border-s',
  'border-r': 'border-e',
  'rounded-l': 'rounded-s',
  'rounded-r': 'rounded-e',
  'rounded-tl': 'rounded-ss',
  'rounded-tr': 'rounded-se',
  'rounded-bl': 'rounded-es',
  'rounded-br': 'rounded-ee',
};

const SPACING_INSET_KEYWORDS: ReadonlySet<string> = new Set([
  'px',
  'auto',
  'full',
  'screen',
  'dvw',
  'svw',
  'lvw',
  'min',
  'max',
  'fit',
]);

const BORDER_COLOR_KEYWORDS: ReadonlySet<string> = new Set([
  'white',
  'black',
  'transparent',
  'current',
  'inherit',
]);

const RADIUS_KEYWORDS: ReadonlySet<string> = new Set([
  'none',
  'xs',
  'sm',
  'md',
  'lg',
  'xl',
  '2xl',
  '3xl',
  'full',
]);

const CANONICAL_BREAKPOINT_SET: ReadonlySet<string> = new Set(BREAKPOINT_NAMES);

const INTEGER_RE = /^\d+$/;
const FRACTION_DENOMINATOR_RE = /^\/[1-9]\d*$/;
const OPACITY_MODIFIER_RE = /^\/(?:\d+(?:\.\d+)?|\[[^\]]+\]|\([^)]+\))$/;
const PAREN_VAR_RE = /^\((?:[a-z-]+:)?(--[A-Za-z0-9_-]+)\)$/;
const ARBITRARY_BREAKPOINT_VARIANT_RE = /^(min|max)-\[([^\]]+)\]$/;
const NAMED_XL_BREAKPOINT_VARIANT_RE = /^(max-)?([1-9]\d*xl)$/;
const MEDIA_VARIANT_RE = /^@media\b([\s\S]*)$/i;
const CENTERING_TRANSFORM_RE = /^-?translate-x-(?:1\/2|\[-?50%\])$/;

export interface TailwindLayoutOptions {
  readonly hasCenteringTransform?: boolean | undefined;
}

/** True when a class token applies a physical horizontal centering transform (`-translate-x-1/2`, etc.). */
export function isHorizontalCenteringToken(token: string): boolean {
  const variantEnd = lastTopLevelColon(token) + 1;
  let base = token.slice(variantEnd);
  if (base.startsWith('!')) base = base.slice(1);
  if (base.endsWith('!')) base = base.slice(0, -1);
  return CENTERING_TRANSFORM_RE.test(base);
}

function isValidPhysicalUtilityValue(parsed: ParsedUtility): boolean {
  const slashPart = parsed.tail.replace(/!$/, '');
  const negative = parsed.head.endsWith('-');

  if (parsed.utility === 'border-l' || parsed.utility === 'border-r') {
    if (negative) return false;
    if (slashPart === '' && INTEGER_RE.test(parsed.value)) return true;
    if (slashPart !== '' && !OPACITY_MODIFIER_RE.test(slashPart)) return false;
    if (parsed.arbitrary !== undefined || PAREN_VAR_RE.test(parsed.value)) return true;
    if (BORDER_COLOR_KEYWORDS.has(parsed.value)) return true;
    const palette = PALETTE_VALUE_RE.exec(parsed.value);
    return palette !== null && TAILWIND_PALETTE_HUES.has(palette[1] as string);
  }

  if (parsed.utility.startsWith('rounded-')) {
    if (negative || slashPart !== '') return false;
    return (
      parsed.arbitrary !== undefined ||
      PAREN_VAR_RE.test(parsed.value) ||
      RADIUS_KEYWORDS.has(parsed.value)
    );
  }

  // Spacing and inset prefixes: ml, mr, pl, pr, left, right, scroll-ml, scroll-mr, scroll-pl, scroll-pr.
  if (slashPart !== '') {
    return INTEGER_RE.test(parsed.value) && FRACTION_DENOMINATOR_RE.test(slashPart);
  }
  return (
    parsed.arbitrary !== undefined ||
    PAREN_VAR_RE.test(parsed.value) ||
    PLAIN_NUMBER_RE.test(parsed.value) ||
    SPACING_INSET_KEYWORDS.has(parsed.value)
  );
}

export function checkTailwindPhysicalDirection(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
  tokenEnd: number,
  options: TailwindLayoutOptions,
): void {
  const { collector } = run;
  if (!collector.wants('bound/no-physical-direction')) return;

  const variantEnd = lastTopLevelColon(token) + 1;
  let head = token.slice(0, variantEnd);
  let base = token.slice(variantEnd);
  let tail = '';
  if (base.startsWith('!')) {
    head += '!';
    base = base.slice(1);
  }
  if (base.endsWith('!')) {
    tail = '!';
    base = base.slice(0, -1);
  }
  const bareLogical = BARE_PHYSICAL_MAP[base];
  if (bareLogical !== undefined) {
    const suggestion = `${head}${bareLogical}${tail}`;
    collector.addInSpan(
      'bound/no-physical-direction',
      messages.physicalDirection(token, `class "${token}"`, suggestion),
      span,
      index,
      tokenEnd,
      undefined,
      suggestion,
    );
    return;
  }

  const parsed = parseUtility(token, PHYSICAL_PREFIX_UTILITIES);
  if (!parsed || !isValidPhysicalUtilityValue(parsed)) return;

  // Replacing left-1/2 or right-1/2 with start-1/2 breaks centering when paired with -translate-x-1/2 in RTL.
  const slashPart = parsed.tail.replace(/!$/, '');
  if (
    options.hasCenteringTransform &&
    (parsed.utility === 'left' || parsed.utility === 'right') &&
    !parsed.head.endsWith('-') &&
    ((parsed.value === '1' && slashPart === '/2') ||
      (parsed.arbitrary !== undefined && parsed.arbitrary.trim() === '50%'))
  ) {
    return;
  }

  const logicalUtility = PHYSICAL_PREFIX_MAP[parsed.utility];
  if (logicalUtility === undefined) return;
  const suggestion = `${parsed.head}${logicalUtility}-${parsed.value}${parsed.tail}`;
  collector.addInSpan(
    'bound/no-physical-direction',
    messages.physicalDirection(token, `class "${token}"`, suggestion),
    span,
    index,
    tokenEnd,
    undefined,
    suggestion,
  );
}

export function checkTailwindBreakpoints(
  run: RunState,
  span: TextSpan,
  token: string,
  index: number,
): void {
  const { collector } = run;
  if (!collector.wants('bound/no-arbitrary-breakpoint')) return;
  const variantEnd = lastTopLevelColon(token);
  if (variantEnd === -1) return;

  for (const variant of splitTopLevelVariants(token.slice(0, variantEnd))) {
    // Container query variants (`@min-[...]`, `@max-[...]`, `@2xl`) are exempt, matching CSS `@container`.
    const arbitraryMatch = ARBITRARY_BREAKPOINT_VARIANT_RE.exec(variant.text);
    if (arbitraryMatch && arbitraryMatch[2] !== undefined) {
      const raw = arbitraryMatch[2].trim();
      if (isCanonicalRemBreakpoint(raw)) continue;
      const nearest = nearestBreakpoint(raw);
      const suggestion = `${arbitraryMatch[1] === 'max' ? `max-${nearest.name}` : nearest.name}:`;
      collector.addInSpan(
        'bound/no-arbitrary-breakpoint',
        messages.arbitraryBreakpoint(variant.text, `class "${token}"`, nearest.label),
        span,
        index + variant.offset,
        index + variant.offset + variant.text.length,
        undefined,
        suggestion,
      );
      continue;
    }

    const namedXl = NAMED_XL_BREAKPOINT_VARIANT_RE.exec(variant.text);
    if (namedXl && namedXl[2] !== undefined && !CANONICAL_BREAKPOINT_SET.has(namedXl[2])) {
      const suggestion = namedXl[1] === 'max-' ? 'max-xl:' : 'xl:';
      collector.addInSpan(
        'bound/no-arbitrary-breakpoint',
        messages.arbitraryBreakpoint(variant.text, `class "${token}"`, 'xl (75rem)'),
        span,
        index + variant.offset,
        index + variant.offset + variant.text.length,
        undefined,
        suggestion,
      );
      continue;
    }

    if (variant.text.startsWith('[') && variant.text.endsWith(']')) {
      const decoded = decodeTailwindArbitrary(variant.text.slice(1, -1)).trim();
      const mediaMatch = MEDIA_VARIANT_RE.exec(decoded);
      if (!mediaMatch || mediaMatch[1] === undefined) continue;
      for (const match of findArbitraryMediaWidths(mediaMatch[1])) {
        const nearest = nearestBreakpoint(match.raw);
        collector.addInSpan(
          'bound/no-arbitrary-breakpoint',
          messages.arbitraryBreakpoint(match.raw, `class "${token}"`, nearest.label),
          span,
          index + variant.offset,
          index + variant.offset + variant.text.length,
          undefined,
          nearest.value,
        );
      }
    }
  }
}

export function splitTopLevelVariants(
  prefix: string,
): { readonly text: string; readonly offset: number }[] {
  const out: { readonly text: string; readonly offset: number }[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= prefix.length; i += 1) {
    const ch = prefix[i];
    if (ch === '[' || ch === '(') depth += 1;
    else if ((ch === ']' || ch === ')') && depth > 0) depth -= 1;
    else if ((ch === ':' && depth === 0) || i === prefix.length) {
      if (i > start) out.push({ text: prefix.slice(start, i), offset: start });
      start = i + 1;
    }
  }
  return out;
}
