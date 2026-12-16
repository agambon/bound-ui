export type TokenTier = 'protected' | 'scoped';
export type ColorScheme = 'light' | 'dark';
export type ContrastMode = 'standard' | 'high';
export type ThemeMode = 'light' | 'dark' | 'light-contrast' | 'dark-contrast';
export type DensityMode = 'comfortable' | 'compact';
export type MotionMode = 'full' | 'reduced' | 'none';
export type ContrastRole = 'display' | 'text' | 'ui' | 'focus';

type JoinLayerNames<T extends readonly string[], Sep extends string> = T extends readonly [
  infer Head extends string,
  ...infer Tail extends readonly string[],
]
  ? Tail['length'] extends 0
    ? Head
    : `${Head}${Sep}${JoinLayerNames<Tail, Sep>}`
  : '';

// Canonical 6-layer CSS cascade order shared by @boundui/tokens, @boundui/contracts/literals, and @boundui/ui.
export const CSS_LAYER_NAMES = [
  'reset',
  'bound.tokens',
  'bound.base',
  'bound.components',
  'bound.app',
  'utilities',
] as const;
export type CssLayerName = (typeof CSS_LAYER_NAMES)[number];
export const CSS_LAYER_ORDER =
  `@layer ${CSS_LAYER_NAMES.join(', ')};` as `@layer ${JoinLayerNames<typeof CSS_LAYER_NAMES, ', '>};`;
// Canonical category list shared by the manifest schema in @boundui/contracts and search in @boundui/mcp.
export const TOKEN_CATEGORIES = [
  'color-neutral',
  'color-semantic',
  'color-syntax',
  'typography',
  'spacing',
  'border',
  'radius',
  'elevation',
  'z-index',
  'opacity',
  'icon',
  'focus',
  'motion',
  'density',
  'component',
] as const;
export type TokenCategory = (typeof TOKEN_CATEGORIES)[number];

