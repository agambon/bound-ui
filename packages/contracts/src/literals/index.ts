import {
  CSS_LAYER_NAMES,
  CSS_LAYER_ORDER,
  type ColorScheme,
  type ContrastMode,
  type ContrastRole,
  type CssLayerName,
  type DensityMode,
  type MotionMode,
  type MotionProofId,
  type MotionTokenKind,
  type ThemeMode,
  type TokenTier,
} from '@boundui/tokens';

// Zero-dependency literal unions and pure shared types imported by @boundui/ui, @boundui/lint, and @boundui/web.
export const GOVERNED_PACKAGE_SCOPE = '@boundui' as const;
export const GOVERNED_PACKAGES = {
  tokens: `${GOVERNED_PACKAGE_SCOPE}/tokens`,
  contracts: `${GOVERNED_PACKAGE_SCOPE}/contracts`,
  ui: `${GOVERNED_PACKAGE_SCOPE}/ui`,
  lint: `${GOVERNED_PACKAGE_SCOPE}/lint`,
  mcp: `${GOVERNED_PACKAGE_SCOPE}/mcp`,
  cli: `${GOVERNED_PACKAGE_SCOPE}/cli`,
} as const;
export const GOVERNED_UI_PACKAGE = GOVERNED_PACKAGES.ui;

export { CSS_LAYER_NAMES, CSS_LAYER_ORDER };
export type {
  ColorScheme,
  ContrastMode,
  ContrastRole,
  CssLayerName,
  DensityMode,
  MotionMode,
  MotionProofId,
  MotionTokenKind,
  ThemeMode,
  TokenTier,
};
export * from './breakpoints.js';
export * from './contract-types.js';

export const COLOR_SCHEMES = ['light', 'dark'] as const satisfies readonly ColorScheme[];
export const CONTRAST_MODES = ['standard', 'high'] as const satisfies readonly ContrastMode[];
export const THEME_MODES = [
  'light',
  'dark',
  'light-contrast',
  'dark-contrast',
] as const satisfies readonly ThemeMode[];
export const CONTRAST_ROLES = [
  'display',
  'text',
  'ui',
  'focus',
] as const satisfies readonly ContrastRole[];
export const TOKEN_TIERS = ['protected', 'scoped'] as const satisfies readonly TokenTier[];
export const MOTION_TOKEN_KINDS = [
  'duration',
  'ease',
  'spring',
  'distance',
  'scale',
  'flag',
] as const satisfies readonly MotionTokenKind[];
export const MOTION_PROOF_IDS = [
  'duration-monotonicity',
  'interactive-autofix-distinct',
  'interactive-settling-ceiling',
  'spring-damping-floor',
  'stagger-cascade-budget',
  'spatial-displacement-bounds',
  'bezier-validity',
  'reduced-motion-completeness',
] as const satisfies readonly MotionProofId[];

export interface ThemeMeta {
  /** Title case name for buttons, headings, and table columns. */
  readonly label: string;
  /** Lowercase name that reads naturally mid sentence, such as "in the light high contrast theme". */
  readonly sentenceName: string;
  /** Compact name for tight badges and segmented labels where width is constrained. */
  readonly shortLabel: string;
}

// One canonical naming record, so the site, specs, and agents never disagree on what a theme is called.
export const THEME_META: Readonly<Record<ThemeMode, ThemeMeta>> = {
  light: { label: 'Light', sentenceName: 'light', shortLabel: 'Light' },
  dark: { label: 'Dark', sentenceName: 'dark', shortLabel: 'Dark' },
  'light-contrast': {
    label: 'Light high contrast',
    sentenceName: 'light high contrast',
    shortLabel: 'Light HC',
  },
  'dark-contrast': {
    label: 'Dark high contrast',
    sentenceName: 'dark high contrast',
    shortLabel: 'Dark HC',
  },
};

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const CONTRAST_PREFERENCES = ['system', 'standard', 'high'] as const;
export type ContrastPreference = (typeof CONTRAST_PREFERENCES)[number];

