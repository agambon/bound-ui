import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { BREAKPOINT_NAMES, BREAKPOINTS } from '@boundui/contracts/literals';
import { createMcpHandlers } from './handlers.js';
import { MCP_TOOL_NAMES } from './limits.js';
import { TOOL_DESCRIPTIONS, TOOL_INPUT_SHAPES, TOOL_OUTPUT_SCHEMAS } from './tool-schemas.js';
import { BOUND_MCP_VERSION } from './version.js';

export const BOUND_MCP_SERVER_NAME = 'bound-mcp';

const CANONICAL_BREAKPOINTS_TEXT = BREAKPOINT_NAMES.map(
  (name) => `${name}: ${BREAKPOINTS[name]}`,
).join(', ');

/** Sent to clients at initialization; most agents fold it into their system prompt. */
export const BOUND_MCP_INSTRUCTIONS = [
  'Bound UI design system tools for this workspace.',
  'Call list_components, then get_component_contract, before using a Bound UI component for the first time or writing any custom card, badge, alert, or overlay wrapper.',
  'Use search_tokens to confirm every --bound-* custom property and read its "Do not use for" disambiguation before writing CSS.',
  'Prefer the four semantic spacing role tokens (--bound-inline-gap, --bound-stack-gap, --bound-group-gap, --bound-section-gap) for layout rhythm.',
  `Use the canonical rem breakpoints (${CANONICAL_BREAKPOINTS_TEXT}) for @media width queries.`,
  'Use governed motion tokens (--bound-duration-*, --bound-ease-*, --bound-motion-*), animate compositor or paint properties instead of layout properties, and guard keyframe or utility animations for reduced motion.',
  'Run validate_snippet on TSX or CSS before presenting it; prefer its fixedCode, resolve each entry in remaining by hand, and never add unexplained eslint-disable or stylelint-disable comments.',
].join(' ');

/** Builds the MCP server with the four read only tools; the caller chooses the transport. */
export function createBoundMcpServer(workspaceRoot: string): McpServer {
  const handlers = createMcpHandlers(workspaceRoot);
  const server = new McpServer(
    { name: BOUND_MCP_SERVER_NAME, version: BOUND_MCP_VERSION },
    { instructions: BOUND_MCP_INSTRUCTIONS },
  );
  for (const name of MCP_TOOL_NAMES) {
    server.registerTool(
      name,
      {
        ...TOOL_DESCRIPTIONS[name],
        inputSchema: TOOL_INPUT_SHAPES[name],
        outputSchema: TOOL_OUTPUT_SCHEMAS[name],
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      (args: unknown) => handlers[name](args),
    );
  }
  return server;
}