export const PROTECTED_TOKEN_NAMES = [
  // Neutral OKLCH primitive ramp (12 steps)
  '--bound-neutral-50',
  '--bound-neutral-100',
  '--bound-neutral-150',
  '--bound-neutral-200',
  '--bound-neutral-300',
  '--bound-neutral-400',
  '--bound-neutral-500',
  '--bound-neutral-600',
  '--bound-neutral-700',
  '--bound-neutral-800',
  '--bound-neutral-900',
  '--bound-neutral-950',
  // Surfaces & overlays
  '--bound-surface-canvas',
  '--bound-surface-subtle',
  '--bound-surface-elevated',
  '--bound-surface-inset',
  '--bound-surface-scrim',
  // Text & links
  '--bound-text-primary',
  '--bound-text-secondary',
  '--bound-text-muted',
  '--bound-text-inverse',
  '--bound-text-link',
  '--bound-text-link-hover',
  // Borders
  '--bound-border-subtle',
  '--bound-border-default',
  '--bound-border-strong',
  // Interactive actions & states
  '--bound-action-primary-bg',
  '--bound-action-primary-hover',
  '--bound-action-primary-active',
  '--bound-action-primary-fg',
  '--bound-action-secondary-bg',
  '--bound-action-secondary-hover',
  '--bound-action-secondary-fg',
  '--bound-action-ghost-hover',
  '--bound-action-danger-bg',
  '--bound-action-danger-hover',
  '--bound-action-danger-fg',
  '--bound-selected-bg',
  '--bound-selected-fg',
  '--bound-selected-border',
  '--bound-disabled-bg',
  '--bound-disabled-fg',
  '--bound-selection-bg',
  '--bound-selection-fg',
  '--bound-focus-ring',
  // Semantic statuses
  '--bound-status-success-fg',
  '--bound-status-success-bg',
  '--bound-status-success-border',
  '--bound-status-warning-fg',
  '--bound-status-warning-bg',
  '--bound-status-warning-border',
  '--bound-status-danger-fg',
  '--bound-status-danger-bg',
  '--bound-status-danger-border',
  '--bound-status-info-fg',
  '--bound-status-info-bg',
  '--bound-status-info-border',
  // Categorical chart series (6 contrast-verified OKLCH hues for data visualization)
  '--bound-chart-1',
  '--bound-chart-2',
  '--bound-chart-3',
  '--bound-chart-4',
  '--bound-chart-5',
  '--bound-chart-6',
  // Code syntax & diff highlighting (consumed by Shiki CSS-variables theme)
  '--bound-syntax-keyword',
  '--bound-syntax-string',
  '--bound-syntax-number',
  '--bound-syntax-comment',
  '--bound-syntax-punct',
  '--bound-syntax-fn',
  '--bound-diff-add-bg',
  '--bound-diff-add-fg',
  '--bound-diff-remove-bg',
  '--bound-diff-remove-fg',
  // Typography
  '--bound-font-display',
  '--bound-font-sans',
  '--bound-font-mono',
  '--bound-text-xs',
  '--bound-text-sm',
  '--bound-text-base',
  '--bound-text-lg',
  '--bound-text-xl',
  '--bound-text-2xl',
  '--bound-text-3xl',
  '--bound-text-4xl',
  '--bound-text-5xl',
  '--bound-text-6xl',
  '--bound-leading-tight',
  '--bound-leading-normal',
  '--bound-leading-relaxed',
  '--bound-weight-regular',
  '--bound-weight-medium',
  '--bound-weight-semibold',
  '--bound-weight-bold',
  '--bound-tracking-tight',
  '--bound-tracking-normal',
  '--bound-tracking-wide',
  '--bound-measure-narrow',
  '--bound-measure-prose',
  '--bound-measure-wide',
  '--bound-measure-page',
  // Spacing scale (strict 2px / 4px rhythm)
  '--bound-space-0',
  '--bound-space-1',
  '--bound-space-2',
  '--bound-space-3',
  '--bound-space-4',
  '--bound-space-5',
  '--bound-space-6',
  '--bound-space-8',
  '--bound-space-10',
  '--bound-space-12',
  '--bound-space-16',
  // Borders, radii, shadows, z-index, opacity, icons, focus, motion
  '--bound-border-width-thin',
  '--bound-border-width-strong',
  '--bound-radius-none',
  '--bound-radius-sm',
  '--bound-radius-md',
  '--bound-radius-lg',
  '--bound-radius-full',
  '--bound-shadow-none',
  '--bound-shadow-sm',
  '--bound-shadow-md',
  '--bound-shadow-popover',
  '--bound-z-base',
  '--bound-z-sticky',
  '--bound-z-overlay',
  '--bound-z-popover',
  '--bound-z-toast',
  '--bound-opacity-disabled',
  '--bound-opacity-muted',
  '--bound-icon-sm',
  '--bound-icon-md',
  '--bound-icon-lg',
  '--bound-focus-ring-width',
  '--bound-focus-ring-offset',
  // Motion primitives (durations, easings, springs, displacement, scale, enabled flag)
  '--bound-duration-fast',
  '--bound-duration-base',
  '--bound-duration-slow',
  '--bound-duration-spring-snappy',
  '--bound-duration-spring',
  '--bound-duration-stagger',
  '--bound-duration-crossfade',
  '--bound-duration-spinner',
  '--bound-duration-ambient',
  '--bound-ease-standard',
  '--bound-ease-enter',
  '--bound-ease-exit',
  '--bound-ease-in-out',
  '--bound-ease-spring-snappy',
  '--bound-ease-spring',
  '--bound-motion-distance-sm',
  '--bound-motion-distance-md',
  '--bound-motion-scale-enter',
  '--bound-motion-enabled',
  // Density primitives
  '--bound-control-height-sm',
  '--bound-control-height-md',
  '--bound-control-height-lg',
  '--bound-cell-pad-x',
  '--bound-cell-pad-y',
  '--bound-surface-pad',
  '--bound-panel-pad',
  '--bound-panel-gap',
] as const;