/** Resolves the combined token palette key from an independent color scheme and contrast mode. */
export function resolveThemeMode(scheme: ColorScheme, contrast: ContrastMode): ThemeMode {
  if (contrast === 'high') return scheme === 'dark' ? 'dark-contrast' : 'light-contrast';
  return scheme;
}

export const DENSITY_MODES = ['comfortable', 'compact'] as const satisfies readonly DensityMode[];

export const MOTION_MODES = ['full', 'reduced', 'none'] as const satisfies readonly MotionMode[];

export const MOTION_PREFERENCES = ['system', 'full', 'reduced'] as const;
export type MotionPreference = (typeof MOTION_PREFERENCES)[number];

export const DIRECTIONS = ['ltr', 'rtl'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const BUTTON_VARIANTS = ['primary', 'secondary', 'ghost', 'destructive'] as const;
export type ButtonVariant = (typeof BUTTON_VARIANTS)[number];

export const ICON_BUTTON_VARIANTS = ['secondary', 'ghost', 'destructive'] as const;
export type IconButtonVariant = (typeof ICON_BUTTON_VARIANTS)[number];

export const ALERT_DIALOG_CONFIRM_VARIANTS = ['destructive', 'primary'] as const;
export type AlertDialogConfirmVariant = (typeof ALERT_DIALOG_CONFIRM_VARIANTS)[number];

export const SIZES = ['sm', 'md', 'lg'] as const;
export type ControlSize = (typeof SIZES)[number];

export const DIALOG_SIZES = ['sm', 'md', 'lg'] as const;
export type DialogSize = (typeof DIALOG_SIZES)[number];

export const FIELDSET_VARIANTS = ['boxed', 'plain', 'inset'] as const;
export type FieldsetVariant = (typeof FIELDSET_VARIANTS)[number];

export const TOGGLE_CONTROL_LAYOUTS = ['inline', 'row'] as const;
export type ToggleControlLayout = (typeof TOGGLE_CONTROL_LAYOUTS)[number];

export const POPOVER_SIDES = ['top', 'bottom', 'left', 'right'] as const;
export type PopoverSide = (typeof POPOVER_SIDES)[number];

export const POPOVER_ALIGNS = ['start', 'center', 'end'] as const;
export type PopoverAlign = (typeof POPOVER_ALIGNS)[number];

export const INPUT_TYPES = [
  'text',
  'search',
  'email',
  'url',
  'number',
  'password',
  'tel',
  'date',
  'time',
] as const;
export type InputType = (typeof INPUT_TYPES)[number];

export const TONES = ['neutral', 'info', 'success', 'warning', 'danger'] as const;
export type StatusTone = (typeof TONES)[number];

export const DRAWER_SIDES = ['end', 'start', 'right', 'left'] as const;
export type DrawerSide = (typeof DRAWER_SIDES)[number];

export const LINK_VARIANTS = ['inline', 'subtle'] as const;
export type LinkVariant = (typeof LINK_VARIANTS)[number];

export const ORIENTATIONS = ['horizontal', 'vertical'] as const;
export type Orientation = (typeof ORIENTATIONS)[number];

export const CARD_SURFACES = ['canvas', 'subtle', 'elevated'] as const;
export type CardSurface = (typeof CARD_SURFACES)[number];

export const CARD_PADDINGS = ['none', 'sm', 'md', 'lg'] as const;
export type CardPadding = (typeof CARD_PADDINGS)[number];

export const PROGRESS_TONES = ['default', 'success', 'warning', 'danger'] as const;
export type ProgressTone = (typeof PROGRESS_TONES)[number];

export const HEADING_LEVELS = [2, 3, 4] as const;
export type HeadingLevel = (typeof HEADING_LEVELS)[number];

export const SKELETON_SHAPES = ['text', 'block', 'circle'] as const;
export type SkeletonShape = (typeof SKELETON_SHAPES)[number];

export const SKELETON_WIDTHS = ['quarter', 'half', 'three-quarters', 'full'] as const;
export type SkeletonWidth = (typeof SKELETON_WIDTHS)[number];

export const SKELETON_LINES = [1, 2, 3, 4, 5, 6] as const;
export type SkeletonLines = (typeof SKELETON_LINES)[number];

// Autofill tokens from the HTML autocomplete attribute that WCAG 1.3.5 (Identify Input Purpose)
// relies on. A closed union keeps typos such as "e-mail" from silently disabling autofill.
export const AUTO_COMPLETE_TOKENS = [
  'off',
  'on',
  'name',
  'given-name',
  'family-name',
  'email',
  'username',
  'current-password',
  'new-password',
  'one-time-code',
  'organization',
  'street-address',
  'address-level1',
  'address-level2',
  'postal-code',
  'country',
  'tel',
  'url',
] as const;
export type AutoCompleteToken = (typeof AUTO_COMPLETE_TOKENS)[number];

// Virtual keyboard hints from the HTML inputmode attribute.
export const INPUT_MODES = [
  'none',
  'text',
  'decimal',
  'numeric',
  'tel',
  'search',
  'email',
  'url',
] as const;
export type InputMode = (typeof INPUT_MODES)[number];

export const COMPONENT_GROUP_IDS = [
  'actions',
  'form-controls',
  'feedback',
  'overlays',
  'navigation',
  'data-display',
] as const;
export type ComponentGroupId = (typeof COMPONENT_GROUP_IDS)[number];

export interface ComponentGroupMeta {
  readonly label: string;
  readonly shortLabel: string;
}

export const COMPONENT_GROUP_META: Readonly<Record<ComponentGroupId, ComponentGroupMeta>> = {
  actions: { label: 'Actions', shortLabel: 'Actions' },
  'form-controls': { label: 'Form Controls', shortLabel: 'Forms' },
  feedback: { label: 'Feedback', shortLabel: 'Feedback' },
  overlays: { label: 'Overlays', shortLabel: 'Overlays' },
  navigation: { label: 'Navigation & Disclosure', shortLabel: 'Navigation' },
  'data-display': { label: 'Data Display & Surfaces', shortLabel: 'Data' },
};

// The 45 governed components exported by @boundui/ui (43 core + 2 optional subpath).
export const COMPONENT_IDS = [
  'button',
  'icon-button',
  'badge',
  'tag-group',
  'alert',
  'empty-state',
  'field',
  'input',
  'textarea',
  'checkbox',
  'switch',
  'select',
  'combobox',
  'multi-select',
  'file-upload',
  'date-picker',
  'date-range-picker',
  'toggle-group',
  'dialog',
  'alert-dialog',
  'drawer',
  'command-palette',
  'menu',
  'popover',
  'tabs',
  'tooltip',
  'toast',
  'table',
  'link',
  'link-button',
  'breadcrumbs',
  'pagination',
  'radio-group',
  'checkbox-group',
  'fieldset',
  'number-field',
  'slider',
  'accordion',
  'collapsible',
  'progress',
  'spinner',
  'skeleton',
  'avatar',
  'card',
  'separator',
] as const;
export type ComponentId = (typeof COMPONENT_IDS)[number];

export const LINT_RULE_IDS = [
  'bound/no-hardcoded-color',
  'bound/no-off-scale-spacing',
  'bound/no-unknown-token',
  'bound/no-protected-token-override',
  'bound/no-raw-html-controls',
  'bound/no-primitive-duplication',
  'bound/no-inline-style-drift',
  'bound/no-arbitrary-z-index',
  'bound/no-raw-vh',
  'bound/no-transition-all',
  'bound/no-off-scale-font-weight',
  'bound/no-physical-direction',
  'bound/no-arbitrary-breakpoint',
  'bound/no-arbitrary-motion',
  'bound/no-layout-animation',
  'bound/require-reduced-motion',
] as const;
export type LintRuleId = (typeof LINT_RULE_IDS)[number];

/** TSX and JSX-only lint rules enforced in ESLint without a CSS Stylelint equivalent. */
export const ESLINT_ONLY_RULE_IDS = [
  'bound/no-raw-html-controls',
  'bound/no-primitive-duplication',
  'bound/no-inline-style-drift',
] as const satisfies readonly LintRuleId[];
export type EslintOnlyRuleId = (typeof ESLINT_ONLY_RULE_IDS)[number];

/** CSS-applicable lint rules shared by Stylelint, docs, hygiene checks, and llms.txt. */
export const STYLELINT_RULE_IDS = [
  'bound/no-hardcoded-color',
  'bound/no-off-scale-spacing',
  'bound/no-unknown-token',
  'bound/no-protected-token-override',
  'bound/no-arbitrary-z-index',
  'bound/no-raw-vh',
  'bound/no-transition-all',
  'bound/no-off-scale-font-weight',
  'bound/no-physical-direction',
  'bound/no-arbitrary-breakpoint',
  'bound/no-arbitrary-motion',
  'bound/no-layout-animation',
  'bound/require-reduced-motion',
] as const satisfies readonly LintRuleId[];
export type StylelintRuleId = (typeof STYLELINT_RULE_IDS)[number];

/** CSS rules whose findings support safe in-place token autofixes via `stylelint --fix`. */
export const FIXABLE_STYLELINT_RULE_IDS = [
  'bound/no-hardcoded-color',
  'bound/no-off-scale-spacing',
  'bound/no-unknown-token',
  'bound/no-off-scale-font-weight',
  'bound/no-arbitrary-motion',
] as const satisfies readonly StylelintRuleId[];
export type FixableStylelintRuleId = (typeof FIXABLE_STYLELINT_RULE_IDS)[number];

export const LINT_RULE_LEVELS = ['off', 'warn', 'error'] as const;
export type LintRuleLevel = (typeof LINT_RULE_LEVELS)[number];

export const LINT_SEVERITIES = ['error', 'warning'] as const;
export type LintSeverity = (typeof LINT_SEVERITIES)[number];

// Compile-time exhaustiveness guard ensuring every @boundui/tokens union member is listed above.
type _AssertTrue<T extends true> = T;
type _IsExhaustive<Union, Tuple extends readonly Union[]> = [
  Exclude<Union, Tuple[number]>,
] extends [never]
  ? true
  : false;
type _ExhaustiveTokenTuples = [
  _AssertTrue<_IsExhaustive<ColorScheme, typeof COLOR_SCHEMES>>,
  _AssertTrue<_IsExhaustive<ContrastMode, typeof CONTRAST_MODES>>,
  _AssertTrue<_IsExhaustive<ThemeMode, typeof THEME_MODES>>,
  _AssertTrue<_IsExhaustive<ContrastRole, typeof CONTRAST_ROLES>>,
  _AssertTrue<_IsExhaustive<TokenTier, typeof TOKEN_TIERS>>,
  _AssertTrue<_IsExhaustive<DensityMode, typeof DENSITY_MODES>>,
  _AssertTrue<_IsExhaustive<MotionMode, typeof MOTION_MODES>>,
  _AssertTrue<_IsExhaustive<MotionTokenKind, typeof MOTION_TOKEN_KINDS>>,
  _AssertTrue<_IsExhaustive<MotionProofId, typeof MOTION_PROOF_IDS>>,
];

export interface LintDiagnostic {
  readonly ruleId: LintRuleId;
  readonly severity: LintSeverity;
  readonly message: string;
  readonly line: number;
  readonly column: number;
  readonly endLine: number;
  readonly endColumn: number;
  readonly suggestion?: string | undefined;
}

export interface ComponentReplacement {
  readonly component: string;
  readonly importPath: string;
}
