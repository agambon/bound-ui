import os from 'node:os';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { z } from 'zod';
import { BREAKPOINT_NAMES, BREAKPOINTS } from '@boundui/contracts/literals';
import { ContractsManifestSchema, TokenManifestSchema } from '@boundui/contracts/schemas';
import {
  componentMapOverridesFromContracts,
  loadLocalComponentContracts,
} from '@boundui/lint/config';
import { createLintContext, matchesAnyGlob, resolveComponentMap } from '@boundui/lint/core';
import { BOUND_MOTION_DURATIONS, DEFAULT_MOTION_BOUNDS } from '@boundui/tokens/motion';
import { loadWorkspaceConfig, readWorkspaceJson, type WorkspaceConfig } from './config.js';
import { boundedErrorMessage } from './errors.js';
import {
  DEFAULT_MCP_VALIDATION_LIMITS,
  SEARCH_TOKENS_DEFAULT_LIMIT,
  SEARCH_TOKENS_MAX_LIMIT,
  type McpToolName,
} from './limits.js';
import { TOKEN_CATEGORIES, TOOL_INPUT_SCHEMAS, type ToolOutput } from './tool-schemas.js';
import { SnippetValidationError, validateSnippetInWorker } from './validate.js';

export type McpHandlers = Record<McpToolName, (args: unknown) => Promise<CallToolResult>>;

/**
 * The payload goes out twice: as `structuredContent` for clients that read a tool's
 * `outputSchema`, and as JSON text for clients that only read `content`. The tool name
 * exists only to pick the output type the payload is checked against.
 */
function jsonResult<Name extends McpToolName>(
  _tool: Name,
  payload: ToolOutput<Name>,
): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload) }],
    structuredContent: payload,
  };
}

/**
 * Wraps tool logic so every failure becomes an MCP tool error with a short message.
 * Argument errors list paths and rules only, so oversized or hostile input is never
 * reflected back, and every message passes through boundedErrorMessage with the
 * server's own roots, so none can leak local paths.
 */
