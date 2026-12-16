import type { LintRuleId, LintRuleLevel } from '@boundui/contracts/literals';
import type { ComponentReplacement, LintDiagnostic } from './index.js';
import { advance } from './positions.js';
import type { LintFinding, SourcePosition, TextEdit } from './types.js';

/** Default enforcement level for every core rule when no per-rule override is configured. */
export const DEFAULT_RULE_LEVELS: Readonly<Record<LintRuleId, LintRuleLevel>> = {
  'bound/no-hardcoded-color': 'error',
  'bound/no-off-scale-spacing': 'error',
  'bound/no-unknown-token': 'error',
  'bound/no-protected-token-override': 'error',
  'bound/no-raw-html-controls': 'error',
  'bound/no-primitive-duplication': 'warn',
  'bound/no-inline-style-drift': 'error',
  'bound/no-arbitrary-z-index': 'error',
  'bound/no-raw-vh': 'error',
  'bound/no-transition-all': 'error',
  'bound/no-off-scale-font-weight': 'error',
  'bound/no-physical-direction': 'error',
  'bound/no-arbitrary-breakpoint': 'error',
  'bound/no-arbitrary-motion': 'error',
  'bound/no-layout-animation': 'error',
  'bound/require-reduced-motion': 'error',
};

/**
 * A run of source text with a known start. `offset` is the absolute source offset of
 * `text[0]`; it is undefined when a host parser gives no offsets, which only disables
 * fix edits, never diagnostics.
 */
export interface TextSpan {
  readonly text: string;
  readonly offset: number | undefined;
  readonly pos: SourcePosition;
}

export interface FindingExtras {
  readonly suggestion?: string | undefined;
  readonly edits?: readonly TextEdit[] | undefined;
  readonly requiredImport?: ComponentReplacement | undefined;
}

export class FindingCollector {
  readonly findings: LintFinding[] = [];
  private readonly enabled: ReadonlySet<LintRuleId> | undefined;
  private readonly ruleLevels: Partial<Record<LintRuleId, LintRuleLevel>> | undefined;

  constructor(
    rules: readonly LintRuleId[] | undefined,
    ruleLevels?: Partial<Record<LintRuleId, LintRuleLevel>> | undefined,
  ) {
    this.enabled = rules ? new Set(rules) : undefined;
    this.ruleLevels = ruleLevels;
  }

  private levelOf(ruleId: LintRuleId): LintRuleLevel {
    return this.ruleLevels?.[ruleId] ?? DEFAULT_RULE_LEVELS[ruleId];
  }

  wants(ruleId: LintRuleId): boolean {
    if (this.enabled !== undefined && !this.enabled.has(ruleId)) return false;
    return this.levelOf(ruleId) !== 'off';
  }

  add(
    ruleId: LintRuleId,
    message: string,
    start: SourcePosition,
    end: SourcePosition,
    extras: FindingExtras = {},
  ): void {
    if (!this.wants(ruleId)) return;
    const level = this.levelOf(ruleId);
    this.findings.push({
      ruleId,
      severity: level === 'warn' ? 'warning' : 'error',
      message,
      line: start.line,
      column: start.column,
      endLine: end.line,
      endColumn: end.column,
      ...(extras.suggestion === undefined ? {} : { suggestion: extras.suggestion }),
      ...(extras.edits === undefined || extras.edits.length === 0 ? {} : { edits: extras.edits }),
      ...(extras.requiredImport === undefined ? {} : { requiredImport: extras.requiredImport }),
    });
  }

  /**
   * Reports a sub range of a span. `replacement` becomes an applied edit when offsets are
   * known; `suggestion` is the advisory text shown to people and defaults to the replacement,
   * so a fix that is too lossy to apply automatically can still name the nearest token.
   */
  addInSpan(
    ruleId: LintRuleId,
    message: string,
    span: TextSpan,
    index: number,
    endIndex: number,
    replacement: string | undefined,
    suggestion: string | undefined = replacement,
    editRange?: { readonly start: number; readonly end: number } | undefined,
  ): void {
    const start = positionInSpan(span, index);
    const end = advance(start, span.text.slice(index, endIndex));
    const editStart = editRange?.start ?? index;
    const editEnd = editRange?.end ?? endIndex;
    const edits =
      replacement === undefined || span.offset === undefined
        ? undefined
        : [
            {
              start: span.offset + editStart,
              end: span.offset + editEnd,
              text: replacement,
              original: span.text.slice(editStart, editEnd),
            },
          ];
    this.add(ruleId, message, start, end, { suggestion, edits });
  }

  sorted(): LintFinding[] {
    return [...this.findings].sort(compareDiagnostics);
  }
}

const lineStartsCache = new WeakMap<TextSpan, number[]>();

