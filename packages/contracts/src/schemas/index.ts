// Keep init-zod as the first import so jitless is enabled before any z.object() runs.
import './init-zod.js';
import { z } from 'zod';
import { TOKEN_CATEGORIES, type ThemeMode } from '@boundui/tokens';
import {
  COMPONENT_GROUP_IDS,
  COMPONENT_IDS,
  CONTRAST_ROLES,
  LINT_RULE_IDS,
  LINT_RULE_LEVELS,
  LINT_SEVERITIES,
  MOTION_PROOF_IDS,
  MOTION_TOKEN_KINDS,
  THEME_MODES,
  TOKEN_TIERS,
  type ComponentBacking,
  type ComponentContract,
  type ComponentGuidance,
  type ComponentKeyboardShortcut,
  type ComponentPropSpec,
  type ComponentReplacement,
  type ComponentReplaces,
  type ContractsManifest,
  type ExcludedPrimitive,
  type LintDiagnostic,
  type LintRuleLevel,
} from '../literals/index.js';

export type {
  ComponentBacking,
  ComponentContract,
  ComponentGuidance,
  ComponentKeyboardShortcut,
  ComponentPropSpec,
  ComponentReplacement,
  ComponentReplaces,
  ContractsManifest,
  ExcludedPrimitive,
  LintDiagnostic,
  LintRuleLevel,
};

/** Builds a theme-keyed map object schema covering every canonical ThemeMode. */
export function themeMapSchema<T extends z.ZodType>(valueSchema: T) {
  const shape = {
    light: valueSchema,
    dark: valueSchema,
    'light-contrast': valueSchema,
    'dark-contrast': valueSchema,
  } satisfies Record<ThemeMode, T>;
  return z.object(shape);
}

export const KeyboardBindingSchema = z.object({
  key: z.string().min(1),
  effect: z.string().min(1),
});

export const PropSpecSchema = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
  required: z.boolean(),
  defaultValue: z.string().optional(),
  description: z.string().min(1),
});

export const GuidancePairSchema = z.object({
  doText: z.string().min(1),
  dontText: z.string().min(1),
});

export const ComponentBackingSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('base-ui'),
    entries: z.array(z.string().min(1)).min(1),
    note: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal('native'),
    element: z.string().min(1),
  }),
]);

export const ComponentReplacesSchema = z.object({
  element: z.string().min(1),
  inputTypes: z.array(z.string().min(1)).min(1).optional(),
});

export const ExcludedPrimitiveSchema = z.object({
  entry: z.string().min(1),
  reason: z.string().min(1),
  useInstead: z.string().min(1),
});

export const ComponentContractSchema = z.object({
  id: z.enum(COMPONENT_IDS),
  displayName: z.string().min(1),
  group: z.enum(COMPONENT_GROUP_IDS),
  // Any non-empty specifier, so a fork that renames the package scope still validates.
  importPath: z.string().min(1),
  baseUiPrimitive: z.string().min(1),
  backing: ComponentBackingSchema,
  replaces: ComponentReplacesSchema.optional(),
  requiresLabel: z.boolean(),
  summary: z.string().min(1),
  whenToUse: z.string().min(1),
  whenNotToUse: z.string().min(1),
  compileTimeGuards: z.array(z.string().min(1)),
  props: z.array(PropSpecSchema),
  keyboardMap: z.array(KeyboardBindingSchema),
  guidance: z.array(GuidancePairSchema),
  usageExample: z.string().min(1),
});

export const LocalComponentContractSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/, 'Local contract id must be lowercase kebab-case.'),
  displayName: z.string().min(1),
  group: z.string().min(1),
  importPath: z.string().min(1),
  baseUiPrimitive: z.string().min(1).optional(),
  backing: ComponentBackingSchema.optional(),
  replaces: ComponentReplacesSchema.optional(),
  requiresLabel: z.boolean(),
  summary: z.string().min(1),
  whenToUse: z.string().min(1),
  whenNotToUse: z.string().min(1),
  compileTimeGuards: z.array(z.string().min(1)),
  props: z.array(PropSpecSchema),
  keyboardMap: z.array(KeyboardBindingSchema),
  guidance: z.array(GuidancePairSchema),
  usageExample: z.string().min(1),
});

export type LocalComponentContract = z.infer<typeof LocalComponentContractSchema>;

export const ContractsManifestSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string().min(1),
  baseUiVersion: z.string().min(1).optional(),
  components: z.array(ComponentContractSchema),
  excludedPrimitives: z.array(ExcludedPrimitiveSchema),
});

export const ThemeModeSchema = z.enum(THEME_MODES);

export const ContrastRoleSchema = z.enum(CONTRAST_ROLES);

export const TokenTierSchema = z.enum(TOKEN_TIERS);

export const TokenCategorySchema = z.enum(TOKEN_CATEGORIES);

export const MotionTokenKindSchema = z.enum(MOTION_TOKEN_KINDS);

export const MotionSpringMetadataSchema = z.object({
  stiffness: z.number().positive(),
  damping: z.number().positive(),
  mass: z.number().positive(),
  dampingRatio: z.number().positive(),
  overshootPercent: z.number().min(0),
  t90Ms: z.number().min(0),
  settlingMs: z.number().min(0),
  stopCount: z.number().int().min(2),
});

export const MotionTokenMetadataSchema = z.object({
  kind: MotionTokenKindSchema,
  reducedValue: z.string().min(1),
  noneValue: z.string().min(1),
  cssLinear: z.string().min(1).optional(),
  spring: MotionSpringMetadataSchema.optional(),
});

export const MotionProofIdSchema = z.enum(MOTION_PROOF_IDS);