function createGuard(knownRoots: readonly string[]) {
  const errorResult = (error: string, message: string): CallToolResult => ({
    content: [
      {
        type: 'text',
        text: JSON.stringify({ error, message: boundedErrorMessage(message, knownRoots) }),
      },
    ],
    isError: true,
  });

  const guarded = async <Input>(
    schema: z.ZodType<Input>,
    args: unknown,
    run: (input: Input) => Promise<CallToolResult> | CallToolResult,
  ): Promise<CallToolResult> => {
    const parsed = schema.safeParse(args ?? {});
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`)
        .join('; ');
      return errorResult('invalid_arguments', issues);
    }
    try {
      return await run(parsed.data);
    } catch (error) {
      if (error instanceof SnippetValidationError) return errorResult(error.kind, error.message);
      return errorResult('internal', error instanceof Error ? error.message : 'Unknown failure.');
    }
  };

  return { guarded, errorResult };
}

/**
 * Validates a manifest, reporting only how many issues were found. A zod error lists
 * every failing path and value, which can run to kilobytes for a stale manifest.
 */
function parseManifest<T>(schema: z.ZodType<T>, data: unknown, label: string): T {
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  const count = parsed.error.issues.length;
  throw new Error(
    `${label} failed schema validation (${count} ${count === 1 ? 'issue' : 'issues'}); rebuild the workspace packages.`,
  );
}

const BREAKPOINT_QUERY_TERMS = [
  'breakpoint',
  'breakpoints',
  'media',
  'responsive',
  'screen',
  'viewport',
  'mobile',
  'tablet',
  'desktop',
  'min-width',
  'max-width',
  ...BREAKPOINT_NAMES,
] as const;

const BREAKPOINT_QUERY_RE = new RegExp(
  `(?<![A-Za-z0-9_-])(?:${BREAKPOINT_QUERY_TERMS.join('|')})(?![A-Za-z0-9_-])`,
  'i',
);

const PROTECTED_SOURCE_EXEMPT_NOTE =
  'Token drift rules were waived because filePath matched protectedTokenGlobs; pass an app source path to lint application code.';

interface MotionDurationEntry {
  readonly path: string;
  readonly motion?: { readonly reducedValue: string; readonly noneValue: string } | undefined;
}

function buildMotionSummary(tokens: readonly MotionDurationEntry[]) {
  const crossfade = tokens.find((t) => t.path === 'duration.crossfade')?.motion;
  const spinner = tokens.find((t) => t.path === 'duration.spinner')?.motion;
  const crossfadeReduced =
    crossfade?.reducedValue ?? `${BOUND_MOTION_DURATIONS.crossfade.reducedMs}ms`;
  const crossfadeNone = crossfade?.noneValue ?? `${BOUND_MOTION_DURATIONS.crossfade.noneMs}ms`;
  const spinnerReduced = spinner?.reducedValue ?? `${BOUND_MOTION_DURATIONS.spinner.reducedMs}ms`;
  const spinnerNone = spinner?.noneValue ?? `${BOUND_MOTION_DURATIONS.spinner.noneMs}ms`;
  return {
    bounds: { ...DEFAULT_MOTION_BOUNDS },
    reducedMotionPolicy:
      `Interactive durations, stagger, and spatial distances collapse to 0 in reduced and none modes; ` +
      `crossfade softens to ${crossfadeReduced} in reduced mode and ${crossfadeNone} in none mode; ` +
      `spinner slows to ${spinnerReduced} in reduced mode and halts at ${spinnerNone} in none mode; ` +
      `springs fall back to monotonic cubic-bezier curves.`,
  };
}

function includesText(haystack: readonly string[], query: string | undefined): boolean {
  if (!query) return true;
  const needle = query.toLowerCase();
  return haystack.some((value) => value.toLowerCase().includes(needle));
}

function loadContracts(workspace: WorkspaceConfig) {
  const base = parseManifest(
    ContractsManifestSchema,
    readWorkspaceJson(workspace, workspace.config.contractsManifest),
    'Contracts manifest',
  );
  const local = loadLocalComponentContracts(workspace.workspaceRoot, workspace.config);
  if (local.length === 0) return base;
  const builtInIds = new Set<string>(base.components.map((c) => c.id));
  for (const contract of local) {
    if (builtInIds.has(contract.id)) {
      throw new Error(
        `Local component contract id "${contract.id}" collides with a built-in @boundui/ui component.`,
      );
    }
  }
  return {
    ...base,
    components: [...base.components, ...local],
  };
}

function loadTokens(workspace: WorkspaceConfig) {
  return parseManifest(
    TokenManifestSchema,
    readWorkspaceJson(workspace, workspace.config.tokensManifest),
    'Tokens manifest',
  );
}

/**
 * Pure tool handlers, callable without any transport. Manifests are re-read per call
 * so a rebuild of tokens or contracts is visible without restarting the server.
 */
export function createMcpHandlers(workspaceRoot: string): McpHandlers {
  const workspace = loadWorkspaceConfig(workspaceRoot);
  const { guarded, errorResult } = createGuard([
    workspace.workspaceRoot,
    workspaceRoot,
    process.cwd(),
    os.homedir(),
  ]);

  return {
    list_components: (args) =>
      guarded(TOOL_INPUT_SCHEMAS.list_components, args, ({ query }) => {
        const manifest = loadContracts(workspace);
        const components = manifest.components
          .filter((c) =>
            includesText([c.id, c.displayName, c.group, c.baseUiPrimitive ?? '', c.summary], query),
          )
          .map(({ id, displayName, group, baseUiPrimitive, summary }) => ({
            id,
            displayName,
            group,
            ...(baseUiPrimitive === undefined ? {} : { baseUiPrimitive }),
            summary,
          }));
        const excludedPrimitives = manifest.excludedPrimitives
          .filter((e) =>
            includesText([e.entry, `@base-ui/react/${e.entry}`, e.useInstead, e.reason], query),
          )
          .map(({ entry, useInstead, reason }) => ({
            entry,
            useInstead,
            reason,
          }));
        return jsonResult('list_components', {
          count: components.length,
          components,
          excludedPrimitives,
        });
      }),

    get_component_contract: (args) =>
      guarded(TOOL_INPUT_SCHEMAS.get_component_contract, args, ({ id }) => {
        const contract = loadContracts(workspace).components.find((c) => c.id === id);
        return contract
          ? jsonResult('get_component_contract', contract)
          : errorResult(
              'not_found',
              `Unknown component "${id}"; call list_components for valid ids.`,
            );
      }),

    search_tokens: (args) =>
      guarded(TOOL_INPUT_SCHEMAS.search_tokens, args, ({ query, tier, category, limit }) => {
        const cap = Math.min(limit ?? SEARCH_TOKENS_DEFAULT_LIMIT, SEARCH_TOKENS_MAX_LIMIT);
        const tokens = loadTokens(workspace).tokens;
        const matches = tokens.filter(
          (token) =>
            (tier === undefined || token.tier === tier) &&
            (category === undefined || token.category === category) &&
            includesText([token.name, token.path, token.description], query),
        );
        // An empty result is the moment an agent most needs to know the valid filters.
        const availableCategories =
          matches.length === 0
            ? TOKEN_CATEGORIES.filter((c) => tokens.some((token) => token.category === c))
            : undefined;
        const breakpoints =
          query !== undefined && BREAKPOINT_QUERY_RE.test(query) ? { ...BREAKPOINTS } : undefined;
        const page = matches.slice(0, cap);
        const hasMotionToken = page.some((token) => token.category === 'motion');
        return jsonResult('search_tokens', {
          total: matches.length,
          returned: page.length,
          tokens: page.map(({ name, tier: t, category: c, description, values, motion }) => ({
            name,
            tier: t,
            category: c,
            description,
            values,
            ...(motion ? { motion } : {}),
          })),
          ...(availableCategories ? { availableCategories } : {}),
          ...(breakpoints ? { breakpoints } : {}),
          ...(hasMotionToken ? { motionSummary: buildMotionSummary(tokens) } : {}),
        });
      }),

    validate_snippet: (args) =>
      guarded(TOOL_INPUT_SCHEMAS.validate_snippet, args, async ({ code, syntax, filePath }) => {
        const { config } = workspace;
        const normalizedFilePath = filePath?.replace(/\\/g, '/');
        const isAppSyntax = syntax !== 'css';
        if (
          normalizedFilePath &&
          isAppSyntax &&
          config.governedAppGlobs.length > 0 &&
          !matchesAnyGlob(normalizedFilePath, config.governedAppGlobs)
        ) {
          return jsonResult('validate_snippet', {
            syntax,
            diagnostics: [],
            fixedCode: code,
            appliedCount: 0,
            remaining: [],
            protectedSourceExempt: false,
            governedAppExempt: true,
            note: 'App governance rules were skipped because filePath did not match governedAppGlobs; pass a governed app path or omit filePath to lint a snippet.',
          });
        }
        const localContracts = loadLocalComponentContracts(workspace.workspaceRoot, config);
        const context = createLintContext(
          loadTokens(workspace),
          resolveComponentMap({
            ...componentMapOverridesFromContracts(localContracts),
            ...config.componentMap,
          }),
          {
            tokenPrefix: config.tokenPrefix,
            protectedTokenGlobs: config.protectedTokenGlobs,
            enforceTailwindPaletteBan: config.enforceTailwindPaletteBan,
            fixScales: config.fixScales,
            ruleLevels: config.rules,
          },
        );
        const result = await validateSnippetInWorker(
          { code, syntax, filePath: normalizedFilePath, context },
          DEFAULT_MCP_VALIDATION_LIMITS,
        );
        // Tells callers when protected token rules were waived for this filePath, so a
        // clean result from a token source is never mistaken for a clean app file.
        const protectedSourceExempt = matchesAnyGlob(
          normalizedFilePath,
          context.protectedTokenGlobs,
        );
        return jsonResult('validate_snippet', {
          syntax: result.syntax,
          diagnostics: [...result.diagnostics],
          fixedCode: result.fixedCode,
          appliedCount: result.appliedCount,
          remaining: [...result.remaining],
          protectedSourceExempt,
          ...(protectedSourceExempt ? { note: PROTECTED_SOURCE_EXEMPT_NOTE } : {}),
        });
      }),
  };
}