/**
 * Position of `span.text[index]`. Line starts are indexed once per span and searched,
 * so a long class list or value with thousands of findings stays linear instead of
 * rescanning the text for every finding.
 */
function positionInSpan(span: TextSpan, index: number): SourcePosition {
  let starts = lineStartsCache.get(span);
  if (!starts) {
    starts = [0];
    const { text } = span;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text.charCodeAt(i);
      if (ch === 10 || (ch === 13 && text.charCodeAt(i + 1) !== 10)) starts.push(i + 1);
    }
    lineStartsCache.set(span, starts);
  }
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if ((starts[mid] as number) <= index) low = mid;
    else high = mid - 1;
  }
  if (low === 0) return { line: span.pos.line, column: span.pos.column + index };
  return { line: span.pos.line + low, column: index - (starts[low] as number) + 1 };
}

/** The part of `span` that starts at `index` and holds `text`, with its own source position. */
export function subSpan(span: TextSpan, index: number, text: string): TextSpan {
  return {
    text,
    offset: span.offset === undefined ? undefined : span.offset + index,
    pos: positionInSpan(span, index),
  };
}

/**
 * Orders strings by UTF-16 code units. Unlike localeCompare it never depends on the
 * host's ICU data or locale, so sorted output is byte identical on every machine.
 */
export function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareDiagnostics(a: LintDiagnostic, b: LintDiagnostic): number {
  return (
    a.line - b.line ||
    a.column - b.column ||
    a.endLine - b.endLine ||
    a.endColumn - b.endColumn ||
    compareCodeUnits(a.ruleId, b.ruleId) ||
    compareCodeUnits(a.message, b.message)
  );
}

/** Drops fix metadata so callers receive exactly the public LintDiagnostic shape. */
export function toDiagnostic(finding: LintFinding): LintDiagnostic {
  const { edits: _edits, requiredImport: _requiredImport, ...diagnostic } = finding;
  return diagnostic;
}

export function splitClassTokens(
  text: string,
): { readonly token: string; readonly index: number }[] {
  return [...text.matchAll(/\S+/g)].map((m) => ({ token: m[0], index: m.index }));
}

function withSuggestion(base: string, suggestion: string | undefined): string {
  return suggestion === undefined ? `${base}.` : `${base} such as ${suggestion}.`;
}