export const MotionProofMeasurementSchema = z.object({
  id: MotionProofIdSchema,
  description: z.string().min(1),
  passed: z.boolean(),
  detail: z.string().min(1),
  tokens: z.array(z.string().startsWith('--')).min(1),
});

export const TokenManifestEntrySchema = z.object({
  name: z.string().startsWith('--'),
  path: z.string().min(1),
  tier: TokenTierSchema,
  category: TokenCategorySchema,
  dtcgType: z.string().min(1),
  description: z.string().min(1),
  values: themeMapSchema(z.string()),
  hexPreview: themeMapSchema(z.string()).optional(),
  inSrgbGamut: themeMapSchema(z.boolean()).optional(),
  motion: MotionTokenMetadataSchema.optional(),
});

export const ContrastPairMeasurementSchema = z.object({
  id: z.string().min(1),
  theme: ThemeModeSchema,
  role: ContrastRoleSchema,
  foregroundToken: z.string().startsWith('--'),
  backgroundToken: z.string().startsWith('--'),
  wcagRatio: z.number(),
  apcaLc: z.number(),
  minWcagRequired: z.number(),
  passesWcag: z.boolean(),
  passesApca: z.boolean(),
  inSrgbGamut: z.boolean(),
});

export const TokenManifestSchema = z.object({
  schemaVersion: z.literal(1),
  prefix: z.string().startsWith('--').endsWith('-'),
  generatedAt: z.string().min(1),
  tokens: z.array(TokenManifestEntrySchema),
  contrastPairs: z.array(ContrastPairMeasurementSchema),
  motionProofs: z.array(MotionProofMeasurementSchema).min(1),
});

export const LintSeveritySchema = z.enum(LINT_SEVERITIES);

export const LintRuleLevelSchema = z.enum(LINT_RULE_LEVELS);

export const LintDiagnosticSchema = z.object({
  ruleId: z.enum(LINT_RULE_IDS),
  severity: LintSeveritySchema,
  message: z.string().min(1),
  line: z.number().int().min(1),
  column: z.number().int().min(1),
  endLine: z.number().int().min(1),
  endColumn: z.number().int().min(1),
  suggestion: z.string().optional(),
});

export const ComponentReplacementSchema = z.object({
  component: z.string().min(1),
  importPath: z.string().min(1),
});

// Setting a tag to `false` explicitly opts out of that contract-derived default replacement.
export const ComponentMapEntrySchema = z.union([ComponentReplacementSchema, z.literal(false)]);

const ScaleMapSchema = z.record(z.string().min(1), z.number().finite().min(0));

export const FixScalesSchema = z
  .object({
    space: ScaleMapSchema.optional(),
    radius: ScaleMapSchema.optional(),
    text: ScaleMapSchema.optional(),
  })
  .strict();

// Strict so a misspelled key fails loudly instead of silently falling back to no governance.
export const BoundGuardConfigSchema = z
  .object({
    $schema: z.string().min(1).optional(),
    schemaVersion: z.literal(1),
    tokenPrefix: z.string().startsWith('--').endsWith('-'),
    tokensManifest: z.string().min(1),
    contractsManifest: z.string().min(1),
    protectedTokenGlobs: z.array(z.string().min(1)),
    governedAppGlobs: z.array(z.string().min(1)),
    localComponentsDir: z.string().min(1).optional(),
    localContractsDir: z.string().min(1).optional(),
    componentMap: z.record(z.string(), ComponentMapEntrySchema),
    enforceTailwindPaletteBan: z.boolean().optional(),
    fixScales: FixScalesSchema.optional(),
    // partialRecord accepts any subset of LINT_RULE_IDS while still rejecting unknown rule names.
    rules: z.partialRecord(z.enum(LINT_RULE_IDS), LintRuleLevelSchema).optional(),
  })
  .strict();

export type ComponentMapEntry = z.infer<typeof ComponentMapEntrySchema>;
export type BoundGuardConfig = z.infer<typeof BoundGuardConfigSchema>;

// Compile-time guard keeping pure literal interfaces in lockstep with Zod schema output shapes.
type _DeepReadonly<T> = T extends readonly (infer U)[]
  ? readonly _DeepReadonly<U>[]
  : T extends object
    ? { readonly [K in keyof T]: _DeepReadonly<T[K]> }
    : T;
type _AssertTrue<T extends true> = T;
type _IsMutual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type _ContractSchemaParity = [
  _AssertTrue<
    _IsMutual<ComponentKeyboardShortcut, _DeepReadonly<z.infer<typeof KeyboardBindingSchema>>>
  >,
  _AssertTrue<_IsMutual<ComponentPropSpec, _DeepReadonly<z.infer<typeof PropSpecSchema>>>>,
  _AssertTrue<_IsMutual<ComponentGuidance, _DeepReadonly<z.infer<typeof GuidancePairSchema>>>>,
  _AssertTrue<_IsMutual<ComponentBacking, _DeepReadonly<z.infer<typeof ComponentBackingSchema>>>>,
  _AssertTrue<_IsMutual<ComponentReplaces, _DeepReadonly<z.infer<typeof ComponentReplacesSchema>>>>,
  _AssertTrue<_IsMutual<ExcludedPrimitive, _DeepReadonly<z.infer<typeof ExcludedPrimitiveSchema>>>>,
  _AssertTrue<_IsMutual<ComponentContract, _DeepReadonly<z.infer<typeof ComponentContractSchema>>>>,
  _AssertTrue<_IsMutual<ContractsManifest, _DeepReadonly<z.infer<typeof ContractsManifestSchema>>>>,
];
