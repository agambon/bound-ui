import { z } from 'zod';
import { BREAKPOINT_NAMES, THEME_MODES } from '@boundui/contracts/literals';
import {
  ExcludedPrimitiveSchema,
  LintDiagnosticSchema,
  LocalComponentContractSchema,
  MotionTokenMetadataSchema,
  TokenCategorySchema,
  TokenTierSchema,
} from '@boundui/contracts/schemas';
import { TOKEN_CATEGORIES } from '@boundui/tokens';
import type { MotionBounds } from '@boundui/tokens/motion';
import {
  DEFAULT_MCP_VALIDATION_LIMITS,
  SEARCH_TOKENS_MAX_LIMIT,
  SNIPPET_SYNTAXES,
  type McpToolName,
} from './limits.js';

export { TOKEN_CATEGORIES };

const SnippetSyntaxSchema = z.enum(SNIPPET_SYNTAXES);

function keyedObjectSchema<K extends string, V extends z.ZodType>(
  keys: readonly K[],
  valueSchema: V,
) {
  return z.object(Object.fromEntries(keys.map((key) => [key, valueSchema])) as Record<K, V>);
}

function themeMapSchema<V extends z.ZodType>(valueSchema: V) {
  return keyedObjectSchema(THEME_MODES, valueSchema);
}

/**
 * Input shapes for the four tools. The MCP SDK validates client calls against them, and
 * the handlers parse with the same shapes so direct callers get identical validation.
 */
export const TOOL_INPUT_SHAPES = {
  list_components: {
    query: z
      .string()
      .max(200)
      .optional()
      .describe(
        'Case insensitive filter on id, name, group, summary, or excluded Base UI primitive.',
      ),
  },
  get_component_contract: {
    id: z.string().min(1).max(100).describe('Component id from list_components, such as "button".'),
  },
  search_tokens: {
    query: z
      .string()
      .max(200)
      .optional()
      .describe('Case insensitive filter on name, path, or description.'),
    tier: TokenTierSchema.optional(),
    category: TokenCategorySchema.optional().describe('Exact token category.'),
    limit: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe(`Maximum results; capped at ${SEARCH_TOKENS_MAX_LIMIT}.`),
  },
  validate_snippet: {
    code: z
      .string()
      .describe(
        `TSX or CSS source to lint; at most ${DEFAULT_MCP_VALIDATION_LIMITS.maxBytes} UTF-8 bytes.`,
      ),
    syntax: SnippetSyntaxSchema,
    filePath: z
      .string()
      .max(500)
      .optional()
      .describe('Repo relative path used only for protected token path matching; never read.'),
  },
} as const satisfies Record<McpToolName, z.ZodRawShape>;

export type ToolInput<Name extends McpToolName> = z.infer<
  z.ZodObject<(typeof TOOL_INPUT_SHAPES)[Name]>
>;

export const TOOL_INPUT_SCHEMAS = {
  list_components: z.object(TOOL_INPUT_SHAPES.list_components),
  get_component_contract: z.object(TOOL_INPUT_SHAPES.get_component_contract),
  search_tokens: z.object(TOOL_INPUT_SHAPES.search_tokens),
  validate_snippet: z.object(TOOL_INPUT_SHAPES.validate_snippet),
} as const;

const MotionBoundsSchema = z.object({
  maxSettlingMs: z.number(),
  minDampingRatio: z.number(),
  maxStaggerMs: z.number(),
  maxCascadeMs: z.number(),
  maxDistanceSmPx: z.number(),
  maxDistanceMdPx: z.number(),
  minScaleEnter: z.number(),
} satisfies Record<keyof MotionBounds, z.ZodNumber>);

const MotionSummarySchema = z.object({
  bounds: MotionBoundsSchema,
  reducedMotionPolicy: z.string(),
});

/**
 * Success payloads, advertised to clients as each tool's `outputSchema` and returned as
 * `structuredContent`. Handlers build payloads typed from these schemas, so a payload
 * that drifts from its advertised shape fails to compile.
 */