/** Diagnostic copy lives here so CSS, TSX, and plugin output stay word for word identical. */
export const messages = {
  hardcodedColor: (literal: string, where: string, prefix: string, suggestion?: string) =>
    withSuggestion(
      `Hardcoded color "${literal}" in ${where}; use a ${prefix}* color token`,
      suggestion,
    ),
  paletteClass: (token: string, prefix: string, suggestion?: string) =>
    withSuggestion(
      `Tailwind palette class "${token}" bypasses the token system; use a ${prefix}* color token`,
      suggestion,
    ),
  offScaleLength: (
    literal: string,
    where: string,
    prefix: string,
    family: string,
    suggestion?: string,
  ) =>
    withSuggestion(
      `Off-scale length "${literal}" in ${where}; use a ${prefix}${family}-* token`,
      suggestion,
    ),
  offScaleStep: (token: string, prefix: string, suggestion?: string) =>
    withSuggestion(
      `Spacing class "${token}" is not on the ${prefix}space-* scale; use an on-scale step`,
      suggestion,
    ),
  offScaleTextStep: (token: string, prefix: string, suggestion?: string) =>
    withSuggestion(
      `Font size class "${token}" is not on the ${prefix}text-* scale; use a ${prefix}text-* token`,
      suggestion,
    ),
  unknownToken: (name: string, suggestion?: string) =>
    suggestion === undefined
      ? `Unknown token "${name}" is not in the token registry.`
      : `Unknown token "${name}" is not in the token registry; did you mean ${suggestion}?`,
  protectedOverride: (name: string, prefix: string) =>
    `Protected token "${name}" may only be declared in protected token sources; declare a scoped ${prefix}comp-* token instead.`,
  rawControl: (tag: string, replacement: ComponentReplacement, labeled = false) =>
    `Use <${replacement.component}> from "${replacement.importPath}"${labeled ? ' with its required label prop' : ''} instead of a raw <${tag}> element.`,
  inlineStyle: (property: string, literal: string, prefix: string, suggestion?: string) =>
    withSuggestion(
      `Inline style "${property}" uses raw value ${literal}; use a ${prefix}* token`,
      suggestion,
    ),
  arbitraryZIndex: (literal: string, where: string, prefix: string) =>
    `Arbitrary z-index "${literal}" in ${where}; use a ${prefix}z-* token (${prefix}z-base, ${prefix}z-sticky, ${prefix}z-overlay, ${prefix}z-popover, ${prefix}z-toast).`,
  rawVh: (literal: string, where: string) =>
    `Raw viewport height "${literal}" in ${where} shifts under mobile browser chrome; use dvh for app shells and drawers or svh for hero sections.`,
  transitionAll: (where: string, omitted: boolean) =>
    `${omitted ? `Transition in ${where} omits transition-property (defaults to "all")` : `Transitioning "all" in ${where}`}; list explicit compositor properties (opacity, transform, translate, scale) or acceptable paint properties (color, background-color, border-color), and avoid layout properties (width, height, top, left, margin, padding).`,
  offScaleFontWeight: (literal: string, where: string, prefix: string, suggestion?: string) =>
    withSuggestion(
      `Raw or off-scale font weight "${literal}" in ${where}; use a ${prefix}weight-* token`,
      suggestion,
    ),
  physicalProperty: (prop: string, logical: string) =>
    `Physical CSS property "${prop}" does not flip in RTL layouts; use logical "${logical}" instead.`,
  physicalDirection: (physical: string, where: string, logical: string) =>
    `Physical direction "${physical}" in ${where} does not flip in RTL layouts; use logical "${logical}" instead.`,
  arbitraryBreakpoint: (literal: string, where: string, nearestLabel: string) =>
    `Arbitrary breakpoint "${literal}" in ${where}; use a canonical rem breakpoint (sm: 40rem, md: 48rem, lg: 64rem, xl: 75rem), nearest is ${nearestLabel}.`,
  arbitraryMotionDuration: (literal: string, where: string, prefix: string, suggestion?: string) =>
    withSuggestion(
      `Arbitrary motion duration "${literal}" in ${where}; use a ${prefix}duration-* token`,
      suggestion,
    ),
  arbitraryMotionEasing: (literal: string, where: string, prefix: string, suggestion?: string) =>
    withSuggestion(
      `Arbitrary motion easing "${literal}" in ${where}; use a ${prefix}ease-* token`,
      suggestion,
    ),
  arbitraryMotionAnimation: (literal: string, where: string, prefix: string) =>
    `Arbitrary animation utility "${literal}" in ${where}; define governed CSS keyframes using ${prefix}duration-* and ${prefix}ease-* tokens instead.`,
  arbitraryMotionJs: (what: string, where: string, suggestion: string) =>
    `Arbitrary motion ${what} in ${where}; use ${suggestion} instead.`,
  layoutAnimation: (property: string, where: string, alternative: string) =>
    `Animating layout property "${property}" in ${where} triggers layout reflow; animate compositor properties (${alternative}) instead.`,
  requireReducedMotion: (where: string, prefix: string) =>
    `Animation in ${where} has no reduced-motion guard; use a zero-in-reduced ${prefix}duration-* token, wrap in @media (prefers-reduced-motion: no-preference), or provide @media (prefers-reduced-motion: reduce) plus [data-motion="reduced"] and [data-motion="none"] (or [data-motion]:not([data-motion="full"])) overrides.`,
  requireReducedMotionTailwind: (token: string) =>
    `Animation class "${token}" has no reduced-motion guard; prefix with motion-safe: or pair with motion-reduce:animate-none.`,
  requireReducedMotionInline: (property: string, prefix: string) =>
    `Inline animation "${property}" has no reduced-motion guard; use a zero-in-reduced ${prefix}duration-* token or move the animation to a guarded stylesheet rule.`,
  requireReducedMotionSmil: (tag: string, prefix: string) =>
    `SVG SMIL element <${tag}> ignores CSS data-motion and prefers-reduced-motion; use CSS or JS transitions with ${prefix}duration-* tokens or resolveMotionForElement, or document an exception with /* reduced-motion: reason */.`,
  requireReducedMotionJs: (what: string) =>
    `${what} has no reduced-motion guard; check resolveMotionForElement or selectMotionTransition from "@boundui/tokens/motion", match prefers-reduced-motion, or document an exception with /* reduced-motion: reason */.`,
  requireReducedMotionScrollCss: (where: string) =>
    `Smooth scrolling in ${where} has no reduced-motion guard; wrap in @media (prefers-reduced-motion: no-preference), or provide scroll-behavior: auto overrides under @media (prefers-reduced-motion: reduce) plus [data-motion="reduced"] and [data-motion="none"] (or [data-motion]:not([data-motion="full"])).`,
  requireReducedMotionScrollInline: (property: string) =>
    `Inline smooth scrolling "${property}" has no reduced-motion guard; move it to a guarded stylesheet rule or document an exception with /* reduced-motion: reason */.`,
  requireReducedMotionViewTransitionCss: () =>
    `Cross-document @view-transition navigation has no reduced-motion guard; wrap in @media (prefers-reduced-motion: no-preference) or document an exception with /* reduced-motion: reason */.`,
  requireReducedMotionScrollTailwind: (token: string) =>
    `Smooth scroll class "${token}" has no reduced-motion guard; prefix with motion-safe: or pair with motion-reduce:scroll-auto.`,
};
