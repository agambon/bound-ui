export type ArmKey = 'unprimed' | 'baseline' | 'bound-pass1' | 'bound-governed';
export type CompareArmKey = 'unprimed' | 'baseline';
export type CategoryFilter = 'all' | 'forms' | 'data' | 'overlays';

export const ARM_ORDER: readonly ArmKey[] = [
  'unprimed',
  'baseline',
  'bound-pass1',
  'bound-governed',
];

export const ARM_META: Readonly<Record<ArmKey, { label: string; detail: string }>> = {
  unprimed: {
    label: '1. Plain React + CSS',
    detail: 'Written style and WCAG guide, custom CSS Modules',
  },
  baseline: {
    label: '2. CSS tokens + style guide',
    detail: 'Bound UI tokens.css pre-loaded plus a 60-line guide',
  },
  'bound-pass1': {
    label: '3. Bound UI + MCP (first try)',
    detail: 'Locked @bound/ui components and live @bound/mcp docs, no fixes',
  },
  'bound-governed': {
    label: '4. Bound UI + MCP + auto-check',
    detail: 'Locked @bound/ui, @bound/mcp, and up to 1 automatic TS/lint fix',
  },
};

export const COMPARE_OPTIONS = [
  { value: 'unprimed', label: 'vs. Plain React + CSS' },
  { value: 'baseline', label: 'vs. CSS tokens + style guide' },
] as const;

export const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All 16 screens' },
  { value: 'forms', label: 'Forms & Controls' },
  { value: 'data', label: 'Data & Audit' },
  { value: 'overlays', label: 'Overlays & Mobile' },
] as const;

export const SYSTEM_RULES = new Set([
  'bound/no-raw-html-controls',
  'bound/no-unknown-token',
  'bound/no-protected-token-override',
]);

export function matchesCategory(category: string, filter: CategoryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'forms') {
    return [
      'Complex Forms',
      'Access Control',
      'Developer Config',
      'Controls & Density',
      'Gradual Rollout',
      'Progress & States',
    ].includes(category);
  }
  if (filter === 'data') {
    return [
      'Data Display',
      'Dense Financial',
      'Dark & High Contrast',
      'Audit & Provenance',
      'Resilience States',
    ].includes(category);
  }
  return [
    'Overlays & RTL',
    'Safety Overlays',
    'Keyboard Power UI',
    'Form Inside Dialog',
    'Responsive 390px',
  ].includes(category);
}

export const RULE_LABELS: Readonly<Record<string, string>> = {
  'bound/no-hardcoded-color': 'Hardcoded hex, rgb, or oklch colors',
  'bound/no-off-scale-spacing': 'Custom pixel sizes outside the spacing scale',
  'bound/no-arbitrary-motion': 'Unlisted animation durations or easings',
  'bound/no-off-scale-font-weight': 'Raw font-weight numbers instead of tokens',
  'bound/no-raw-html-controls': 'Raw HTML buttons, inputs, or tables instead of @bound/ui',
  'bound/require-reduced-motion': 'Animations that ignore prefers-reduced-motion',
  'bound/no-arbitrary-z-index': 'Arbitrary z-index numbers outside the layering scale',
  'bound/no-arbitrary-breakpoint': 'One-off media query widths outside the 4 breakpoints',
  'bound/no-raw-vh': 'Raw vh heights that jump under mobile browser bars',
  'bound/no-unknown-token': 'Invented or misspelled CSS variable names',
  'bound/no-transition-all': 'Unscoped transition: all declarations',
  'bound/no-physical-direction': 'Physical left/right CSS that breaks right-to-left layouts',
};

export const PASS1_MISTAKES: Readonly<Record<string, { headline: string; detail: string }>> = {
  'ops-alert-table': {
    headline: 'missed destructuring on useToast() (3 TS errors)',
    detail:
      'Wrote const toast = useToast() instead of const { toast } = useToast(), causing 3 TypeScript call-site errors. The automated check returned the compiler output and Claude fixed the destructuring on the first pass.',
  },
  'kpi-telemetry-strip': {
    headline: 'missed destructuring on useToast() (1 TS error)',
    detail:
      'Same const toast = useToast() slip as the alert queue. Fixed in 1 automated pass after reading the TypeScript error.',
  },
  'audit-log-viewer': {
    headline: 'omitted its CSS module import (13 TS errors, failed render)',
    detail:
      'Referenced styles.* classes without importing ./Component.module.css at the top of the file, which caused 13 TypeScript errors and a runtime ReferenceError. Adding the missing import fixed every error in 1 pass.',
  },
  'loading-empty-error-states': {
    headline: 'guessed width="third" on Skeleton (1 TS error)',
    detail:
      'Passed width="third" to <Skeleton />, which only accepts quarter, half, three-quarters, or full. TypeScript caught the invalid union value and the repair pass swapped it to width="quarter".',
  },
  'feature-flag-rollout': {
    headline: 'wrote raw font-weight: 600 in CSS (1 lint error)',
    detail:
      'Compiled cleanly with 0 TypeScript errors, but wrote font-weight: 600 directly in the CSS module instead of var(--bound-weight-semibold). @bound/lint flagged the line and the repair pass replaced it with the token.',
  },
};