export const TOOL_OUTPUT_SCHEMAS = {
  list_components: z.object({
    count: z.number().int(),
    components: z.array(
      LocalComponentContractSchema.pick({
        id: true,
        displayName: true,
        group: true,
        baseUiPrimitive: true,
        summary: true,
      }),
    ),
    excludedPrimitives: z
      .array(ExcludedPrimitiveSchema)
      .describe(
        'Base UI primitives deliberately excluded from @boundui/ui and what to use instead.',
      ),
  }),
  get_component_contract: LocalComponentContractSchema,
  search_tokens: z.object({
    total: z.number().int().describe('Matches before the limit was applied.'),
    returned: z.number().int(),
    tokens: z.array(
      z.object({
        name: z.string(),
        tier: TokenTierSchema,
        category: TokenCategorySchema,
        description: z.string(),
        values: themeMapSchema(z.string()),
        motion: MotionTokenMetadataSchema.optional(),
      }),
    ),
    availableCategories: z
      .array(TokenCategorySchema)
      .optional()
      .describe('Present when nothing matched: the categories that have tokens.'),
    breakpoints: keyedObjectSchema(BREAKPOINT_NAMES, z.string())
      .optional()
      .describe(
        'Present when the query asks about breakpoints, media queries, or responsive screens: the canonical rem breakpoints.',
      ),
    motionSummary: MotionSummarySchema.optional().describe(
      'Present when any returned token is in the motion category: active house ergonomic motion bounds and reduced-motion policy.',
    ),
  }),
  validate_snippet: z.object({
    syntax: SnippetSyntaxSchema,
    diagnostics: z.array(LintDiagnosticSchema).describe('Diagnostics for the submitted code.'),
    fixedCode: z
      .string()
      .describe('The code with every safe token fix applied; identical when none applied.'),
    appliedCount: z.number().int().describe('Diagnostics resolved in fixedCode.'),
    remaining: z
      .array(LintDiagnosticSchema)
      .describe('Diagnostics still present in fixedCode; these need a decision.'),
    protectedSourceExempt: z
      .boolean()
      .describe('True when filePath is a protected token source, so override rules were waived.'),
    governedAppExempt: z
      .boolean()
      .optional()
      .describe(
        'True when a TSX or Astro filePath falls outside governedAppGlobs, so app governance rules were skipped.',
      ),
    note: z
      .string()
      .optional()
      .describe(
        'Present when protectedSourceExempt or governedAppExempt is true: explains why rules were waived.',
      ),
  }),
} as const satisfies Record<McpToolName, z.ZodType>;

export type ToolOutput<Name extends McpToolName> = z.infer<(typeof TOOL_OUTPUT_SCHEMAS)[Name]>;

export const TOOL_DESCRIPTIONS: Record<McpToolName, { title: string; description: string }> = {
  list_components: {
    title: 'List governed components',
    description:
      'Lists governed @boundui/ui components with id, display name, group, Base UI primitive, and summary, plus deliberately excluded Base UI primitives and what to use instead.',
  },
  get_component_contract: {
    title: 'Get component contract',
    description:
      'Returns the full usage contract for one component: props, keyboard map, guidance, and example.',
  },
  search_tokens: {
    title: 'Search design tokens',
    description:
      'Searches the --bound-* token registry by text, tier, and category. Motion results include motion metadata and motionSummary bounds and reduced-motion policy. Queries about breakpoints or responsive media also return the canonical rem breakpoint map. When nothing matches, the result lists the categories that have tokens.',
  },
  validate_snippet: {
    title: 'Validate a snippet',
    description:
      'Lints TSX or CSS against the design system rules. Returns diagnostics, fixedCode with safe token fixes applied, and the diagnostics that remain after fixing. If filePath matches protectedTokenGlobs, token drift rules are waived and the response sets protectedSourceExempt to true with an explanatory note.',
  },
};