export const SCOPED_TOKEN_NAMES = [
  '--bound-comp-badge-radius',
  '--bound-comp-button-radius',
  '--bound-comp-button-gap',
  '--bound-comp-input-bg',
  '--bound-comp-input-border',
  '--bound-comp-input-radius',
  '--bound-comp-dialog-bg',
  '--bound-comp-dialog-max-width',
  '--bound-comp-drawer-bg',
  '--bound-comp-drawer-width',
  '--bound-comp-menu-bg',
  '--bound-comp-popover-bg',
  '--bound-comp-tooltip-bg',
  '--bound-comp-tooltip-fg',
  '--bound-comp-tooltip-max-width',
  '--bound-comp-toast-bg',
  '--bound-comp-table-header-bg',
  '--bound-comp-table-row-hover',
  '--bound-comp-table-row-height',
  '--bound-comp-palette-max-width',
  '--bound-comp-card-bg',
  '--bound-comp-card-radius',
  '--bound-comp-progress-track-bg',
  '--bound-comp-progress-fill-bg',
  '--bound-comp-slider-track-bg',
  '--bound-comp-slider-range-bg',
  '--bound-comp-avatar-bg',
  '--bound-comp-avatar-fg',
  // Semantic spacing roles
  '--bound-inline-gap',
  '--bound-stack-gap',
  '--bound-group-gap',
  '--bound-section-gap',
  // Heading typography roles
  '--bound-type-h1-size',
  '--bound-type-h2-size',
  '--bound-type-h3-size',
  '--bound-type-h4-size',
  '--bound-type-h5-size',
  '--bound-type-h6-size',
] as const;

export const ALL_TOKEN_NAMES = [...PROTECTED_TOKEN_NAMES, ...SCOPED_TOKEN_NAMES] as const;

export type ProtectedTokenName = (typeof PROTECTED_TOKEN_NAMES)[number];
export type ScopedTokenName = (typeof SCOPED_TOKEN_NAMES)[number];
export type TokenName = (typeof ALL_TOKEN_NAMES)[number];

export interface ContrastPairMeasurement {
  readonly id: string;
  readonly theme: ThemeMode;
  readonly role: ContrastRole;
  readonly foregroundToken: TokenName;
  readonly backgroundToken: TokenName;
  readonly wcagRatio: number;
  readonly apcaLc: number;
  readonly minWcagRequired: number;
  readonly passesWcag: boolean;
  readonly passesApca: boolean;
  readonly inSrgbGamut: boolean;
}

export type MotionTokenKind = 'duration' | 'ease' | 'spring' | 'distance' | 'scale' | 'flag';

export interface MotionSpringMetadata {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  readonly dampingRatio: number;
  readonly overshootPercent: number;
  readonly t90Ms: number;
  readonly settlingMs: number;
  readonly stopCount: number;
}

export interface MotionTokenMetadata {
  readonly kind: MotionTokenKind;
  readonly reducedValue: string;
  readonly noneValue: string;
  readonly cssLinear?: string | undefined;
  readonly spring?: MotionSpringMetadata | undefined;
}

export type MotionProofId =
  | 'duration-monotonicity'
  | 'interactive-autofix-distinct'
  | 'interactive-settling-ceiling'
  | 'spring-damping-floor'
  | 'stagger-cascade-budget'
  | 'spatial-displacement-bounds'
  | 'bezier-validity'
  | 'reduced-motion-completeness';

export interface MotionProofMeasurement {
  readonly id: MotionProofId;
  readonly description: string;
  readonly passed: boolean;
  readonly detail: string;
  readonly tokens: readonly TokenName[];
}

export interface TokenManifestEntry {
  readonly name: TokenName;
  readonly path: string;
  readonly tier: TokenTier;
  readonly category: TokenCategory;
  readonly dtcgType: string;
  readonly description: string;
  readonly values: Readonly<Record<ThemeMode, string>>;
  readonly hexPreview?: Readonly<Record<ThemeMode, string>> | undefined;
  readonly inSrgbGamut?: Readonly<Record<ThemeMode, boolean>> | undefined;
  readonly motion?: MotionTokenMetadata | undefined;
}

export interface TokenManifest {
  readonly schemaVersion: 1;
  readonly prefix: '--bound-';
  readonly generatedAt: string;
  readonly tokens: readonly TokenManifestEntry[];
  readonly contrastPairs: readonly ContrastPairMeasurement[];
  readonly motionProofs: readonly MotionProofMeasurement[];
}

export type TokenUsageMap = Record<string, readonly string[]>;

export * from './brand-accent.js';
