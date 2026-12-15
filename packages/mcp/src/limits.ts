export const MCP_TOOL_NAMES = [
  'list_components',
  'get_component_contract',
  'search_tokens',
  'validate_snippet',
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export const DEFAULT_CONFIG_FILE = 'bound-guard.config.json';

export const SNIPPET_SYNTAXES = ['tsx', 'css'] as const;

export type SnippetSyntax = (typeof SNIPPET_SYNTAXES)[number];

export const DEFAULT_MCP_VALIDATION_LIMITS = {
  maxBytes: 65536,
  /** Budget for linting one snippet, counted from the moment the worker is ready. */
  timeoutMs: 2000,
  /**
   * Separate budget for the worker to load Babel and PostCSS. A cold start on a busy
   * Windows machine can take longer than a lint, and must never be reported as one.
   */
  startupTimeoutMs: 10000,
} as const;

export type McpValidationLimits = typeof DEFAULT_MCP_VALIDATION_LIMITS;

/** Limits accepted by the validator; the server always passes the defaults above. */
export type ValidationLimits = { readonly [K in keyof McpValidationLimits]: number };

export const SEARCH_TOKENS_MAX_LIMIT = 50;
export const SEARCH_TOKENS_DEFAULT_LIMIT = 20;
